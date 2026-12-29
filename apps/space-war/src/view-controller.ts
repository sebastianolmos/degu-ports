import {
  createCamera2d,
  createInput,
  createTimeStepper,
  type Camera2d,
  type CameraPose2d,
  type CanvasMetrics,
  type ColliderOverlay2d,
  type InputEvent,
  type InputPoint,
  type PixelRect,
  type Sprite2d,
  type SpriteGroup2d,
  type SpriteImageId,
  type TimeStepper,
  type TouchInput,
  type TouchInputEvent,
  type Transform2d,
  type VirtualGamepadConfig,
  type VirtualGamepadState,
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
import { buildColliderOverlays2d } from "./collisions.ts";
import { CLEAR_COLOR, LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./config.ts";
import {
  DEFAULT_ENEMY_COUNT,
  buildEnemyBulletSprites,
  buildEnemySprites,
  createEnemySystemState,
  getTotalRemainingEnemies,
  parseEnemyCount,
  updateEnemies,
  updateEnemyBullets,
  type EnemySystemState,
} from "./enemies.ts";
import {
  buildGameOverSprites,
  buildWinSprites,
  createEndgameState,
  updateGameOverAnimation,
  updateWinAnimation,
  type EndgameState,
} from "./endgame.ts";
import { NEUTRAL_GAMEPAD_STATE, SPACE_WAR_GAMEPAD_CONFIG } from "./gamepad.ts";
import {
  HEART_COUNT_INITIAL,
  NEUTRAL_PLAYER_INPUT,
  buildHeartSprites,
  buildPlayerBulletSprites,
  buildPlayerSprites,
  combinePlayerInput,
  createPlayerState,
  enterPlayerVictoryState,
  updatePlayer,
  updatePlayerBullets,
  type PlayerInputSnapshot,
  type PlayerState,
} from "./player.ts";
import { createDefaultRandomSource, type RandomSource } from "./random.ts";
import { IDENTITY_TRANSFORM } from "./transform.ts";

export interface ManagedView {
  resize(width: number, height: number): void;
  draw(): void;
  drawableSize(): readonly [number, number];
  setSceneClip(rect: PixelRect | null): void;
  registerSpriteImage(bytes: Uint8Array): SpriteImageId;
  releaseSpriteImage(image: SpriteImageId): void;
  setSpriteGroups(groups: readonly SpriteGroup2d[]): void;
  setColliderOverlays2d(worldToClip: Transform2d, overlays: readonly ColliderOverlay2d[]): void;
  setVirtualGamepad(config: VirtualGamepadConfig | null): void;
  setVirtualGamepadVisible(visible: boolean): void;
  updateVirtualGamepad(changes: readonly TouchInputEvent[]): VirtualGamepadState;
  dispose(): void;
}

export type ViewStatus = "idle" | "initializing" | "ready" | "suspended" | "disposed" | "error";
export type MatchPhase = "playing" | "defeat" | "victory";
export type PauseReason = "manual" | "blur" | "hidden";

export interface ViewErrorInfo {
  readonly code: string;
  readonly detail: string;
}

export interface ControllerState {
  readonly status: ViewStatus;
  readonly phase: MatchPhase;
  readonly paused: boolean;
  readonly pauseReason: PauseReason | null;
  readonly showHitboxes: boolean;
  readonly touchControlsVisible: boolean;
  readonly configuredEnemyCount: number;
  readonly remainingEnemies: number;
  readonly playerHealth: number;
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
  readonly enemyCount?: number;
  readonly initialTouchControlsVisible?: boolean;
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
  pushTouch(event: TouchInputEvent): boolean;
  resetPointer(): boolean;
  resetTouches(): boolean;
  canvasPosition(client: InputPoint, metrics: CanvasMetrics): InputPoint | undefined;
  setPaused(paused: boolean, reason?: PauseReason): void;
  togglePause(): void;
  setShowHitboxes(visible: boolean): void;
  toggleHitboxes(): void;
  setTouchControlsVisible(visible: boolean): void;
  toggleTouchControls(): void;
  setEnemyCount(value: string | number): boolean;
  restart(): boolean;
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
    enemyCount = DEFAULT_ENEMY_COUNT,
    initialTouchControlsVisible = false,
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
  let activeEnemies: EnemySystemState | undefined;
  let activePlayer: PlayerState | undefined;
  let activeEndgame: EndgameState | undefined;
  let activeAbort: AbortController | undefined;
  let pendingInit: Promise<void> | undefined;
  let frameHandle: number | undefined;
  let previousTimestampMs: number | null = null;
  let currentHeldKeys: readonly string[] = [];
  let currentGamepad: VirtualGamepadState = NEUTRAL_GAMEPAD_STATE;
  let currentInput: PlayerInputSnapshot = NEUTRAL_PLAYER_INPUT;
  let touchControlsVisible = Boolean(initialTouchControlsVisible);
  let configuredEnemyCount = parseEnemyCount(enemyCount) ?? DEFAULT_ENEMY_COUNT;
  let generation = 0;

  let state: ControllerState = {
    status: "idle",
    phase: "playing",
    paused: false,
    pauseReason: null,
    showHitboxes: false,
    touchControlsVisible,
    configuredEnemyCount,
    remainingEnemies: 0,
    playerHealth: HEART_COUNT_INITIAL,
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

  function syncGamepadAndInput(nextHeldKeys?: readonly string[]): void {
    if (nextHeldKeys !== undefined) {
      currentHeldKeys = nextHeldKeys;
    }
    if (activeInput && activeView) {
      const touchFrame = activeInput.readTouches();
      currentGamepad = activeView.updateVirtualGamepad(touchFrame.changes);
    } else {
      currentGamepad = NEUTRAL_GAMEPAD_STATE;
    }
    currentInput = combinePlayerInput(currentHeldKeys, currentGamepad, touchControlsVisible);
  }

  function clearHeldInput(): void {
    currentHeldKeys = [];
    currentGamepad = NEUTRAL_GAMEPAD_STATE;
    currentInput = NEUTRAL_PLAYER_INPUT;
    if (!activeInput) return;
    try {
      activeInput.push({ type: "cancel" });
      activeInput.read();
      const touchFrame = activeInput.readTouches();
      activeView?.updateVirtualGamepad(touchFrame.changes);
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
    try {
      view.setVirtualGamepad(null);
    } catch {
      // Best-effort clear before disposal.
    }
    try {
      view.setColliderOverlays2d(IDENTITY_TRANSFORM, []);
    } catch {
      // Best-effort clear before disposal.
    }
    if (images) {
      try {
        view.setSpriteGroups([]);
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
    activeEnemies = undefined;
    activePlayer = undefined;
    activeEndgame = undefined;
    currentHeldKeys = [];
    currentGamepad = NEUTRAL_GAMEPAD_STATE;
    currentInput = NEUTRAL_PLAYER_INPUT;
    teardownResources(viewToClose, imagesToRelease, timeStepperToClose, inputToClose);
  }

  function failActive(cause: unknown, physicalSize: readonly [number, number] = state.physicalSize): void {
    activeAbort?.abort();
    activeAbort = undefined;
    clearActiveState();
    emit({
      status: "error",
      phase: "playing",
      paused: false,
      pauseReason: null,
      showHitboxes: state.showHitboxes,
      touchControlsVisible,
      configuredEnemyCount,
      remainingEnemies: 0,
      playerHealth: 0,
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
      activeEnemies !== undefined &&
      activePlayer !== undefined &&
      activeEndgame !== undefined
    );
  }

  function drawSceneWithCamera(
    view: ManagedView,
    camera: Camera2d,
    images: SpriteImageMap,
    background: BackgroundState,
    enemies: EnemySystemState,
    player: PlayerState,
    endgame: EndgameState,
    phase: MatchPhase,
    showHitboxes: boolean,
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
      // Exact back-to-front order: Nebulae -> Stars -> Planets -> Enemy_Bullets -> Enemies -> Player -> Player_Bullets -> Hearts
      const worldAndHud: Sprite2d[] = [
        ...buildBackgroundSprites(background, images, frame.worldToClip),
        ...buildEnemyBulletSprites(enemies, images, frame.worldToClip),
        ...buildEnemySprites(enemies, images, frame.worldToClip),
        ...buildPlayerSprites(player, images, frame.worldToClip),
        ...buildPlayerBulletSprites(player, images, frame.worldToClip),
        ...buildHeartSprites(player, images, frame.worldToClip),
      ];
      const banner: Sprite2d[] = player.isDead
        ? buildGameOverSprites(endgame, images, frame.worldToClip)
        : phase === "victory"
          ? buildWinSprites(endgame, images, frame.worldToClip)
          : [];
      const worldGrayscale = player.isDead ? Math.min(1, Math.max(0, endgame.grayscale)) : 0;
      view.setSpriteGroups([
        { draws: worldAndHud, grayscale: worldGrayscale },
        { draws: banner, grayscale: 0 },
      ]);
      const overlays = showHitboxes ? buildColliderOverlays2d(player, enemies) : [];
      view.setColliderOverlays2d(frame.worldToClip, overlays);
      view.draw();
      return [drawable[0], drawable[1]];
    } finally {
      frame.dispose();
    }
  }

  function scheduleNextFrame(): void {
    if (
      frameHandle !== undefined ||
      state.status !== "ready" ||
      state.paused ||
      !isMounted()
    ) {
      return;
    }
    frameHandle = scheduleFrame(onAnimationFrame);
  }

  function setPaused(paused: boolean, reason: PauseReason = "manual"): void {
    // DEV-2: pause works across playing, defeat, and victory via shared TimeStepper.
    if (!isMounted() || !activeTimeStepper) return;

    if (paused) {
      if (state.paused) {
        if (
          (reason === "hidden" && state.pauseReason === "blur") ||
          (reason === "manual" && state.pauseReason === "blur")
        ) {
          emit({
            ...state,
            paused: true,
            pauseReason: reason,
            error: null,
          });
        }
        return;
      }

      stopLoop();
      activeTimeStepper.setPaused(true);
      activeTimeStepper.reset();
      if (activeInput) {
        try {
          activeInput.resetTouches();
          syncGamepadAndInput();
        } catch {
          // Ignore touch reset after disposal.
        }
      }
      emit({
        ...state,
        paused: true,
        pauseReason: reason,
        error: null,
      });

      if (
        touchControlsVisible &&
        state.status === "ready" &&
        activeView &&
        activeCamera &&
        activeImages &&
        activeBackground &&
        activeEnemies &&
        activePlayer &&
        activeEndgame
      ) {
        try {
          drawSceneWithCamera(
            activeView,
            activeCamera,
            activeImages,
            activeBackground,
            activeEnemies,
            activePlayer,
            activeEndgame,
            state.phase,
            state.showHitboxes,
          );
        } catch (cause) {
          failActive(cause);
        }
      }
      return;
    }

    if (!state.paused) return;

    activeTimeStepper.setPaused(false);
    activeTimeStepper.reset();
    previousTimestampMs = null;
    emit({
      ...state,
      paused: false,
      pauseReason: null,
      error: null,
    });
    scheduleNextFrame();
  }

  function togglePause(): void {
    setPaused(!state.paused, "manual");
  }

  function setShowHitboxes(visible: boolean): void {
    if (state.showHitboxes === visible) return;
    const nextState: ControllerState = {
      ...state,
      showHitboxes: visible,
    };
    emit(nextState);

    if (
      state.status === "ready" &&
      activeView &&
      activeCamera &&
      activeImages &&
      activeBackground &&
      activeEnemies &&
      activePlayer &&
      activeEndgame
    ) {
      try {
        drawSceneWithCamera(
          activeView,
          activeCamera,
          activeImages,
          activeBackground,
          activeEnemies,
          activePlayer,
          activeEndgame,
          state.phase,
          visible,
        );
      } catch (cause) {
        failActive(cause);
      }
    }
  }

  function toggleHitboxes(): void {
    setShowHitboxes(!state.showHitboxes);
  }

  function setTouchControlsVisible(visible: boolean): void {
    if (touchControlsVisible === visible && state.touchControlsVisible === visible) return;
    touchControlsVisible = visible;

    if (activeView && activeInput) {
      try {
        activeView.setVirtualGamepadVisible(visible);
        if (!visible) {
          activeInput.resetTouches();
        }
        syncGamepadAndInput();
      } catch (cause) {
        failActive(cause);
        return;
      }
    } else if (!visible) {
      currentGamepad = NEUTRAL_GAMEPAD_STATE;
      currentInput = combinePlayerInput(currentHeldKeys, NEUTRAL_GAMEPAD_STATE, false);
    }

    emit({
      ...state,
      touchControlsVisible: visible,
    });

    if (
      state.status === "ready" &&
      activeView &&
      activeCamera &&
      activeImages &&
      activeBackground &&
      activeEnemies &&
      activePlayer &&
      activeEndgame
    ) {
      try {
        drawSceneWithCamera(
          activeView,
          activeCamera,
          activeImages,
          activeBackground,
          activeEnemies,
          activePlayer,
          activeEndgame,
          state.phase,
          state.showHitboxes,
        );
      } catch (cause) {
        failActive(cause);
      }
    }
  }

  function toggleTouchControls(): void {
    setTouchControlsVisible(!state.touchControlsVisible);
  }

  function setEnemyCount(value: string | number): boolean {
    const parsed = parseEnemyCount(value);
    if (parsed === null) {
      return false;
    }
    configuredEnemyCount = parsed;
    emit({
      ...state,
      configuredEnemyCount: parsed,
    });
    return true;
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
      !activeEnemies ||
      !activePlayer ||
      !activeEndgame
    ) {
      previousTimestampMs = null;
      return;
    }

    const elapsedSeconds = computeElapsedSeconds(previousTimestampMs, timestampMs);
    previousTimestampMs = timestampMs;

    try {
      syncGamepadAndInput();
      const steps = activeTimeStepper.advance(elapsedSeconds);
      let nextPhase: MatchPhase = state.phase;

      for (let i = 0; i < steps.count; i += 1) {
        const enemiesAmountBefore = getTotalRemainingEnemies(activeEnemies);
        updateBackground(activeBackground, steps.seconds, random);
        updateEnemies(activeEnemies, activePlayer, steps.seconds, random);
        updateEnemyBullets(activeEnemies, steps.seconds);
        updatePlayerBullets(activePlayer, steps.seconds);
        updatePlayer(
          activePlayer,
          currentInput,
          steps.seconds,
          activeEnemies.bullets,
          nextPhase === "victory" ? 0 : enemiesAmountBefore,
        );

        // DEV-2 & DEV-3: Defeat locks on isExploding; endgame animations step on the shared clock.
        if (activePlayer.isExploding || activePlayer.isDead) {
          nextPhase = "defeat";
          if (activePlayer.isDead) {
            updateGameOverAnimation(activeEndgame, steps.seconds);
          }
        } else if (nextPhase === "victory") {
          updateWinAnimation(activeEndgame, steps.seconds);
        } else if (getTotalRemainingEnemies(activeEnemies) === 0) {
          nextPhase = "victory";
          enterPlayerVictoryState(activePlayer);
        }
      }

      const drawnSize = drawSceneWithCamera(
        activeView,
        activeCamera,
        activeImages,
        activeBackground,
        activeEnemies,
        activePlayer,
        activeEndgame,
        nextPhase,
        state.showHitboxes,
      );
      if (!drawnSize) {
        stopLoop();
        activeTimeStepper.reset();
        clearHeldInput();
        emit({
          ...state,
          status: "suspended",
          phase: nextPhase,
          remainingEnemies: getTotalRemainingEnemies(activeEnemies),
          playerHealth: activePlayer.health,
          drawableSize: [0, 0],
          error: null,
        });
        return;
      }

      const remainingEnemies = getTotalRemainingEnemies(activeEnemies);
      const playerHealth = activePlayer.health;

      if (
        drawnSize[0] !== state.drawableSize[0] ||
        drawnSize[1] !== state.drawableSize[1] ||
        nextPhase !== state.phase ||
        remainingEnemies !== state.remainingEnemies ||
        playerHealth !== state.playerHealth
      ) {
        emit({
          ...state,
          status: "ready",
          phase: nextPhase,
          remainingEnemies,
          playerHealth,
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
    enemies: EnemySystemState,
    player: PlayerState,
    endgame: EndgameState,
    width: number,
    height: number,
  ): void {
    view.resize(width, height);
    const remainingEnemies = getTotalRemainingEnemies(enemies);
    const playerHealth = player.health;

    if (width === 0 || height === 0) {
      stopLoop();
      timeStepper.reset();
      clearHeldInput();
      emit({
        ...state,
        status: "suspended",
        remainingEnemies,
        playerHealth,
        physicalSize: [width, height],
        drawableSize: [0, 0],
        error: null,
      });
      return;
    }

    const drawnSize = drawSceneWithCamera(
      view,
      camera,
      images,
      background,
      enemies,
      player,
      endgame,
      state.phase,
      state.showHitboxes,
    );
    if (!drawnSize) {
      stopLoop();
      timeStepper.reset();
      clearHeldInput();
      emit({
        ...state,
        status: "suspended",
        remainingEnemies,
        playerHealth,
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
      ...state,
      status: "ready",
      remainingEnemies,
      playerHealth,
      physicalSize: [width, height],
      drawableSize: drawnSize,
      error: null,
    });
    if (!state.paused) {
      scheduleNextFrame();
    }
  }

  function restart(): boolean {
    if (
      !activeView ||
      !activeCamera ||
      !activeTimeStepper ||
      !activeInput ||
      !activeImages
    ) {
      return false;
    }

    stopLoop();
    activeTimeStepper.setPaused(false);
    activeTimeStepper.reset();
    previousTimestampMs = null;

    clearHeldInput();
    try {
      activeInput.resetPointer();
      activeInput.resetTouches();
      syncGamepadAndInput([]);
    } catch {
      // Ignore input reset errors if unexpectedly disposed.
    }

    const background = createBackgroundState(random);
    const enemies = createEnemySystemState(configuredEnemyCount, random);
    const player = createPlayerState();
    const endgame = createEndgameState();

    activeBackground = background;
    activeEnemies = enemies;
    activePlayer = player;
    activeEndgame = endgame;

    state = {
      ...state,
      phase: "playing",
      paused: false,
      pauseReason: null,
      showHitboxes: false,
      touchControlsVisible,
      configuredEnemyCount,
      remainingEnemies: getTotalRemainingEnemies(enemies),
      playerHealth: player.health,
      error: null,
    };

    try {
      const [width, height] = state.physicalSize;
      applySizeAndDraw(
        activeView,
        activeCamera,
        activeTimeStepper,
        activeImages,
        background,
        enemies,
        player,
        endgame,
        width,
        height,
      );
      return true;
    } catch (cause) {
      failActive(cause);
      return false;
    }
  }

  function pushInput(event: InputEvent): boolean {
    if (!activeInput) return false;
    const changed = activeInput.push(event);
    const frame = activeInput.read();
    try {
      syncGamepadAndInput(frame.heldKeys);
    } catch (cause) {
      failActive(cause);
      return false;
    }

    for (const change of frame.changes) {
      if (change.type === "key" && change.down && !change.repeat) {
        if (change.code === "KeyP") {
          togglePause();
        } else if (
          change.code === "Tab" &&
          state.status === "ready" &&
          !state.paused &&
          state.phase === "playing"
        ) {
          toggleHitboxes();
        }
      } else if (change.type === "focus" && !change.focused) {
        setPaused(true, "blur");
      }
    }

    return changed;
  }

  function pushTouch(event: TouchInputEvent): boolean {
    if (!activeInput) return false;
    const changed = activeInput.pushTouch(event);
    try {
      syncGamepadAndInput();
    } catch (cause) {
      failActive(cause);
      return false;
    }
    return changed;
  }

  function resetPointer(): boolean {
    if (!activeInput) return false;
    const changed = activeInput.resetPointer();
    const frame = activeInput.read();
    try {
      syncGamepadAndInput(frame.heldKeys);
    } catch (cause) {
      failActive(cause);
      return false;
    }
    return changed;
  }

  function resetTouches(): boolean {
    if (!activeInput) return false;
    const changed = activeInput.resetTouches();
    try {
      syncGamepadAndInput();
    } catch (cause) {
      failActive(cause);
      return false;
    }
    return changed;
  }

  function canvasPosition(client: InputPoint, metrics: CanvasMetrics): InputPoint | undefined {
    if (!activeInput) return undefined;
    return activeInput.canvasPosition(client, metrics);
  }

  async function init(): Promise<void> {
    if (activeView) return;
    if (pendingInit) return pendingInit;

    const currentGeneration = ++generation;
    const abortController = new AbortController();
    activeAbort = abortController;

    emit({
      status: "initializing",
      phase: "playing",
      paused: false,
      pauseReason: null,
      showHitboxes: false,
      touchControlsVisible,
      configuredEnemyCount,
      remainingEnemies: 0,
      playerHealth: HEART_COUNT_INITIAL,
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
          phase: "playing",
          paused: false,
          pauseReason: null,
          showHitboxes: false,
          touchControlsVisible,
          configuredEnemyCount,
          remainingEnemies: 0,
          playerHealth: 0,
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
      let initAbortedOrFailed = false;

      const cameraPromise = createCamera().then((result) => {
        camera = result;
        return result;
      });
      const timeStepperPromise = makeTimeStepper().then((result) => {
        if (initAbortedOrFailed) {
          safeDispose(result);
          return result;
        }
        timeStepper = result;
        return result;
      });
      const inputPromise = makeInput().then((result) => {
        if (initAbortedOrFailed) {
          safeDispose(result);
          return result;
        }
        input = result;
        return result;
      });
      const bytesPromise = loadSheetBytes(abortController.signal);

      try {
        [camera, timeStepper, input, bytesMap] = await Promise.all([
          cameraPromise,
          timeStepperPromise,
          inputPromise,
          bytesPromise,
        ]);
      } catch (cause) {
        initAbortedOrFailed = true;
        void cameraPromise.catch(() => {});
        void timeStepperPromise.catch(() => {});
        void inputPromise.catch(() => {});
        void bytesPromise.catch(() => {});
        teardownResources(mounted, undefined, timeStepper, input);
        if (currentGeneration !== generation || abortController.signal.aborted) return;
        activeAbort = undefined;
        emit({
          status: "error",
          phase: "playing",
          paused: false,
          pauseReason: null,
          showHitboxes: false,
          touchControlsVisible,
          configuredEnemyCount,
          remainingEnemies: 0,
          playerHealth: 0,
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: readErrorInfo(cause),
        });
        return;
      }

      if (currentGeneration !== generation || abortController.signal.aborted) {
        initAbortedOrFailed = true;
        teardownResources(mounted, undefined, timeStepper, input);
        return;
      }

      let images: SpriteImageMap | undefined;
      try {
        timeStepper.setMode("fixed");
        timeStepper.setPaused(false);
        timeStepper.reset();
        images = registerSpriteAtlas(mounted, bytesMap);
        mounted.setVirtualGamepad(SPACE_WAR_GAMEPAD_CONFIG);
        mounted.setVirtualGamepadVisible(touchControlsVisible);
      } catch (cause) {
        teardownResources(mounted, images, timeStepper, input);
        if (currentGeneration !== generation || abortController.signal.aborted) return;
        activeAbort = undefined;
        emit({
          status: "error",
          phase: "playing",
          paused: false,
          pauseReason: null,
          showHitboxes: false,
          touchControlsVisible,
          configuredEnemyCount,
          remainingEnemies: 0,
          playerHealth: 0,
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: readErrorInfo(cause),
        });
        return;
      }

      const background = createBackgroundState(random);
      const enemies = createEnemySystemState(configuredEnemyCount, random);
      const player = createPlayerState();
      const endgame = createEndgameState();
      activeAbort = undefined;
      activeView = mounted;
      activeCamera = camera;
      activeTimeStepper = timeStepper;
      activeInput = input;
      activeImages = images;
      activeBackground = background;
      activeEnemies = enemies;
      activePlayer = player;
      activeEndgame = endgame;
      currentHeldKeys = [];
      currentGamepad = NEUTRAL_GAMEPAD_STATE;
      currentInput = NEUTRAL_PLAYER_INPUT;

      try {
        const [width, height] = state.physicalSize;
        applySizeAndDraw(
          mounted,
          camera,
          timeStepper,
          images,
          background,
          enemies,
          player,
          endgame,
          width,
          height,
        );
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
      !activeEnemies ||
      !activePlayer ||
      !activeEndgame
    ) {
      emit({
        ...state,
        physicalSize: [width, height],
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
        activeEnemies,
        activePlayer,
        activeEndgame,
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
      phase: "playing",
      paused: false,
      pauseReason: null,
      showHitboxes: false,
      touchControlsVisible,
      configuredEnemyCount,
      remainingEnemies: 0,
      playerHealth: HEART_COUNT_INITIAL,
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
    pushTouch,
    resetPointer,
    resetTouches,
    canvasPosition,
    setPaused,
    togglePause,
    setShowHitboxes,
    toggleHitboxes,
    setTouchControlsVisible,
    toggleTouchControls,
    setEnemyCount,
    restart,
    resetClock,
    dispose,
  };
}
