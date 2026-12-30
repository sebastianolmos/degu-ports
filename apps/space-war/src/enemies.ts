import type { Sprite2d, Transform2d } from "@degu-gfx/core";
import {
  advanceAnimation,
  createAnimationState,
  getAnimationFrameIndex,
  type AnimationState,
} from "./animation.ts";
import { ATLAS_CLIPS, type EnemyAtlasClips, type SpriteImageMap } from "./atlas.ts";
import {
  ENEMY_HITBOX_RADIUS,
  PLAYER_BULLET_HITBOX_RADIUS,
  circlesCollideNdc,
} from "./collisions.ts";
import type { PlayerState } from "./player.ts";
import type { RandomSource } from "./random.ts";
import {
  ASPECT_SCALE_Y,
  buildFlippedSquareNdcTransform,
  ndcTransformToClip,
} from "./transform.ts";

export const DEFAULT_ENEMY_COUNT = 15;
export const MIN_ENEMY_COUNT = 1;
export const MAX_ENEMY_COUNT = 99;
export const QUICK_ENEMY_COUNT = 3;

export const ENEMY_ENABLED_POSY = 0.95;
export const ENEMY_SIZE = 0.5;
export const ENEMY_BULLET_SIZE = 0.5;
export const ENEMY_BULLET_DESPAWN_Y = -1.1;
export const ENEMY_LEAVE_SPEED = 0.15;
export const ENEMY_LEAVE_MIN_Y = -1.5;

export const ENEMY0_AMOUNT = 5;
export const ENEMY0_SPAWN_SPEED = 0.2;
export const ENEMY0_SPAWN_POSY = 1.3;
export const ENEMY0_POSY = 0.8;
export const ENEMY0_RELOAD_TIME = 0.65;
export const ENEMY0_DESCENT_SHOOT_PROBABILITY = 0.5;
export const BULLET0_SPEED = 0.8;
export const BULLET0_SAVE_ZONE_TIME = 2;

export const ENEMY1_AMOUNT = 6;
export const ENEMY1_SPAWN_SPEED = 0.2;
export const ENEMY1_SPAWN_POSY = 1.3;
export const ENEMY1_POSY = 0.7;
export const ENEMY1_RELOAD_TIME = 1;
export const ENEMY1_SHOOT_PROBABILITY = 0.5;
export const BULLET1_SPEED = 0.9;
export const ENEMY1_WAYPOINT_EPS_SQ = 0.001;

export const ENEMY2_AMOUNT = 7;
export const ENEMY2_SPAWN_POSY = 1.5;
export const ENEMY2_POSY = 0.7;
export const ENEMY2_CENTER_SPEED = 0.2;
export const ENEMY2_ANGULAR_SPEED = 0.2;
export const ENEMY2_RADIUS = 0.35;
export const ENEMY2_ELLIPSE_SCALE_X = 2.5;
export const ENEMY2_RELOAD_TIME = 0.7;
export const ENEMY2_SHOOT_PROBABILITY = 0.3;
export const BULLET2_SPEED = 0.8;

const WHITE_TINT: readonly [number, number, number] = [1, 1, 1];
const INTEGER_PATTERN = /^\d+$/;

export type EnemyArchetype = 0 | 1 | 2;
export type EnemyAnimKey = "flying" | "explode";
export type EnemyBulletAnimKey = "shooted" | "explode";

export interface WaveSpec {
  readonly archetype: EnemyArchetype;
  readonly count: number;
}

const WAVE_SPECS: readonly WaveSpec[] = [
  { archetype: 0, count: ENEMY0_AMOUNT },
  { archetype: 1, count: ENEMY1_AMOUNT },
  { archetype: 2, count: ENEMY2_AMOUNT },
] as const;

export interface EnemyEntity {
  readonly id: number;
  readonly archetype: EnemyArchetype;
  x: number;
  y: number;
  health: number;
  canInteract: boolean;
  canCollide: boolean;
  isExploding: boolean;
  reloadTimer: number;
  dirX: number;
  dirY: number;
  targetX: number;
  targetY: number;
  theta: number;
  animKey: EnemyAnimKey;
  animation: AnimationState;
}

export interface EnemyBullet {
  readonly id: number;
  readonly archetype: EnemyArchetype;
  x: number;
  y: number;
  vy: number;
  canCollide: boolean;
  isExploding: boolean;
  animKey: EnemyBulletAnimKey;
  animation: AnimationState;
}

export interface EnemySystemState {
  readonly initialCount: number;
  remainingToSpawn: number;
  currentArchetype: EnemyArchetype;
  enemies: EnemyEntity[];
  bullets: EnemyBullet[];
  nextEnemyId: number;
  nextBulletId: number;
  enemy0Timer: number;
  enemy0SavedIndex: number;
  enemy0SavedIncrease: 1 | -1;
  enemy0GoForward: boolean;
  enemy2CenterX: number;
  enemy2CenterY: number;
  enemy2CanInteract: boolean;
}

function getEnemyClips(archetype: EnemyArchetype): EnemyAtlasClips {
  switch (archetype) {
    case 0:
      return ATLAS_CLIPS.enemy0;
    case 1:
      return ATLAS_CLIPS.enemy1;
    case 2:
      return ATLAS_CLIPS.enemy2;
  }
}

/** Validates an integer enemy count in [1, 99] (DEV-7). Returns null for invalid input. */
export function parseEnemyCount(raw: string | number): number | null {
  if (typeof raw === "number") {
    if (!Number.isInteger(raw) || raw < MIN_ENEMY_COUNT || raw > MAX_ENEMY_COUNT) {
      return null;
    }
    return raw;
  }
  const trimmed = raw.trim();
  if (!INTEGER_PATTERN.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(parsed) || parsed < MIN_ENEMY_COUNT || parsed > MAX_ENEMY_COUNT) {
    return null;
  }
  return parsed;
}

/**
 * Selects the next wave archetype preserving canonical formation sizes.
 * Fixes COR-01 / DEV-7: when remaining === 6, excludes Enemy 2 (7) so remainingToSpawn never underflows.
 */
export function selectWaveSpec(remaining: number, rng: RandomSource): WaveSpec {
  if (remaining <= ENEMY0_AMOUNT) {
    return { archetype: 1, count: remaining };
  }
  const eligible = WAVE_SPECS.filter((spec) => spec.count <= remaining);
  const picked = eligible[rng.nextInt(0, eligible.length - 1)];
  if (!picked) {
    return { archetype: 1, count: remaining };
  }
  return picked;
}

function makeFlyingAnimation(archetype: EnemyArchetype): AnimationState {
  const clip = getEnemyClips(archetype).flying;
  return createAnimationState({
    frameCount: clip.frames.length,
    fps: clip.fps,
    loop: clip.loop,
  });
}

function makeEnemyExplodeAnimation(archetype: EnemyArchetype): AnimationState {
  const clip = getEnemyClips(archetype).explode;
  return createAnimationState({
    frameCount: clip.frames.length,
    fps: clip.fps,
    loop: clip.loop,
  });
}

function spawnEnemies0(state: EnemySystemState, amount: number): void {
  for (let i = 0; i < amount; i += 1) {
    const x = -1 + 1 / amount - 0.05 + i * (2 / amount);
    state.enemies.push({
      id: state.nextEnemyId,
      archetype: 0,
      x,
      y: ENEMY0_SPAWN_POSY,
      health: 1,
      canInteract: false,
      canCollide: false,
      isExploding: false,
      reloadTimer: 0,
      dirX: 1,
      dirY: 0,
      targetX: 0,
      targetY: 0,
      theta: 0,
      animKey: "flying",
      animation: makeFlyingAnimation(0),
    });
    state.nextEnemyId += 1;
  }
}

function spawnEnemies1(state: EnemySystemState, amount: number): void {
  for (let i = 0; i < amount; i += 1) {
    const x = -1 + 0.07 + i * (2 / amount);
    state.enemies.push({
      id: state.nextEnemyId,
      archetype: 1,
      x,
      y: ENEMY1_SPAWN_POSY,
      health: 1,
      canInteract: false,
      canCollide: false,
      isExploding: false,
      reloadTimer: 0,
      dirX: 1,
      dirY: 0,
      targetX: 0,
      targetY: 0,
      theta: 0,
      animKey: "flying",
      animation: makeFlyingAnimation(1),
    });
    state.nextEnemyId += 1;
  }
}

function spawnEnemies2(state: EnemySystemState, amount: number): void {
  state.enemy2CenterX = 0;
  state.enemy2CenterY = ENEMY2_SPAWN_POSY;
  state.enemy2CanInteract = false;
  const stepTheta = (2 * Math.PI) / amount;

  for (let i = 0; i < amount; i += 1) {
    const theta = stepTheta * i;
    const x = state.enemy2CenterX + ENEMY2_RADIUS * Math.cos(theta) * ENEMY2_ELLIPSE_SCALE_X;
    const y = state.enemy2CenterY - ENEMY2_RADIUS * Math.sin(theta) * ASPECT_SCALE_Y;
    state.enemies.push({
      id: state.nextEnemyId,
      archetype: 2,
      x,
      y,
      health: 1,
      canInteract: false,
      canCollide: false,
      isExploding: false,
      reloadTimer: 0,
      dirX: 1,
      dirY: 0,
      targetX: 0,
      targetY: 0,
      theta,
      animKey: "flying",
      animation: makeFlyingAnimation(2),
    });
    state.nextEnemyId += 1;
  }
}

function spawnWave(state: EnemySystemState, rng: RandomSource): void {
  const wave = selectWaveSpec(state.remainingToSpawn, rng);
  state.currentArchetype = wave.archetype;
  state.remainingToSpawn -= wave.count;
  if (wave.archetype === 0) {
    spawnEnemies0(state, wave.count);
  } else if (wave.archetype === 1) {
    spawnEnemies1(state, wave.count);
  } else {
    spawnEnemies2(state, wave.count);
  }
}

export function createEnemySystemState(
  enemyCount: number,
  rng: RandomSource,
): EnemySystemState {
  const validated = parseEnemyCount(enemyCount) ?? DEFAULT_ENEMY_COUNT;
  const state: EnemySystemState = {
    initialCount: validated,
    remainingToSpawn: validated,
    currentArchetype: 0,
    enemies: [],
    bullets: [],
    nextEnemyId: 0,
    nextBulletId: 0,
    enemy0Timer: 0,
    enemy0SavedIndex: 0,
    enemy0SavedIncrease: 1,
    enemy0GoForward: true,
    enemy2CenterX: 0,
    enemy2CenterY: 0,
    enemy2CanInteract: false,
  };
  spawnWave(state, rng);
  return state;
}

export function getTotalRemainingEnemies(state: EnemySystemState): number {
  return state.remainingToSpawn + state.enemies.length;
}

function spawnEnemyBullet(state: EnemySystemState, enemy: EnemyEntity, speed: number): void {
  const clip = getEnemyClips(enemy.archetype).bullet;
  state.bullets.push({
    id: state.nextBulletId,
    archetype: enemy.archetype,
    x: enemy.x,
    y: enemy.y,
    vy: -speed,
    canCollide: true,
    isExploding: false,
    animKey: "shooted",
    animation: createAnimationState({
      frameCount: clip.frames.length,
      fps: clip.fps,
      loop: clip.loop,
    }),
  });
  state.nextBulletId += 1;
}

function testEnemyHitByPlayerBullets(enemy: EnemyEntity, player: PlayerState): boolean {
  for (const bullet of player.bullets) {
    if (!bullet.canCollide || bullet.toDelete) continue;
    if (
      circlesCollideNdc(
        { x: enemy.x, y: enemy.y, radius: ENEMY_HITBOX_RADIUS },
        { x: bullet.x, y: bullet.y, radius: PLAYER_BULLET_HITBOX_RADIUS },
      )
    ) {
      enemy.health -= 1;
      enemy.canCollide = false;
      enemy.isExploding = true;
      enemy.animKey = "explode";
      enemy.animation = makeEnemyExplodeAnimation(enemy.archetype);
      bullet.canCollide = false;
      bullet.toDelete = true;
      return true;
    }
  }
  return false;
}

function updateEnemies0(
  state: EnemySystemState,
  player: PlayerState,
  dt: number,
  rng: RandomSource,
): void {
  if (state.enemies.length === 0) return;

  if (state.enemy0Timer > BULLET0_SAVE_ZONE_TIME) {
    state.enemy0Timer = 0;
    if (state.enemies.length === 1) {
      state.enemy0SavedIndex = (state.enemy0SavedIndex + 1) % 2;
    } else {
      state.enemy0SavedIndex += state.enemy0SavedIncrease;
      if (state.enemy0SavedIndex > state.enemies.length - 1) {
        state.enemy0SavedIncrease = -1;
        state.enemy0SavedIndex = state.enemies.length - 2;
      } else if (state.enemy0SavedIndex < 0) {
        state.enemy0SavedIncrease = 1;
        state.enemy0SavedIndex = 1;
      }
    }
    state.enemy0GoForward = !state.enemy0GoForward;
  }

  let activeIndex = 0;
  const kept: EnemyEntity[] = [];

  for (const enemy of state.enemies) {
    if (enemy.isExploding) {
      advanceAnimation(enemy.animation, dt);
      if (!enemy.animation.isFinished) {
        kept.push(enemy);
      }
      continue;
    }

    if (enemy.health > 0) {
      let triggeredExplosion = false;
      if (!enemy.canInteract) {
        if (enemy.y > ENEMY0_POSY) {
          enemy.y -= ENEMY0_SPAWN_SPEED * dt * ASPECT_SCALE_Y;
          if (enemy.y < ENEMY_ENABLED_POSY) {
            enemy.canCollide = true;
            if (enemy.reloadTimer > ENEMY0_RELOAD_TIME) {
              if (rng.nextFloat() <= ENEMY0_DESCENT_SHOOT_PROBABILITY) {
                spawnEnemyBullet(state, enemy, BULLET0_SPEED);
              }
              enemy.reloadTimer = 0;
            }
            enemy.reloadTimer += dt;
            triggeredExplosion = testEnemyHitByPlayerBullets(enemy, player);
          } else {
            enemy.canCollide = false;
          }
        } else {
          enemy.canInteract = true;
          enemy.canCollide = true;
        }
      } else {
        const sign = state.enemy0GoForward ? 1 : -1;
        enemy.x += sign * ENEMY0_SPAWN_SPEED * dt * 0.3;
        enemy.y += sign * ENEMY0_SPAWN_SPEED * dt * ASPECT_SCALE_Y * 0.3;
        enemy.canCollide = true;

        if (enemy.reloadTimer > ENEMY0_RELOAD_TIME) {
          if (activeIndex !== state.enemy0SavedIndex) {
            spawnEnemyBullet(state, enemy, BULLET0_SPEED);
          }
          enemy.reloadTimer = 0;
        }
        enemy.reloadTimer += dt;
        activeIndex += 1;

        triggeredExplosion = testEnemyHitByPlayerBullets(enemy, player);
      }

      if (!triggeredExplosion) {
        advanceAnimation(enemy.animation, dt);
      }
    }

    kept.push(enemy);
  }

  state.enemy0Timer += dt;
  state.enemies = kept;
}

function advanceEnemy1Direction(enemy: EnemyEntity): void {
  if (enemy.dirX === 1 && enemy.dirY === 0) {
    enemy.dirX = 0;
    enemy.dirY = -1;
  } else if (enemy.dirX === 0 && enemy.dirY === -1) {
    enemy.dirX = -1;
    enemy.dirY = 0;
  } else if (enemy.dirX === -1 && enemy.dirY === 0) {
    enemy.dirX = 0;
    enemy.dirY = 1;
  } else {
    enemy.dirX = 1;
    enemy.dirY = 0;
  }
}

function updateEnemies1(
  state: EnemySystemState,
  player: PlayerState,
  dt: number,
  rng: RandomSource,
): void {
  const kept: EnemyEntity[] = [];

  for (const enemy of state.enemies) {
    if (enemy.isExploding) {
      advanceAnimation(enemy.animation, dt);
      if (!enemy.animation.isFinished) {
        kept.push(enemy);
      }
      continue;
    }

    if (enemy.health > 0) {
      let triggeredExplosion = false;
      if (!enemy.canInteract) {
        if (enemy.y > ENEMY1_POSY) {
          enemy.y -= ENEMY1_SPAWN_SPEED * dt * ASPECT_SCALE_Y;
          if (enemy.y < ENEMY_ENABLED_POSY) {
            enemy.canCollide = true;
            if (enemy.reloadTimer > ENEMY1_RELOAD_TIME) {
              if (rng.nextFloat() <= ENEMY1_SHOOT_PROBABILITY) {
                spawnEnemyBullet(state, enemy, BULLET1_SPEED);
              }
              enemy.reloadTimer = 0;
            }
            enemy.reloadTimer += dt;
            triggeredExplosion = testEnemyHitByPlayerBullets(enemy, player);
          } else {
            enemy.canCollide = false;
          }
        } else {
          enemy.canInteract = true;
          enemy.canCollide = true;
          enemy.targetX = enemy.x + enemy.dirX * (2 / ENEMY1_AMOUNT);
          enemy.targetY = enemy.y + 0.6 * enemy.dirY * (2 / ENEMY1_AMOUNT);
        }
      } else {
        enemy.canCollide = true;
        const dx = enemy.x - enemy.targetX;
        const dy = enemy.y - enemy.targetY;
        const distSq = dx * dx + dy * dy;

        if (distSq > ENEMY1_WAYPOINT_EPS_SQ) {
          enemy.x += ENEMY1_SPAWN_SPEED * dt * enemy.dirX * 0.5;
          enemy.y += ENEMY1_SPAWN_SPEED * dt * ASPECT_SCALE_Y * enemy.dirY * 0.5;
        } else {
          advanceEnemy1Direction(enemy);
          enemy.targetX = enemy.x + enemy.dirX * (2 / ENEMY1_AMOUNT);
          enemy.targetY = enemy.y + 0.6 * enemy.dirY * (2 / ENEMY1_AMOUNT);
        }

        if (enemy.reloadTimer > ENEMY1_RELOAD_TIME) {
          if (rng.nextFloat() <= ENEMY1_SHOOT_PROBABILITY) {
            spawnEnemyBullet(state, enemy, BULLET1_SPEED);
          }
          enemy.reloadTimer = 0;
        }
        enemy.reloadTimer += dt;

        triggeredExplosion = testEnemyHitByPlayerBullets(enemy, player);
      }

      if (!triggeredExplosion) {
        advanceAnimation(enemy.animation, dt);
      }
    }

    kept.push(enemy);
  }

  state.enemies = kept;
}

function updateEnemies2(
  state: EnemySystemState,
  player: PlayerState,
  dt: number,
  rng: RandomSource,
): void {
  // DEV-1 guard: avoid dividing by zero once the final Enemy 2 finishes exploding.
  if (state.enemies.length === 0) return;

  const angularSpeed = (ENEMY2_ANGULAR_SPEED * ENEMY2_AMOUNT) / state.enemies.length;

  if (!state.enemy2CanInteract) {
    if (state.enemy2CenterY > ENEMY2_POSY) {
      state.enemy2CenterY -= ENEMY2_CENTER_SPEED * dt * ASPECT_SCALE_Y;
    } else {
      state.enemy2CanInteract = true;
    }
  }

  const kept: EnemyEntity[] = [];

  for (const enemy of state.enemies) {
    if (enemy.isExploding) {
      advanceAnimation(enemy.animation, dt);
      if (!enemy.animation.isFinished) {
        kept.push(enemy);
      }
      continue;
    }

    if (enemy.health > 0) {
      enemy.x = state.enemy2CenterX + ENEMY2_RADIUS * Math.cos(enemy.theta) * ENEMY2_ELLIPSE_SCALE_X;
      enemy.y = state.enemy2CenterY - ENEMY2_RADIUS * Math.sin(enemy.theta) * ASPECT_SCALE_Y;
      enemy.theta += angularSpeed * dt;

      let triggeredExplosion = false;
      if (state.enemy2CanInteract || enemy.y < ENEMY_ENABLED_POSY) {
        enemy.canCollide = true;
        if (enemy.reloadTimer > ENEMY2_RELOAD_TIME) {
          if (rng.nextFloat() <= ENEMY2_SHOOT_PROBABILITY) {
            spawnEnemyBullet(state, enemy, BULLET2_SPEED);
          }
          enemy.reloadTimer = 0;
        }
        enemy.reloadTimer += dt;
        triggeredExplosion = testEnemyHitByPlayerBullets(enemy, player);
      } else {
        enemy.canCollide = false;
      }

      if (!triggeredExplosion) {
        advanceAnimation(enemy.animation, dt);
      }
    }

    kept.push(enemy);
  }

  state.enemies = kept;
}

export function updateEnemies(
  state: EnemySystemState,
  player: PlayerState,
  deltaSeconds: number,
  rng: RandomSource,
): void {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return;
  }

  if (player.isExploding || player.isDead) {
    const kept: EnemyEntity[] = [];
    for (const enemy of state.enemies) {
      enemy.canCollide = false;
      if (enemy.isExploding) {
        advanceAnimation(enemy.animation, deltaSeconds);
        if (!enemy.animation.isFinished) {
          kept.push(enemy);
        }
        continue;
      }
      if (enemy.y > ENEMY_LEAVE_MIN_Y) {
        enemy.y -= ENEMY_LEAVE_SPEED * deltaSeconds * ASPECT_SCALE_Y;
      }
      advanceAnimation(enemy.animation, deltaSeconds);
      kept.push(enemy);
    }
    state.enemies = kept;
    return;
  }

  if (state.enemies.length === 0 && state.remainingToSpawn > 0) {
    state.enemy2CenterX = 0;
    state.enemy2CenterY = 0;
    state.enemy2CanInteract = false;
    spawnWave(state, rng);
  }

  if (state.currentArchetype === 0) {
    updateEnemies0(state, player, deltaSeconds, rng);
  } else if (state.currentArchetype === 1) {
    updateEnemies1(state, player, deltaSeconds, rng);
  } else {
    updateEnemies2(state, player, deltaSeconds, rng);
  }
}

export function updateEnemyBullets(state: EnemySystemState, deltaSeconds: number): void {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return;
  }

  const kept: EnemyBullet[] = [];
  for (const bullet of state.bullets) {
    if (bullet.isExploding) {
      advanceAnimation(bullet.animation, deltaSeconds);
      if (!bullet.animation.isFinished) {
        kept.push(bullet);
      }
      continue;
    }

    if (bullet.y < ENEMY_BULLET_DESPAWN_Y) {
      continue;
    }

    bullet.y += bullet.vy * deltaSeconds * ASPECT_SCALE_Y;
    advanceAnimation(bullet.animation, deltaSeconds);
    kept.push(bullet);
  }
  state.bullets = kept;
}

export function buildEnemyBulletSprites(
  state: EnemySystemState,
  images: SpriteImageMap,
  worldToClip: Transform2d,
): Sprite2d[] {
  const draws: Sprite2d[] = [];
  for (const bullet of state.bullets) {
    const clips = getEnemyClips(bullet.archetype);
    const clip = bullet.animKey === "explode" ? clips.bulletExplode : clips.bullet;
    const region = clip.frames[getAnimationFrameIndex(bullet.animation)];
    if (!region) continue;
    draws.push({
      image: images.enemies,
      transform: ndcTransformToClip(
        buildFlippedSquareNdcTransform(bullet.x, bullet.y, ENEMY_BULLET_SIZE),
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

export function buildEnemySprites(
  state: EnemySystemState,
  images: SpriteImageMap,
  worldToClip: Transform2d,
): Sprite2d[] {
  const draws: Sprite2d[] = [];
  for (const enemy of state.enemies) {
    const clips = getEnemyClips(enemy.archetype);
    const clip = enemy.animKey === "explode" ? clips.explode : clips.flying;
    const region = clip.frames[getAnimationFrameIndex(enemy.animation)];
    if (!region) continue;
    draws.push({
      image: images.enemies,
      transform: ndcTransformToClip(
        buildFlippedSquareNdcTransform(enemy.x, enemy.y, ENEMY_SIZE),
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
