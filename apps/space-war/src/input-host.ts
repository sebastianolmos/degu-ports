import type { InputEvent } from "@degu-gfx/core";
import { computePhysicalSize } from "./viewport.ts";

export type AutoPauseReason = "hidden" | "blur";

export interface InputHostSink {
  pushInput(event: InputEvent): boolean;
  resetPointer(): boolean;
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
  readonly onCssSizeChange?: (cssSize: readonly [number, number]) => void;
  readonly onPageHideDispose?: () => void;
  readonly doc?: Document;
  readonly win?: Window;
}

export interface CanvasInputHost {
  syncSize(): void;
  syncFocus(): void;
  focusCanvas(): void;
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
}

/**
 * Self-contained browser input and lifecycle host adapter feeding DEGU TouchInput.
 * Modeled after DEGU's documented web contract without importing gallery internals.
 */
export function bindCanvasInputHost(options: CanvasInputHostOptions): CanvasInputHost {
  const {
    canvas,
    stage,
    sink,
    onEscapeFocusExit,
    shouldCaptureTab,
    onCssSizeChange,
    onPageHideDispose,
    doc = document,
    win = window,
  } = options;

  const listeners = new AbortController();
  const { signal } = listeners;
  const listenerOptions: AddEventListenerOptions = { signal };

  let focused = false;
  let previousSize: SizeSnapshot | undefined;
  let disposed = false;

  function blur(reason?: AutoPauseReason): void {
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

  function syncSize(): void {
    if (disposed) return;
    const rect = canvas.getBoundingClientRect();
    const scale = win.devicePixelRatio || 1;
    const [physicalWidth, physicalHeight] = computePhysicalSize(rect.width, rect.height, scale);
    onCssSizeChange?.([Math.round(rect.width), Math.round(rect.height)]);

    const mappingChanged =
      previousSize !== undefined &&
      (previousSize.physicalWidth !== physicalWidth ||
        previousSize.physicalHeight !== physicalHeight ||
        previousSize.scale !== scale ||
        previousSize.cssWidth !== rect.width ||
        previousSize.cssHeight !== rect.height ||
        previousSize.originX !== rect.left ||
        previousSize.originY !== rect.top);

    if (mappingChanged) {
      sink.resetPointer();
    }

    previousSize = {
      originX: rect.left,
      originY: rect.top,
      cssWidth: rect.width,
      cssHeight: rect.height,
      scale,
      physicalWidth,
      physicalHeight,
    };

    sink.resize(physicalWidth, physicalHeight);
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
  canvas.addEventListener(
    "pointerdown",
    () => {
      if (!disposed) {
        focusCanvas();
      }
    },
    listenerOptions,
  );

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
    listeners.abort();
    resizeObserver?.disconnect();
    focused = false;
  }

  return {
    syncSize,
    syncFocus,
    focusCanvas,
    dispose,
  };
}
