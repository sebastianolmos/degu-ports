import { CLEAR_COLOR } from "./config.ts";

export interface ManagedView {
  resize(width: number, height: number): void;
  draw(): void;
  drawableSize(): readonly [number, number];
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

export interface SpaceWarControllerOptions {
  readonly canvas: HTMLCanvasElement;
  readonly createView: CreateViewFn;
  readonly onStateChange?: (state: ControllerState) => void;
}

export interface SpaceWarController {
  getState(): ControllerState;
  init(): Promise<void>;
  resize(width: number, height: number): void;
  dispose(): void;
}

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

export function createSpaceWarController(options: SpaceWarControllerOptions): SpaceWarController {
  const { canvas, createView, onStateChange } = options;

  let activeView: ManagedView | undefined;
  let pendingInit: Promise<void> | undefined;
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

  function applySizeAndDraw(view: ManagedView, width: number, height: number): void {
    view.resize(width, height);
    if (width === 0 || height === 0) {
      emit({
        status: "suspended",
        physicalSize: [width, height],
        drawableSize: [0, 0],
        error: null,
      });
      return;
    }
    view.draw();
    const drawable = view.drawableSize();
    emit({
      status: "ready",
      physicalSize: [width, height],
      drawableSize: [drawable[0], drawable[1]],
      error: null,
    });
  }

  function disposeViewSafe(view: ManagedView | undefined): void {
    if (!view) return;
    try {
      view.dispose();
    } catch {
      // Disposal must remain idempotent and never break teardown paths.
    }
  }

  async function init(): Promise<void> {
    if (activeView) return;
    if (pendingInit) return pendingInit;

    const currentGeneration = ++generation;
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
        if (currentGeneration !== generation) return;
        emit({
          status: "error",
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: readErrorInfo(cause),
        });
        return;
      }

      if (currentGeneration !== generation) {
        disposeViewSafe(mounted);
        return;
      }

      activeView = mounted;
      try {
        const [width, height] = state.physicalSize;
        applySizeAndDraw(mounted, width, height);
      } catch (cause) {
        disposeViewSafe(mounted);
        activeView = undefined;
        emit({
          status: "error",
          physicalSize: state.physicalSize,
          drawableSize: [0, 0],
          error: readErrorInfo(cause),
        });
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

    if (!activeView) {
      emit({
        status: state.status,
        physicalSize: [width, height],
        drawableSize: state.drawableSize,
        error: state.error,
      });
      return;
    }

    try {
      applySizeAndDraw(activeView, width, height);
    } catch (cause) {
      const viewToClose = activeView;
      activeView = undefined;
      disposeViewSafe(viewToClose);
      emit({
        status: "error",
        physicalSize: [width, height],
        drawableSize: [0, 0],
        error: readErrorInfo(cause),
      });
    }
  }

  function dispose(): void {
    generation += 1;
    pendingInit = undefined;
    const viewToClose = activeView;
    activeView = undefined;
    disposeViewSafe(viewToClose);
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
