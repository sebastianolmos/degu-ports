import type { Sprite2d, Transform2d, VirtualGamepadState } from "@degu-gfx/core";
import {
  advanceAnimation,
  createAnimationState,
  getAnimationFrameIndex,
  type AnimationState,
} from "./animation.ts";
import { ATLAS_CLIPS, type SpriteImageMap } from "./atlas.ts";
import {
  ENEMY_BULLET_HITBOX_RADIUS,
  PLAYER_HITBOX_RADIUS,
  circlesCollideNdc,
} from "./collisions.ts";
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

export const HURTED_TIME = 1.5;
export const PLAYER_LEAVE_SPEED = 0.1;
export const PLAYER_LEAVE_MAX_Y = 1.5;

export const HEART_COUNT_INITIAL = 3;
export const HEART_SIZE = 1;
export const HEART1_POS_X = -0.9;
export const HEARTS_POS_Y = -0.9;
export const HEARTS_SPACING_X = 0.15;

const WHITE_TINT: readonly [number, number, number] = [1, 1, 1];

export type PlayerAnimKey = "slow" | "fast" | "hurt" | "explode";

export interface EnemyBulletHitTarget {
  readonly archetype: 0 | 1 | 2;
  readonly x: number;
  readonly y: number;
  vy: number;
  canCollide: boolean;
  isExploding: boolean;
  animKey: "shooted" | "explode";
  animation: AnimationState;
}

export interface PlayerInputSnapshot {
  readonly up: boolean;
  readonly down: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly fire: boolean;
  readonly analogX?: number;
  readonly analogY?: number;
}

export interface PlayerBullet {
  readonly id: number;
  x: number;
  y: number;
  vy: number;
  canCollide: boolean;
  toDelete: boolean;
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
  health: number;
  isHurted: boolean;
  hurtTimer: number;
  isExploding: boolean;
  isDead: boolean;
  canCollide: boolean;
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
    health: HEART_COUNT_INITIAL,
    isHurted: false,
    hurtTimer: 0,
    isExploding: false,
    isDead: false,
    canCollide: true,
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

/**
 * Combines held keyboard state with the optional virtual gamepad state (DEGU 025).
 * Held keyboard movement overrides joystick movement; Fire combines via OR.
 * When hidden, gamepad state is ignored and keyboard input stays intact.
 */
export function combinePlayerInput(
  heldKeys: readonly string[],
  gamepad: VirtualGamepadState,
  gamepadVisible: boolean,
): PlayerInputSnapshot {
  const kb = derivePlayerInput(heldKeys);
  if (!gamepadVisible) {
    return kb;
  }
  const keyboardMove = kb.up || kb.down || kb.left || kb.right;
  const fire = kb.fire || gamepad.buttonDown;
  if (keyboardMove) {
    return {
      up: kb.up,
      down: kb.down,
      left: kb.left,
      right: kb.right,
      fire,
    };
  }
  const [rawX, rawY] = gamepad.direction;
  const analogX = Number.isFinite(rawX) ? rawX : 0;
  const analogY = Number.isFinite(rawY) ? rawY : 0;
  if (analogX === 0 && analogY === 0) {
    if (fire === kb.fire) {
      return kb;
    }
    return { up: false, down: false, left: false, right: false, fire };
  }
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    fire,
    analogX,
    analogY,
  };
}

function getPlayerClip(key: PlayerAnimKey) {
  switch (key) {
    case "fast":
      return ATLAS_CLIPS.playerFast;
    case "hurt":
      return ATLAS_CLIPS.playerHurt;
    case "explode":
      return ATLAS_CLIPS.playerExplode;
    case "slow":
      return ATLAS_CLIPS.playerSlow;
  }
}

function setPlayerAnimation(player: PlayerState, nextKey: PlayerAnimKey): void {
  if (player.animKey === nextKey) return;
  const clip = getPlayerClip(nextKey);
  player.animKey = nextKey;
  player.animation = createAnimationState({
    frameCount: clip.frames.length,
    fps: clip.fps,
    loop: clip.loop,
  });
}

/** Transitions a surviving player ship into the Victory state ("fast" thruster, non-collidable). */
export function enterPlayerVictoryState(player: PlayerState): void {
  if (player.isExploding || player.isDead) return;
  player.canCollide = false;
  player.isHurted = false;
  setPlayerAnimation(player, "fast");
}

function getEnemyBulletExplodeClip(archetype: 0 | 1 | 2) {
  switch (archetype) {
    case 0:
      return ATLAS_CLIPS.enemy0.bulletExplode;
    case 1:
      return ATLAS_CLIPS.enemy1.bulletExplode;
    case 2:
      return ATLAS_CLIPS.enemy2.bulletExplode;
  }
}

/** Advances player bullets upward and removes bullets that exit above the playfield or hit an enemy. */
export function updatePlayerBullets(player: PlayerState, deltaSeconds: number): void {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return;
  }

  const kept: PlayerBullet[] = [];
  for (const bullet of player.bullets) {
    if (bullet.y > BULLET_DESPAWN_Y || bullet.toDelete) {
      continue;
    }
    bullet.y += bullet.vy * deltaSeconds * ASPECT_SCALE_Y;
    kept.push(bullet);
  }
  player.bullets = kept;
}

/**
 * Advances the player ship by one fixed tick.
 * Applies symmetric opposite-key cancellation on both axes (DEV-4), exact 12 fps playback (DEV-8),
 * hurt invulnerability (1.5 s), enemy bullet damage, death explosion (10f @ 9 fps),
 * Defeat-over-Victory lock (DEV-3), and Victory upward exit.
 */
export function updatePlayer(
  player: PlayerState,
  input: PlayerInputSnapshot,
  deltaSeconds: number,
  enemyBullets: readonly EnemyBulletHitTarget[] = [],
  enemiesAmount = 1,
): void {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return;
  }

  // DEV-3: once player starts exploding, Defeat is locked and cannot be overridden by Victory.
  if (player.isExploding || player.isDead) {
    if (player.isExploding && !player.isDead) {
      advanceAnimation(player.animation, deltaSeconds);
      if (player.animation.isFinished) {
        player.isDead = true;
        player.canCollide = false;
      }
    }
    return;
  }

  if (enemiesAmount <= 0) {
    enterPlayerVictoryState(player);
    if (player.y < PLAYER_LEAVE_MAX_Y) {
      player.y += PLAYER_LEAVE_SPEED * deltaSeconds * ASPECT_SCALE_Y;
    }
    advanceAnimation(player.animation, deltaSeconds);
    return;
  }

  if (player.hurtTimer > HURTED_TIME && player.isHurted) {
    player.isHurted = false;
    setPlayerAnimation(player, "slow");
    player.hurtTimer = 0;
  } else {
    player.hurtTimer += deltaSeconds;
  }

  const hasKeyboardMove = input.up || input.down || input.left || input.right;
  const rawAnalogX = input.analogX ?? 0;
  const rawAnalogY = input.analogY ?? 0;
  const analogX = Number.isFinite(rawAnalogX) ? rawAnalogX : 0;
  const analogY = Number.isFinite(rawAnalogY) ? rawAnalogY : 0;
  const hasAnalogMove = !hasKeyboardMove && (analogX !== 0 || analogY !== 0);

  if (hasKeyboardMove) {
    if (input.up) {
      player.vy += PLAYER_ACC;
      if (player.animKey === "slow" && !player.isHurted) {
        setPlayerAnimation(player, "fast");
      }
    }
    if (input.down) {
      player.vy -= PLAYER_ACC;
      if (player.animKey === "fast" && !player.isHurted) {
        setPlayerAnimation(player, "slow");
      }
    }

    if (input.right) {
      player.vx += PLAYER_ACC;
    }
    if (input.left) {
      player.vx -= PLAYER_ACC;
    }
  } else if (hasAnalogMove) {
    player.vx += analogX * PLAYER_ACC;
    player.vy += analogY * PLAYER_ACC;
    if (analogY > 0 && player.animKey === "slow" && !player.isHurted) {
      setPlayerAnimation(player, "fast");
    } else if (analogY < 0 && player.animKey === "fast" && !player.isHurted) {
      setPlayerAnimation(player, "slow");
    }
  }

  if (player.reloadTimer > BULLET_RELOAD_TIME && input.fire) {
    player.bullets.push({
      id: player.nextBulletId,
      x: player.x,
      y: player.y + BULLET_OFFSET_Y,
      vy: BULLET_SPEED,
      canCollide: true,
      toDelete: false,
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

  if (!hasKeyboardMove && !hasAnalogMove) {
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

  if (player.canCollide && !player.isHurted) {
    for (const bullet of enemyBullets) {
      if (!bullet.canCollide || bullet.isExploding) continue;
      if (
        circlesCollideNdc(
          { x: player.x, y: player.y, radius: PLAYER_HITBOX_RADIUS },
          { x: bullet.x, y: bullet.y, radius: ENEMY_BULLET_HITBOX_RADIUS },
        )
      ) {
        bullet.vy = 0;
        bullet.canCollide = false;
        bullet.isExploding = true;
        bullet.animKey = "explode";
        const explodeClip = getEnemyBulletExplodeClip(bullet.archetype);
        bullet.animation = createAnimationState({
          frameCount: explodeClip.frames.length,
          fps: explodeClip.fps,
          loop: explodeClip.loop,
        });

        player.health = Math.max(0, player.health - 1);
        player.hearts = Math.max(0, player.hearts - 1);
        player.hurtTimer = 0;

        if (player.health > 0) {
          player.isHurted = true;
          setPlayerAnimation(player, "hurt");
        } else {
          player.canCollide = false;
          player.isHurted = false;
          player.isExploding = true;
          setPlayerAnimation(player, "explode");
        }
        break;
      }
    }
  }

  advanceAnimation(player.animation, deltaSeconds);
}

export function buildPlayerSprites(
  player: PlayerState,
  images: SpriteImageMap,
  worldToClip: Transform2d,
): Sprite2d[] {
  if (player.isDead) {
    return [];
  }
  const clip = getPlayerClip(player.animKey);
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
