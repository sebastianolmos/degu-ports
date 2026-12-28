import {
  createCamera2d,
  createInput,
  createTimeStepper,
  type Camera2d,
  type CameraPose2d,
  type InputEvent,
  type PixelRect,
  type Sprite2d,
  type SpriteImageId,
  type TimeStepper,
  type TouchInput,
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
import {
  NEUTRAL_PLAYER_INPUT,
  buildHeartSprites,
  buildPlayerBulletSprites,
  buildPlayerSprites,
  createPlayerState,
  derivePlayerInput,
  updatePlayer,
  updatePlayerBullets,
  type PlayerInputSnapshot,
  type PlayerState,
} from "./player.ts";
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
export type PauseReason = "manual" | "blur" | "hidden";

export interface ViewErrorInfo {
  readonly code: string;
  readonly detail: string;
}

export interface ControllerState {
  readonly status: ViewStatus;
  readonly paused: boolean;
  readonly pauseReason: PauseReason | null;
  readonly physicalSize: readonly [number, number];
  readonly drawableSize: readonly [number, number];
  readonly error: ViewErrorInfo | null;
}

export type CreateViewFn = (
  canvas: HTMLCanvasElement,
  clearColor: readonly [number, number, number, number],
) => Promise<ManagedView>;

export type CreateCameraFn = () => Promise<Camera2d>;
export type CreateTimeStepperFn = () => Promise<TimeStepper>;
export type CreateInputFn = () => Promise<TouchInput>;
export type LoadSheetBytesFn = (signal: AbortSignal) => Promise<SheetBytesMap>;
export type ScheduleFrameFn = (callback: (timestampMs: number) => void) => number;
export type CancelFrameFn = (handle: number) => void;

export interface SpaceWarControllerOptions {
  readonly canvas: HTMLCanvasElement;
  readonly createView: CreateViewFn;
  readonly createCamera?: CreateCameraFn;
  readonly createTimeStepper?: CreateTimeStepperFn;
  readonly createInput?: CreateInputFn;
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
  pushInput(event: InputEvent): boolean;
  resetPointer(): boolean;
  setPaused(paused: boolean, reason?: PauseReason): void;
  togglePause(): void;
  resetClock(): void;
  dispose(): void;
}

const DEFAULT_CAMERA_POSE: CameraPose2d = { center: [0, 0], zoom: 1 };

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

function computeElapsedSeconds(previousMs: number | null, currentMs: number): number {
  if (previousMs === null || !Number.isFinite(currentMs)) return 0;
  const elapsedSeconds = (currentMs - previousMs) / 1000;
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return 0;
  return elapsedSeconds;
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

function safeDispose(handle: { dispose(): void } | undefined): void {
  if (!handle) return;
  try {
    handle.dispose();
  } catch {
    // Disposal must remain idempotent and never break teardown paths.
  }
}

export function createSpaceWarController(options: SpaceWarControllerOptions): SpaceWarController {
  const {
    canvas,
    createView,
    createCamera = () => createCamera2d([LOGICAL_WIDTH, LOGICAL_HEIGHT]),
    createTimeStepper: makeTimeStepper = () => createTimeStepper(),
    createInput: makeInput = () => createInput(),
    loadSheetBytes = (signal) => loadSpriteSheetBytes(signal),
    random = createDefaultRandomSource(),
    scheduleFrame = defaultScheduleFrame,
    cancelFrame = defaultCancelFrame,
    onStateChange,
  } = options;

  let activeView: ManagedView | undefined;
  let activeCamera: Camera2d | undefined;
  let activeTimeStepper: TimeStepper | undefined;
  let activeInput: TouchInput | undefined;
  let activeImages: SpriteImageMap | undefined;
  let activeBackground: BackgroundState | undefined;
  let activePlayer: PlayerState | undefined;
  let activeAbort: AbortController | undefined;
  let pendingInit: Promise<void> | undefined;
  let frameHandle: number | undefined;
  let previousTimestampMs: number | null = null;
  let currentInput: PlayerInputSnapshot = NEUTRAL_PLAYER_INPUT;
  let generation = 0;

  let state: ControllerState = {
    status: "idle",
    paused: false,
    pauseReason: null,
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

  function resetClock(): void {
    previousTimestampMs = null;
    if (activeTimeStepper) {
      try {
        activeTimeStepper.reset();
      } catch {
        // Ignore reset after disposal.
      }
    }
  }

  function clearHeldInput(): void {
    currentInput = NEUTRAL_PLAYER_INPUT;
    if (!activeInput) return;
    try {
      activeInput.push({ type: "cancel" });
      activeInput.read();
    } catch {
      // Ignore cancel after disposal.
    }
  }

  function teardownResources(
    view: ManagedView | undefined,
    images: SpriteImageMap | undefined,
    timeStepper: TimeStepper | undefined,
    input: TouchInput | undefined,
  ): void {
    safeDispose(input);
    safeDispose(timeStepper);
    if (!view) return;
    if (images) {
      try {
        view.setSprites([]);
      } catch {
        // Best-effort clear before releasing registered sprite images.
      }
      releaseSpriteAtlas(view, images);
    }
    safeDispose(view);
  }

  function clearActiveState(): void {
    stopLoop();
    const viewToClose = activeView;
    const imagesToRelease = activeImages;
    const timeStepperToClose = activeTimeStepper;
    const inputToClose = activeInput;
    activeView = undefined;
    activeCamera = undefined;
    activeTimeStepper = undefined;
    activeInput = undefined;
    activeImages = undefined;
    activeBackground = undefined;
    activePlayer = undefined;
    currentInput = NEUTRAL_PLAYER_INPUT;
    teardownResources(viewToClose, imagesToRelease, timeStepperToClose, inputToClose);
  }

  function failActive(cause: unknown, physicalSize: readonly [number, number] = state.physicalSize): void {
    activeAbort?.abort();
    activeAbort = undefined;
    clearActiveState();
    emit({
      status: "error",
      paused: false,
      pauseReason: null,
      physicalSize,
      drawableSize: [0, 0],
      error: readErrorInfo(cause),
    });
  }

  function isMounted(): boolean {
    return (
      activeView !== undefined &&
      activeCamera !== undefined &&
      activeTimeStepper !== undefined &&
      activeInput !== undefined &&
      activeImages !== undefined &&
      activeBackground !== undefined &&
      activePlayer !== undefined
    );
  }

  function drawSceneWithCamera(
    view: ManagedView,
    camera: Camera2d,
    images: SpriteImageMap,
    background: BackgroundState,
    player: PlayerState,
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
      const draws: Sprite2d[] = [
        ...buildBackgroundSprites(background, images, frame.worldToClip),
        ...buildPlayerSprites(player, images, frame.worldToClip),
        ...buildPlayerBulletSprites(player, images, frame.worldToClip),
        ...buildHeartSprites(player, images, frame.worldToClip),
      ];
      view.setSprites(draws);
      view.draw();
      return [drawable[0], drawable[1]];
    } finally {
      frame.dispose();
    }
  }

  function scheduleNextFrame(): void {
    if (frameHandle !== undefined || state.status !== "ready" || state.paused || !isMounted()) {
      return;
    }
    frameHandle = scheduleFrame(onAnimationFrame);
  }

  function setPaused(paused: boolean, reason: PauseReason = "manual"): void {
    if (!isMounted() || !activeTimeStepper) return;

    if (paused) {
      if (state.paused) {
        if (reason === "hidden" && state.pauseReason === "blur") {
          emit({
            status: state.status,
            paused: true,
            pauseReason: "hidden",
            physicalSize: state.physicalSize,
            drawableSize: state.drawableSize,
            error: null,
          });
        }
        return;
      }

      stopLoop();
      activeTimeStepper.setPaused(true);
      activeTimeStepper.reset();
      emit({
        status: state.status,
        paused: true,
        pauseReason: reason,
        physicalSize: state.physicalSize,
        drawableSize: state.drawableSize,
        error: null,
      });
      return;
    }

    if (!state.paused) return;

    activeTimeStepper.setPaused(false);
    activeTimeStepper.reset();
    previousTimestampMs = null;
    emit({
      status: state.status,
      paused: false,
      pauseReason: null,
      physicalSize: state.physicalSize,
      drawableSize: state.drawableSize,
      error: null,
    });
    scheduleNextFrame();
  }

  function togglePause(): void {
    setPaused(!state.paused, "manual");
  }

  function onAnimationFrame(timestampMs: number): void {
    frameHandle = undefined;
    if (
      state.status !== "ready" ||
      state.paused ||
      !activeView ||
      !activeCamera ||
      !activeTimeStepper ||
      !activeImages ||
      !activeBackground ||
      !activePlayer
    ) {
      previousTimestampMs = null;
      return;
    }

    const elapsedSeconds = computeElapsedSeconds(previousTimestampMs, timestampMs);
    previousTimestampMs = timestampMs;

    try {
      const steps = activeTimeStepper.advance(elapsedSeconds);
      for (let i = 0; i < steps.count; i += 1) {
        updateBackground(activeBackground, steps.seconds, random);
        updatePlayerBullets(activePlayer, steps.seconds);
        updatePlayer(activePlayer, currentInput, steps.seconds);
      }

      const drawnSize = drawSceneWithCamera(
        activeView,
        activeCamera,
        activeImages,
        activeBackground,
        activePlayer,
      );
      if (!drawnSize) {
        stopLoop();
        activeTimeStepper.reset();
        clearHeldInput();
        emit({
          status: "suspended",
          paused: state.paused,
          pauseReason: state.pauseReason,
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: null,
        });
        return;
      }

      if (drawnSize[0] !== state.drawableSize[0] || drawnSize[1] !== state.drawableSize[1]) {
        emit({
          status: "ready",
          paused: state.paused,
          pauseReason: state.pauseReason,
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

  function applySizeAndDraw(
    view: ManagedView,
    camera: Camera2d,
    timeStepper: TimeStepper,
    images: SpriteImageMap,
    background: BackgroundState,
    player: PlayerState,
    width: number,
    height: number,
  ): void {
    view.resize(width, height);
    if (width === 0 || height === 0) {
      stopLoop();
      timeStepper.reset();
      clearHeldInput();
      emit({
        status: "suspended",
        paused: state.paused,
        pauseReason: state.pauseReason,
        physicalSize: [width, height],
        drawableSize: [0, 0],
        error: null,
      });
      return;
    }

    const drawnSize = drawSceneWithCamera(view, camera, images, background, player);
    if (!drawnSize) {
      stopLoop();
      timeStepper.reset();
      clearHeldInput();
      emit({
        status: "suspended",
        paused: state.paused,
        pauseReason: state.pauseReason,
        physicalSize: [width, height],
        drawableSize: [0, 0],
        error: null,
      });
      return;
    }

    if (state.status !== "ready") {
      timeStepper.reset();
      previousTimestampMs = null;
    }
    emit({
      status: "ready",
      paused: state.paused,
      pauseReason: state.pauseReason,
      physicalSize: [width, height],
      drawableSize: drawnSize,
      error: null,
    });
    if (!state.paused) {
      scheduleNextFrame();
    }
  }

  function pushInput(event: InputEvent): boolean {
    if (!activeInput) return false;
    const changed = activeInput.push(event);
    const frame = activeInput.read();
    currentInput = derivePlayerInput(frame.heldKeys);

    for (const change of frame.changes) {
      if (
        change.type === "key" &&
        change.code === "KeyP" &&
        change.down &&
        !change.repeat
      ) {
        togglePause();
      } else if (change.type === "focus" && !change.focused) {
        setPaused(true, "blur");
      }
    }

    return changed;
  }

  function resetPointer(): boolean {
    if (!activeInput) return false;
    return activeInput.resetPointer();
  }

  async function init(): Promise<void> {
    if (activeView) return;
    if (pendingInit) return pendingInit;

    const currentGeneration = ++generation;
    const abortController = new AbortController();
    activeAbort = abortController;

    emit({
      status: "initializing",
      paused: false,
      pauseReason: null,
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
          paused: false,
          pauseReason: null,
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: readErrorInfo(cause),
        });
        return;
      }

      if (currentGeneration !== generation || abortController.signal.aborted) {
        teardownResources(mounted, undefined, undefined, undefined);
        return;
      }

      let camera: Camera2d | undefined;
      let timeStepper: TimeStepper | undefined;
      let input: TouchInput | undefined;
      let bytesMap: SheetBytesMap;

      try {
        const cameraPromise = createCamera().then((result) => {
          camera = result;
          return result;
        });
        const timeStepperPromise = makeTimeStepper().then((result) => {
          timeStepper = result;
          return result;
        });
        const inputPromise = makeInput().then((result) => {
          input = result;
          return result;
        });
        const bytesPromise = loadSheetBytes(abortController.signal);
        [camera, timeStepper, input, bytesMap] = await Promise.all([
          cameraPromise,
          timeStepperPromise,
          inputPromise,
          bytesPromise,
        ]);
      } catch (cause) {
        teardownResources(mounted, undefined, timeStepper, input);
        if (currentGeneration !== generation || abortController.signal.aborted) return;
        activeAbort = undefined;
        emit({
          status: "error",
          paused: false,
          pauseReason: null,
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: readErrorInfo(cause),
        });
        return;
      }

      if (currentGeneration !== generation || abortController.signal.aborted) {
        teardownResources(mounted, undefined, timeStepper, input);
        return;
      }

      let images: SpriteImageMap;
      try {
        timeStepper.setMode("fixed");
        timeStepper.setPaused(false);
        timeStepper.reset();
        images = registerSpriteAtlas(mounted, bytesMap);
      } catch (cause) {
        teardownResources(mounted, undefined, timeStepper, input);
        if (currentGeneration !== generation || abortController.signal.aborted) return;
        activeAbort = undefined;
        emit({
          status: "error",
          paused: false,
          pauseReason: null,
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: readErrorInfo(cause),
        });
        return;
      }

      const background = createBackgroundState(random);
      const player = createPlayerState();
      activeAbort = undefined;
      activeView = mounted;
      activeCamera = camera;
      activeTimeStepper = timeStepper;
      activeInput = input;
      activeImages = images;
      activeBackground = background;
      activePlayer = player;
      currentInput = NEUTRAL_PLAYER_INPUT;

      try {
        const [width, height] = state.physicalSize;
        applySizeAndDraw(mounted, camera, timeStepper, images, background, player, width, height);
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

    if (
      !activeView ||
      !activeCamera ||
      !activeTimeStepper ||
      !activeImages ||
      !activeBackground ||
      !activePlayer
    ) {
      emit({
        status: state.status,
        paused: state.paused,
        pauseReason: state.pauseReason,
        physicalSize: [width, height],
        drawableSize: state.drawableSize,
        error: state.error,
      });
      return;
    }

    try {
      applySizeAndDraw(
        activeView,
        activeCamera,
        activeTimeStepper,
        activeImages,
        activeBackground,
        activePlayer,
        width,
        height,
      );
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
      paused: false,
      pauseReason: null,
      physicalSize: state.physicalSize,
      drawableSize: [0, 0],
      error: null,
    });
  }

  return {
    getState: () => state,
    init,
    resize,
    pushInput,
    resetPointer,
    setPaused,
    togglePause,
    resetClock,
    dispose,
  };
}
