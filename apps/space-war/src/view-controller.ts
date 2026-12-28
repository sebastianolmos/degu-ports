import {
  createCamera2d,
  type Camera2d,
  type CameraPose2d,
  type PixelRect,
  type Sprite2d,
  type SpriteImageId,
} from "@degu-gfx/core";
import {
  loadSpriteSheetBytes,
  registerSpriteAtlas,
  releaseSpriteAtlas,
  type SheetBytesMap,
  type SpriteImageMap,
} from "./atlas.ts";
import {
  buildBackgroundSprites,
  createBackgroundState,
  updateBackground,
  type BackgroundState,
} from "./background.ts";
import { CLEAR_COLOR, LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./config.ts";
import { createDefaultRandomSource, type RandomSource } from "./random.ts";

export interface ManagedView {
  resize(width: number, height: number): void;
  draw(): void;
  drawableSize(): readonly [number, number];
  setSceneClip(rect: PixelRect | null): void;
  registerSpriteImage(bytes: Uint8Array): SpriteImageId;
  releaseSpriteImage(image: SpriteImageId): void;
  setSprites(draws: readonly Sprite2d[]): void;
  dispose(): void;
}

export type ViewStatus = "idle" | "initializing" | "ready" | "suspended" | "disposed" | "error";

export interface ViewErrorInfo {
  readonly code: string;
  readonly detail: string;
}

export interface ControllerState {
  readonly status: ViewStatus;
  readonly physicalSize: readonly [number, number];
  readonly drawableSize: readonly [number, number];
  readonly error: ViewErrorInfo | null;
}

export type CreateViewFn = (
  canvas: HTMLCanvasElement,
  clearColor: readonly [number, number, number, number],
) => Promise<ManagedView>;

export type CreateCameraFn = () => Promise<Camera2d>;
export type LoadSheetBytesFn = (signal: AbortSignal) => Promise<SheetBytesMap>;
export type ScheduleFrameFn = (callback: (timestampMs: number) => void) => number;
export type CancelFrameFn = (handle: number) => void;

export interface SpaceWarControllerOptions {
  readonly canvas: HTMLCanvasElement;
  readonly createView: CreateViewFn;
  readonly createCamera?: CreateCameraFn;
  readonly loadSheetBytes?: LoadSheetBytesFn;
  readonly random?: RandomSource;
  readonly scheduleFrame?: ScheduleFrameFn;
  readonly cancelFrame?: CancelFrameFn;
  readonly onStateChange?: (state: ControllerState) => void;
}

export interface SpaceWarController {
  getState(): ControllerState;
  init(): Promise<void>;
  resize(width: number, height: number): void;
  dispose(): void;
}

const DEFAULT_CAMERA_POSE: CameraPose2d = { center: [0, 0], zoom: 1 };
const MAX_FRAME_DELTA_SECONDS = 0.1;

function readErrorInfo(cause: unknown): ViewErrorInfo {
  const code =
    cause && typeof cause === "object" && "code" in cause && typeof cause.code === "string"
      ? cause.code
      : "UNKNOWN_ERROR";
  const detail = cause instanceof Error ? cause.message : String(cause);
  return { code, detail };
}

function normalizeDimension(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value);
}

function clampFrameDelta(previousMs: number | null, currentMs: number): number {
  if (previousMs === null || !Number.isFinite(currentMs)) return 0;
  const elapsedSeconds = (currentMs - previousMs) / 1000;
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return 0;
  return Math.min(elapsedSeconds, MAX_FRAME_DELTA_SECONDS);
}

function defaultScheduleFrame(callback: (timestampMs: number) => void): number {
  if (typeof globalThis.requestAnimationFrame === "function") {
    return globalThis.requestAnimationFrame(callback);
  }
  return 0;
}

function defaultCancelFrame(handle: number): void {
  if (typeof globalThis.cancelAnimationFrame === "function") {
    globalThis.cancelAnimationFrame(handle);
  }
}

export function createSpaceWarController(options: SpaceWarControllerOptions): SpaceWarController {
  const {
    canvas,
    createView,
    createCamera = () => createCamera2d([LOGICAL_WIDTH, LOGICAL_HEIGHT]),
    loadSheetBytes = (signal) => loadSpriteSheetBytes(signal),
    random = createDefaultRandomSource(),
    scheduleFrame = defaultScheduleFrame,
    cancelFrame = defaultCancelFrame,
    onStateChange,
  } = options;

  let activeView: ManagedView | undefined;
  let activeCamera: Camera2d | undefined;
  let activeImages: SpriteImageMap | undefined;
  let activeBackground: BackgroundState | undefined;
  let activeAbort: AbortController | undefined;
  let pendingInit: Promise<void> | undefined;
  let frameHandle: number | undefined;
  let previousTimestampMs: number | null = null;
  let generation = 0;

  let state: ControllerState = {
    status: "idle",
    physicalSize: [0, 0],
    drawableSize: [0, 0],
    error: null,
  };

  function emit(next: ControllerState): void {
    state = next;
    onStateChange?.(next);
  }

  function stopLoop(): void {
    if (frameHandle !== undefined) {
      cancelFrame(frameHandle);
      frameHandle = undefined;
    }
    previousTimestampMs = null;
  }

  function teardownViewResources(
    view: ManagedView | undefined,
    images: SpriteImageMap | undefined,
  ): void {
    if (!view) return;
    if (images) {
      try {
        view.setSprites([]);
      } catch {
        // Best-effort clear before releasing registered sprite images.
      }
      releaseSpriteAtlas(view, images);
    }
    try {
      view.dispose();
    } catch {
      // Disposal must remain idempotent and never break teardown paths.
    }
  }

  function clearActiveState(): void {
    stopLoop();
    const viewToClose = activeView;
    const imagesToRelease = activeImages;
    activeView = undefined;
    activeCamera = undefined;
    activeImages = undefined;
    activeBackground = undefined;
    teardownViewResources(viewToClose, imagesToRelease);
  }

  function failActive(cause: unknown, physicalSize: readonly [number, number] = state.physicalSize): void {
    activeAbort?.abort();
    activeAbort = undefined;
    clearActiveState();
    emit({
      status: "error",
      physicalSize,
      drawableSize: [0, 0],
      error: readErrorInfo(cause),
    });
  }

  function drawSceneWithCamera(
    view: ManagedView,
    camera: Camera2d,
    images: SpriteImageMap,
    background: BackgroundState,
  ): readonly [number, number] | null {
    const drawable = view.drawableSize();
    if (drawable[0] <= 0 || drawable[1] <= 0) {
      return null;
    }

    const frame = camera.frame(drawable, DEFAULT_CAMERA_POSE);
    if (!frame) {
      return null;
    }

    try {
      view.setSceneClip(frame.clipRect);
      const draws = buildBackgroundSprites(background, images, frame.worldToClip);
      view.setSprites(draws);
      view.draw();
      return [drawable[0], drawable[1]];
    } finally {
      frame.dispose();
    }
  }

  function onAnimationFrame(timestampMs: number): void {
    frameHandle = undefined;
    if (
      state.status !== "ready" ||
      !activeView ||
      !activeCamera ||
      !activeImages ||
      !activeBackground
    ) {
      previousTimestampMs = null;
      return;
    }

    const deltaSeconds = clampFrameDelta(previousTimestampMs, timestampMs);
    previousTimestampMs = timestampMs;

    try {
      updateBackground(activeBackground, deltaSeconds, random);
      const drawnSize = drawSceneWithCamera(
        activeView,
        activeCamera,
        activeImages,
        activeBackground,
      );
      if (!drawnSize) {
        stopLoop();
        emit({
          status: "suspended",
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: null,
        });
        return;
      }
      if (drawnSize[0] !== state.drawableSize[0] || drawnSize[1] !== state.drawableSize[1]) {
        emit({
          status: "ready",
          physicalSize: state.physicalSize,
          drawableSize: drawnSize,
          error: null,
        });
      }
      scheduleNextFrame();
    } catch (cause) {
      failActive(cause);
    }
  }

  function scheduleNextFrame(): void {
    if (frameHandle !== undefined || state.status !== "ready" || !activeView) {
      return;
    }
    frameHandle = scheduleFrame(onAnimationFrame);
  }

  function applySizeAndDraw(
    view: ManagedView,
    camera: Camera2d,
    images: SpriteImageMap,
    background: BackgroundState,
    width: number,
    height: number,
  ): void {
    view.resize(width, height);
    if (width === 0 || height === 0) {
      stopLoop();
      emit({
        status: "suspended",
        physicalSize: [width, height],
        drawableSize: [0, 0],
        error: null,
      });
      return;
    }

    const drawnSize = drawSceneWithCamera(view, camera, images, background);
    if (!drawnSize) {
      stopLoop();
      emit({
        status: "suspended",
        physicalSize: [width, height],
        drawableSize: [0, 0],
        error: null,
      });
      return;
    }

    if (state.status !== "ready") {
      previousTimestampMs = null;
    }
    emit({
      status: "ready",
      physicalSize: [width, height],
      drawableSize: drawnSize,
      error: null,
    });
    scheduleNextFrame();
  }

  async function init(): Promise<void> {
    if (activeView) return;
    if (pendingInit) return pendingInit;

    const currentGeneration = ++generation;
    const abortController = new AbortController();
    activeAbort = abortController;

    emit({
      status: "initializing",
      physicalSize: state.physicalSize,
      drawableSize: [0, 0],
      error: null,
    });

    const task = (async () => {
      let mounted: ManagedView | undefined;
      try {
        mounted = await createView(canvas, CLEAR_COLOR);
      } catch (cause) {
        if (currentGeneration !== generation || abortController.signal.aborted) return;
        activeAbort = undefined;
        emit({
          status: "error",
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: readErrorInfo(cause),
        });
        return;
      }

      if (currentGeneration !== generation || abortController.signal.aborted) {
        teardownViewResources(mounted, undefined);
        return;
      }

      let camera: Camera2d;
      let bytesMap: SheetBytesMap;
      try {
        [camera, bytesMap] = await Promise.all([
          createCamera(),
          loadSheetBytes(abortController.signal),
        ]);
      } catch (cause) {
        teardownViewResources(mounted, undefined);
        if (currentGeneration !== generation || abortController.signal.aborted) return;
        activeAbort = undefined;
        emit({
          status: "error",
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: readErrorInfo(cause),
        });
        return;
      }

      if (currentGeneration !== generation || abortController.signal.aborted) {
        teardownViewResources(mounted, undefined);
        return;
      }

      let images: SpriteImageMap;
      try {
        images = registerSpriteAtlas(mounted, bytesMap);
      } catch (cause) {
        teardownViewResources(mounted, undefined);
        if (currentGeneration !== generation || abortController.signal.aborted) return;
        activeAbort = undefined;
        emit({
          status: "error",
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: readErrorInfo(cause),
        });
        return;
      }

      const background = createBackgroundState(random);
      activeAbort = undefined;
      activeView = mounted;
      activeCamera = camera;
      activeImages = images;
      activeBackground = background;

      try {
        const [width, height] = state.physicalSize;
        applySizeAndDraw(mounted, camera, images, background, width, height);
      } catch (cause) {
        failActive(cause);
      }
    })();

    pendingInit = task;
    try {
      await task;
    } finally {
      if (pendingInit === task) {
        pendingInit = undefined;
      }
    }
  }

  function resize(rawWidth: number, rawHeight: number): void {
    const width = normalizeDimension(rawWidth);
    const height = normalizeDimension(rawHeight);

    if (!activeView || !activeCamera || !activeImages || !activeBackground) {
      emit({
        status: state.status,
        physicalSize: [width, height],
        drawableSize: state.drawableSize,
        error: state.error,
      });
      return;
    }

    try {
      applySizeAndDraw(activeView, activeCamera, activeImages, activeBackground, width, height);
    } catch (cause) {
      failActive(cause, [width, height]);
    }
  }

  function dispose(): void {
    generation += 1;
    pendingInit = undefined;
    activeAbort?.abort();
    activeAbort = undefined;
    clearActiveState();
    emit({
      status: "disposed",
      physicalSize: state.physicalSize,
      drawableSize: [0, 0],
      error: null,
    });
  }

  return {
    getState: () => state,
    init,
    resize,
    dispose,
  };
}
