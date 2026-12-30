import type { CanvasMetrics, InputEvent, InputPoint, TouchInputEvent } from "@degu-gfx/core";
import { computePhysicalSize } from "./viewport.ts";

export type AutoPauseReason = "hidden" | "blur";

export interface InputHostSink {
  pushInput(event: InputEvent): boolean;
  pushTouch?(event: TouchInputEvent): boolean;
  resetPointer(): boolean;
  resetTouches?(): boolean;
  canvasPosition?(client: InputPoint, metrics: CanvasMetrics): InputPoint | undefined;
  getDrawableSize?(): readonly [number, number];
  resize(width: number, height: number): void;
  pauseForInterruption(reason: AutoPauseReason): void;
  resetClock(): void;
}

export interface CanvasInputHostOptions {
  readonly canvas: HTMLCanvasElement;
  readonly stage: HTMLElement;
  readonly sink: InputHostSink;
  readonly onEscapeFocusExit: () => void;
  readonly shouldCaptureTab?: () => boolean;
  readonly isTouchEnabled?: () => boolean;
  readonly onCssSizeChange?: (cssSize: readonly [number, number]) => void;
  readonly onPageHideDispose?: () => void;
  readonly doc?: Document;
  readonly win?: Window;
}

export interface CanvasInputHost {
  syncSize(): void;
  syncFocus(): void;
  focusCanvas(): void;
  releaseTouches(): boolean;
  dispose(): void;
}

const GAMEPLAY_KEY_CODES = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "Space", "KeyP"]);

interface SizeSnapshot {
  readonly originX: number;
  readonly originY: number;
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly scale: number;
  readonly physicalWidth: number;
  readonly physicalHeight: number;
  readonly drawableSize: readonly [number, number];
}

function isNotFoundError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "name" in error && error.name === "NotFoundError");
}

/**
 * Self-contained browser input and lifecycle host adapter feeding DEGU TouchInput.
 * Supports per-pointerId multi-contact touch plus desktop primary mouse-as-contact
 * when the virtual gamepad is enabled (modeled after DEGU 025 without importing gallery internals).
 */
export function bindCanvasInputHost(options: CanvasInputHostOptions): CanvasInputHost {
  const {
    canvas,
    stage,
    sink,
    onEscapeFocusExit,
    shouldCaptureTab,
    isTouchEnabled,
    onCssSizeChange,
    onPageHideDispose,
    doc = document,
    win = window,
  } = options;

  const listeners = new AbortController();
  const { signal } = listeners;
  const listenerOptions: AddEventListenerOptions = { signal };
  const activeTouches = new Set<number>();

  let focused = false;
  let previousSize: SizeSnapshot | undefined;
  let disposed = false;

  function safeReleasePointerCapture(pointerId: number): void {
    try {
      if (typeof canvas.hasPointerCapture === "function" && canvas.hasPointerCapture(pointerId)) {
        canvas.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore release errors after disconnect or lost capture.
    }
  }

  function releaseTouchCaptures(): boolean {
    const hadTouches = activeTouches.size > 0;
    for (const pointerId of [...activeTouches]) {
      activeTouches.delete(pointerId);
      safeReleasePointerCapture(pointerId);
    }
    return hadTouches;
  }

  function releaseTouches(): boolean {
    const hadTouches = releaseTouchCaptures();
    const reset = sink.resetTouches ? sink.resetTouches() : false;
    return hadTouches || reset;
  }

  function finishTouch(pointerId: number, type: "end" | "cancel", releaseCapture = true): void {
    if (!activeTouches.has(pointerId)) return;
    activeTouches.delete(pointerId);
    if (releaseCapture) {
      safeReleasePointerCapture(pointerId);
    }
    sink.pushTouch?.({ type, id: pointerId });
  }

  function isContactPointer(event: PointerEvent): boolean {
    const touchEnabled = Boolean(isTouchEnabled?.());
    return touchEnabled && (event.pointerType === "touch" || event.pointerType === "mouse");
  }

  function blur(reason?: AutoPauseReason): void {
    releaseTouchCaptures();
    focused = false;
    sink.pushInput({ type: "focus", focused: false });
    if (reason) {
      sink.pauseForInterruption(reason);
    }
  }

  function syncFocus(): void {
    if (disposed) return;
    if (doc.hidden) {
      blur("hidden");
      return;
    }
    if (!doc.hasFocus() || doc.activeElement !== canvas) {
      blur("blur");
      return;
    }
    focused = true;
    sink.pushInput({ type: "focus", focused: true });
  }

  function focusCanvas(): void {
    if (disposed) return;
    if (typeof canvas.focus === "function") {
      canvas.focus({ preventScroll: true });
    }
    syncFocus();
  }

  function syncSizeSnapshot(): SizeSnapshot {
    const rect = canvas.getBoundingClientRect();
    const scale = win.devicePixelRatio || 1;
    const [physicalWidth, physicalHeight] = computePhysicalSize(rect.width, rect.height, scale);
    onCssSizeChange?.([Math.round(rect.width), Math.round(rect.height)]);

    const sameExtent =
      previousSize !== undefined &&
      previousSize.physicalWidth === physicalWidth &&
      previousSize.physicalHeight === physicalHeight;

    const mappingChanged =
      previousSize !== undefined &&
      (!sameExtent ||
        previousSize.scale !== scale ||
        previousSize.cssWidth !== rect.width ||
        previousSize.cssHeight !== rect.height ||
        previousSize.originX !== rect.left ||
        previousSize.originY !== rect.top);

    if (mappingChanged) {
      releaseTouchCaptures();
      sink.resetPointer();
    }

    if (!sameExtent) {
      sink.resize(physicalWidth, physicalHeight);
    }

    const reportedDrawable = sink.getDrawableSize?.();
    const drawableSize: readonly [number, number] =
      reportedDrawable && reportedDrawable[0] >= 0 && reportedDrawable[1] >= 0
        ? [reportedDrawable[0], reportedDrawable[1]]
        : [physicalWidth, physicalHeight];

    previousSize = {
      originX: rect.left,
      originY: rect.top,
      cssWidth: rect.width,
      cssHeight: rect.height,
      scale,
      physicalWidth,
      physicalHeight,
      drawableSize,
    };
    return previousSize;
  }

  function syncSize(): void {
    if (disposed) return;
    syncSizeSnapshot();
  }

  function resolveCanvasPoint(event: PointerEvent, snapshot: SizeSnapshot): InputPoint | undefined {
    if (!sink.canvasPosition) return undefined;
    const metrics: CanvasMetrics = {
      origin: [snapshot.originX, snapshot.originY],
      cssSize: [snapshot.cssWidth, snapshot.cssHeight],
      drawableSize: snapshot.drawableSize,
    };
    const point = sink.canvasPosition([event.clientX, event.clientY], metrics);
    if (!point) return undefined;
    const [x, y] = point;
    const [w, h] = snapshot.drawableSize;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x >= w || y >= h) {
      return undefined;
    }
    return point;
  }

  function handlePointerDown(event: PointerEvent): void {
    if (disposed) return;
    if (!isContactPointer(event) || !sink.pushTouch || !sink.canvasPosition) {
      focusCanvas();
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) return;

    const snapshot = syncSizeSnapshot();
    const pointerId = event.pointerId;
    if (activeTouches.has(pointerId)) return;

    const point = resolveCanvasPoint(event, snapshot);
    if (!point) return;

    focusCanvas();
    if (!focused) return;

    try {
      if (typeof canvas.setPointerCapture === "function") {
        canvas.setPointerCapture(pointerId);
      }
    } catch (error) {
      if (isNotFoundError(error)) return;
      throw error;
    }
    activeTouches.add(pointerId);
    sink.pushTouch({ type: "start", id: pointerId, position: point });
  }

  function handlePointerMove(event: PointerEvent): void {
    if (disposed || !isContactPointer(event) || !sink.pushTouch || !sink.canvasPosition) {
      return;
    }
    const snapshot = syncSizeSnapshot();
    const pointerId = event.pointerId;
    if (!activeTouches.has(pointerId)) return;

    const point = resolveCanvasPoint(event, snapshot);
    if (!point) {
      finishTouch(pointerId, "cancel");
      return;
    }
    sink.pushTouch({ type: "move", id: pointerId, position: point });
  }

  function handlePointerUp(event: PointerEvent): void {
    if (disposed || !isContactPointer(event)) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    finishTouch(event.pointerId, "end");
  }

  function handlePointerCancel(event: PointerEvent, releaseCapture: boolean): void {
    if (disposed || !isContactPointer(event)) return;
    finishTouch(event.pointerId, "cancel", releaseCapture);
  }

  function handlePointerExit(event: PointerEvent): void {
    if (disposed || !isContactPointer(event)) return;
    if (activeTouches.has(event.pointerId)) {
      finishTouch(event.pointerId, "cancel");
    }
  }

  function handleKey(event: KeyboardEvent, down: boolean): void {
    if (disposed || !focused || event.isComposing || event.code === "Unidentified") {
      return;
    }

    if (event.code === "Escape") {
      if (down) {
        event.preventDefault();
        blur("blur");
        onEscapeFocusExit();
      }
      return;
    }

    if (event.code === "Tab") {
      if (down) {
        if (!shouldCaptureTab?.()) {
          return;
        }
        event.preventDefault();
      }
      sink.pushInput({
        type: "key",
        code: event.code,
        down,
        repeat: event.repeat,
      });
      return;
    }

    if (GAMEPLAY_KEY_CODES.has(event.code)) {
      event.preventDefault();
    }

    sink.pushInput({
      type: "key",
      code: event.code,
      down,
      repeat: event.repeat,
    });
  }

  function handleVisibilityChange(): void {
    if (disposed) return;
    sink.resetClock();
    if (doc.hidden) {
      blur("hidden");
    } else {
      syncFocus();
    }
  }

  function handleWindowBlur(): void {
    if (disposed) return;
    sink.resetClock();
    blur("blur");
  }

  function handleCanvasBlur(): void {
    if (disposed) return;
    blur("blur");
  }

  function handlePageHide(event: PageTransitionEvent): void {
    if (disposed) return;
    if (event.persisted) {
      sink.resetClock();
      blur("hidden");
      return;
    }
    dispose();
    onPageHideDispose?.();
  }

  function handlePageShow(): void {
    if (disposed) return;
    sink.resetClock();
    syncFocus();
  }

  canvas.addEventListener("focus", syncFocus, listenerOptions);
  canvas.addEventListener("blur", handleCanvasBlur, listenerOptions);
  win.addEventListener("focus", syncFocus, listenerOptions);
  win.addEventListener("blur", handleWindowBlur, listenerOptions);
  doc.addEventListener("visibilitychange", handleVisibilityChange, listenerOptions);
  doc.addEventListener("scroll", syncSize, { signal, capture: true });
  win.addEventListener("resize", syncSize, listenerOptions);
  win.addEventListener("pagehide", handlePageHide, listenerOptions);
  win.addEventListener("pageshow", handlePageShow, listenerOptions);

  canvas.addEventListener(
    "keydown",
    (event) => handleKey(event, true),
    listenerOptions,
  );
  canvas.addEventListener(
    "keyup",
    (event) => handleKey(event, false),
    listenerOptions,
  );
  canvas.addEventListener("pointerdown", handlePointerDown, listenerOptions);
  canvas.addEventListener("pointermove", handlePointerMove, listenerOptions);
  canvas.addEventListener("pointerup", handlePointerUp, listenerOptions);
  canvas.addEventListener(
    "pointercancel",
    (event) => handlePointerCancel(event, true),
    listenerOptions,
  );
  canvas.addEventListener(
    "lostpointercapture",
    (event) => handlePointerCancel(event, false),
    listenerOptions,
  );
  canvas.addEventListener("pointerleave", handlePointerExit, listenerOptions);
  canvas.addEventListener("pointerout", handlePointerExit, listenerOptions);

  let resizeObserver: ResizeObserver | undefined;
  if (typeof globalThis.ResizeObserver === "function") {
    resizeObserver = new globalThis.ResizeObserver(() => {
      syncSize();
    });
    resizeObserver.observe(stage);
  }

  function watchDensity(): void {
    if (disposed || signal.aborted || typeof win.matchMedia !== "function") {
      return;
    }
    const query = win.matchMedia(`(resolution: ${win.devicePixelRatio || 1}dppx)`);
    query.addEventListener(
      "change",
      () => {
        if (disposed || signal.aborted) return;
        syncSize();
        watchDensity();
      },
      { signal, once: true },
    );
  }
  watchDensity();

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    releaseTouchCaptures();
    listeners.abort();
    resizeObserver?.disconnect();
    focused = false;
  }

  return {
    syncSize,
    syncFocus,
    focusCanvas,
    releaseTouches,
    dispose,
  };
}
