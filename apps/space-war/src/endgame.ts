import type { Sprite2d, Transform2d } from "@degu-gfx/core";
import {
  advanceAnimation,
  createAnimationState,
  getAnimationFrameIndex,
  type AnimationState,
} from "./animation.ts";
import { ATLAS_CLIPS, type SpriteImageMap } from "./atlas.ts";
import { ASPECT_SCALE_Y, ndcTransformToClip, scaleTransform } from "./transform.ts";

export const GAMEOVER_GRAYSCALE_RATE = 1;
export const GAMEOVER_LETTERS_SCALE_BASE = 0.4;
export const GAMEOVER_LETTERS_SCALE_MAX = 0.3;
export const GAMEOVER_LETTERS_SCALE_RATE = 0.1;
export const GAMEOVER_BACKDROP_SCALE_X = 2;
export const GAMEOVER_BACKDROP_SCALE_Y = 1;
export const WIN_SCALE_X = 2;
export const WIN_SCALE_Y = 2;

const WHITE_TINT: readonly [number, number, number] = [1, 1, 1];

export interface EndgameState {
  grayscale: number;
  lettersScaleOffset: number;
  gameOverBackdrop: AnimationState;
  gameOverLetters: AnimationState;
  winAppear: AnimationState;
}

export function createEndgameState(): EndgameState {
  const backdropClip = ATLAS_CLIPS.gameOverBackdrop;
  const lettersClip = ATLAS_CLIPS.gameOverLetters;
  const winClip = ATLAS_CLIPS.winAppear;
  return {
    grayscale: 0,
    lettersScaleOffset: 0,
    gameOverBackdrop: createAnimationState({
      frameCount: backdropClip.frames.length,
      fps: backdropClip.fps,
      loop: backdropClip.loop,
    }),
    gameOverLetters: createAnimationState({
      frameCount: lettersClip.frames.length,
      fps: lettersClip.fps,
      loop: lettersClip.loop,
    }),
    winAppear: createAnimationState({
      frameCount: winClip.frames.length,
      fps: winClip.fps,
      loop: winClip.loop,
    }),
  };
}

/**
 * Advances Defeat grayscale fade (0 -> 1 over 1.0 s), backdrop/letters 10-frame clips (9 fps),
 * and YOU DIED growth (0.4 -> 0.7 over 3.0 s).
 */
export function updateGameOverAnimation(state: EndgameState, deltaSeconds: number): void {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return;
  }

  advanceAnimation(state.gameOverBackdrop, deltaSeconds);
  advanceAnimation(state.gameOverLetters, deltaSeconds);

  if (state.lettersScaleOffset < GAMEOVER_LETTERS_SCALE_MAX) {
    state.lettersScaleOffset = Math.min(
      GAMEOVER_LETTERS_SCALE_MAX,
      state.lettersScaleOffset + deltaSeconds * GAMEOVER_LETTERS_SCALE_RATE,
    );
  }

  if (state.grayscale < 1) {
    state.grayscale = Math.min(1, Math.max(0, state.grayscale + deltaSeconds * GAMEOVER_GRAYSCALE_RATE));
  }
}

/** Advances the 22-frame Victory burst animation (12 fps, holding the final frame). */
export function updateWinAnimation(state: EndgameState, deltaSeconds: number): void {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return;
  }

  advanceAnimation(state.winAppear, deltaSeconds);
}

/** Builds the colored Defeat banner group: backdrop (600x300) then growing YOU DIED letters. */
export function buildGameOverSprites(
  state: EndgameState,
  images: SpriteImageMap,
  worldToClip: Transform2d,
): Sprite2d[] {
  const backdropRegion = ATLAS_CLIPS.gameOverBackdrop.frames[getAnimationFrameIndex(state.gameOverBackdrop)];
  const lettersRegion = ATLAS_CLIPS.gameOverLetters.frames[getAnimationFrameIndex(state.gameOverLetters)];
  const draws: Sprite2d[] = [];

  if (backdropRegion) {
    draws.push({
      image: images.gameover,
      transform: ndcTransformToClip(
        scaleTransform(GAMEOVER_BACKDROP_SCALE_X, GAMEOVER_BACKDROP_SCALE_Y * ASPECT_SCALE_Y),
        worldToClip,
      ),
      tint: WHITE_TINT,
      flipX: false,
      alpha: "blend",
      filter: "nearest",
      region: backdropRegion,
    });
  }

  if (lettersRegion) {
    const scaleFactor = GAMEOVER_LETTERS_SCALE_BASE + state.lettersScaleOffset;
    draws.push({
      image: images.gameover,
      transform: ndcTransformToClip(
        scaleTransform(2 * scaleFactor, scaleFactor * ASPECT_SCALE_Y),
        worldToClip,
      ),
      tint: WHITE_TINT,
      flipX: false,
      alpha: "blend",
      filter: "nearest",
      region: lettersRegion,
    });
  }

  return draws;
}

/** Builds the colored full-frame Victory banner (600x900). */
export function buildWinSprites(
  state: EndgameState,
  images: SpriteImageMap,
  worldToClip: Transform2d,
): Sprite2d[] {
  const region = ATLAS_CLIPS.winAppear.frames[getAnimationFrameIndex(state.winAppear)];
  if (!region) return [];
  return [
    {
      image: images.win,
      transform: ndcTransformToClip(scaleTransform(WIN_SCALE_X, WIN_SCALE_Y), worldToClip),
      tint: WHITE_TINT,
      flipX: false,
      alpha: "blend",
      filter: "nearest",
      region,
    },
  ];
}
