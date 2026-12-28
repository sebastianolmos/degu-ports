import type { Sprite2d, Transform2d } from "@degu-gfx/core";
import {
  advanceAnimation,
  createAnimationState,
  getAnimationFrameIndex,
  resetAnimation,
  type AnimationState,
} from "./animation.ts";
import { ATLAS_CLIPS, type SpriteImageMap } from "./atlas.ts";
import { ASPECT_SCALE_Y, buildSquareNdcTransform, ndcTransformToClip } from "./transform.ts";

export const PLAYER_ACC = 0.01;
export const PLAYER_MAX_SPEED = 0.7;
export const PLAYER_FRICC = 0.985;
export const PLAYER_SIZE = 0.5;
export const PLAYER_START_X = 0;
export const PLAYER_START_Y = -0.5;
export const PLAYER_MIN_X = -0.95;
export const PLAYER_MAX_X = 0.95;
export const PLAYER_MIN_Y = -0.95;
export const PLAYER_MAX_Y = 0.92;

export const BULLET_SPEED = 1.5;
export const BULLET_SIZE = 0.5;
export const BULLET_OFFSET_Y = 0.06;
export const BULLET_RELOAD_TIME = 0.4;
export const BULLET_DESPAWN_Y = 1.2;

export const HEART_COUNT_INITIAL = 3;
export const HEART_SIZE = 1;
export const HEART1_POS_X = -0.9;
export const HEARTS_POS_Y = -0.9;
export const HEARTS_SPACING_X = 0.15;

const WHITE_TINT: readonly [number, number, number] = [1, 1, 1];

export type PlayerAnimKey = "slow" | "fast";

export interface PlayerInputSnapshot {
  readonly up: boolean;
  readonly down: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly fire: boolean;
}

export interface PlayerBullet {
  readonly id: number;
  x: number;
  y: number;
  vy: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  animKey: PlayerAnimKey;
  animation: AnimationState;
  reloadTimer: number;
  hearts: number;
  nextBulletId: number;
  bullets: PlayerBullet[];
}

export const NEUTRAL_PLAYER_INPUT: PlayerInputSnapshot = {
  up: false,
  down: false,
  left: false,
  right: false,
  fire: false,
};

export function createPlayerState(): PlayerState {
  const clip = ATLAS_CLIPS.playerSlow;
  return {
    x: PLAYER_START_X,
    y: PLAYER_START_Y,
    vx: 0,
    vy: 0,
    animKey: "slow",
    animation: createAnimationState({
      frameCount: clip.frames.length,
      fps: clip.fps,
      loop: clip.loop,
    }),
    reloadTimer: BULLET_RELOAD_TIME + 1,
    hearts: HEART_COUNT_INITIAL,
    nextBulletId: 0,
    bullets: [],
  };
}

export function derivePlayerInput(heldKeys: readonly string[]): PlayerInputSnapshot {
  if (heldKeys.length === 0) return NEUTRAL_PLAYER_INPUT;
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let fire = false;
  for (const code of heldKeys) {
    switch (code) {
      case "KeyW":
        up = true;
        break;
      case "KeyS":
        down = true;
        break;
      case "KeyA":
        left = true;
        break;
      case "KeyD":
        right = true;
        break;
      case "Space":
        fire = true;
        break;
    }
  }
  return { up, down, left, right, fire };
}

function setPlayerAnimation(player: PlayerState, nextKey: PlayerAnimKey): void {
  if (player.animKey === nextKey) return;
  player.animKey = nextKey;
  resetAnimation(player.animation);
}

/** Advances player bullets upward and removes bullets that exit above the playfield. */
export function updatePlayerBullets(player: PlayerState, deltaSeconds: number): void {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return;
  }

  const kept: PlayerBullet[] = [];
  for (const bullet of player.bullets) {
    if (bullet.y > BULLET_DESPAWN_Y) {
      continue;
    }
    bullet.y += bullet.vy * deltaSeconds * ASPECT_SCALE_Y;
    kept.push(bullet);
  }
  player.bullets = kept;
}

/**
 * Advances the player ship by one fixed tick.
 * Applies symmetric opposite-key cancellation on both axes (DEV-4) and exact 12 fps playback (DEV-8).
 */
export function updatePlayer(
  player: PlayerState,
  input: PlayerInputSnapshot,
  deltaSeconds: number,
): void {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return;
  }

  if (input.up) {
    player.vy += PLAYER_ACC;
    setPlayerAnimation(player, "fast");
  }
  if (input.down) {
    player.vy -= PLAYER_ACC;
    setPlayerAnimation(player, "slow");
  }

  if (input.right) {
    player.vx += PLAYER_ACC;
  }
  if (input.left) {
    player.vx -= PLAYER_ACC;
  }

  if (player.reloadTimer > BULLET_RELOAD_TIME && input.fire) {
    player.bullets.push({
      id: player.nextBulletId,
      x: player.x,
      y: player.y + BULLET_OFFSET_Y,
      vy: BULLET_SPEED,
    });
    player.nextBulletId += 1;
    player.reloadTimer = 0;
  } else {
    player.reloadTimer += deltaSeconds;
  }

  const velSq = player.vx * player.vx + player.vy * player.vy;
  if (velSq > PLAYER_MAX_SPEED * PLAYER_MAX_SPEED) {
    const mag = Math.sqrt(velSq);
    player.vx = (player.vx / mag) * PLAYER_MAX_SPEED;
    player.vy = (player.vy / mag) * PLAYER_MAX_SPEED;
  }

  if (!input.up && !input.down && !input.left && !input.right) {
    player.vx *= PLAYER_FRICC;
    player.vy *= PLAYER_FRICC;
  }

  let nextX = player.x + player.vx * deltaSeconds;
  let nextY = player.y + player.vy * deltaSeconds * ASPECT_SCALE_Y;

  if (nextX < PLAYER_MIN_X || nextX > PLAYER_MAX_X) {
    nextX = player.x;
    player.vx = 0;
  }
  if (nextY < PLAYER_MIN_Y || nextY > PLAYER_MAX_Y) {
    nextY = player.y;
    player.vy = 0;
  }

  player.x = nextX;
  player.y = nextY;

  advanceAnimation(player.animation, deltaSeconds);
}

export function buildPlayerSprites(
  player: PlayerState,
  images: SpriteImageMap,
  worldToClip: Transform2d,
): Sprite2d[] {
  const clip = player.animKey === "fast" ? ATLAS_CLIPS.playerFast : ATLAS_CLIPS.playerSlow;
  const region = clip.frames[getAnimationFrameIndex(player.animation)];
  if (!region) return [];
  return [
    {
      image: images.player,
      transform: ndcTransformToClip(
        buildSquareNdcTransform(player.x, player.y, PLAYER_SIZE),
        worldToClip,
      ),
      tint: WHITE_TINT,
      flipX: false,
      alpha: "blend",
      filter: "nearest",
      region,
    },
  ];
}

export function buildPlayerBulletSprites(
  player: PlayerState,
  images: SpriteImageMap,
  worldToClip: Transform2d,
): Sprite2d[] {
  const region = ATLAS_CLIPS.playerBullet.frames[0];
  if (!region) return [];
  return player.bullets.map((bullet) => ({
    image: images.player,
    transform: ndcTransformToClip(
      buildSquareNdcTransform(bullet.x, bullet.y, BULLET_SIZE),
      worldToClip,
    ),
    tint: WHITE_TINT,
    flipX: false,
    alpha: "blend",
    filter: "nearest",
    region,
  }));
}

export function buildHeartSprites(
  player: PlayerState,
  images: SpriteImageMap,
  worldToClip: Transform2d,
): Sprite2d[] {
  const region = ATLAS_CLIPS.heart.frames[0];
  if (!region) return [];
  const draws: Sprite2d[] = [];
  for (let i = 0; i < player.hearts; i += 1) {
    draws.push({
      image: images.player,
      transform: ndcTransformToClip(
        buildSquareNdcTransform(HEART1_POS_X + i * HEARTS_SPACING_X, HEARTS_POS_Y, HEART_SIZE),
        worldToClip,
      ),
      tint: WHITE_TINT,
      flipX: false,
      alpha: "blend",
      filter: "nearest",
      region,
    });
  }
  return draws;
}
