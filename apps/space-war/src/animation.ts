export interface AnimationSpec {
  readonly frameCount: number;
  readonly fps: number;
  readonly loop: boolean;
}

export interface AnimationState {
  readonly frameCount: number;
  readonly fps: number;
  readonly loop: boolean;
  position: number;
  isFinished: boolean;
}

const COMPLETION_EPSILON = 1e-12;

export function createAnimationState(spec: AnimationSpec): AnimationState {
  if (!Number.isInteger(spec.frameCount) || spec.frameCount < 1) {
    throw new RangeError(`Animation frameCount must be a positive integer, got ${spec.frameCount}`);
  }
  if (!Number.isFinite(spec.fps) || spec.fps < 0) {
    throw new RangeError(`Animation fps must be finite and non-negative, got ${spec.fps}`);
  }
  return {
    frameCount: spec.frameCount,
    fps: spec.fps,
    loop: spec.loop,
    position: 0,
    isFinished: false,
  };
}

export function resetAnimation(state: AnimationState): void {
  state.position = 0;
  state.isFinished = false;
}

/**
 * Advances frame position using a remainder-preserving accumulator (`>=`, matching DEGU 021, DEV-8).
 * Returns true on the step that transitions a non-looping clip to finished.
 */
export function advanceAnimation(state: AnimationState, seconds: number): boolean {
  if (state.frameCount <= 1 || state.fps <= 0 || !Number.isFinite(seconds) || seconds <= 0) {
    return false;
  }

  const delta = seconds * state.fps;
  if (state.loop) {
    const wrapped = (state.position + delta) % state.frameCount;
    state.position = wrapped < 0 ? wrapped + state.frameCount : wrapped;
    return false;
  }

  if (state.isFinished || state.position >= state.frameCount) {
    state.position = state.frameCount;
    state.isFinished = true;
    return false;
  }

  const remaining = state.frameCount - state.position;
  if (delta + COMPLETION_EPSILON >= remaining) {
    state.position = state.frameCount;
    state.isFinished = true;
    return true;
  }

  state.position += delta;
  return false;
}

export function getAnimationFrameIndex(state: AnimationState): number {
  if (state.frameCount <= 1) return 0;
  const clamped = Math.max(0, Math.floor(state.position));
  return Math.min(clamped, state.frameCount - 1);
}
