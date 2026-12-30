import type { ColliderOverlay2d, ColliderOverlayColor } from "@degu-gfx/core";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./config.ts";
import { ndcRadiusToWorld, ndcToWorldPoint } from "./transform.ts";

export const PLAYER_HITBOX_RADIUS = 0.08;
export const PLAYER_BULLET_HITBOX_RADIUS = 0.03;
export const ENEMY_HITBOX_RADIUS = 0.08;
export const ENEMY_BULLET_HITBOX_RADIUS = 0.02;

export const COLLIDER_OVERLAY_COLOR: ColliderOverlayColor = [0, 1, 0, 0.4];
export const MAX_COLLIDER_OVERLAYS = 256;

const NDC_ASPECT_Y = LOGICAL_HEIGHT / LOGICAL_WIDTH;

export interface CircleColliderNdc {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface PlayerColliderSource {
  readonly x: number;
  readonly y: number;
  readonly health: number;
  readonly isExploding: boolean;
  readonly canCollide: boolean;
  readonly bullets: readonly {
    readonly x: number;
    readonly y: number;
    readonly canCollide: boolean;
    readonly toDelete: boolean;
  }[];
}

export interface EnemyColliderSource {
  readonly enemies: readonly {
    readonly x: number;
    readonly y: number;
    readonly health: number;
    readonly isExploding: boolean;
    readonly canCollide: boolean;
  }[];
  readonly bullets: readonly {
    readonly x: number;
    readonly y: number;
    readonly isExploding: boolean;
    readonly canCollide: boolean;
  }[];
}

/**
 * Aspect-corrected circle-circle collision test matching original collisions.py:35:
 * `(x1 - x2)^2 + ((900/600) * (y1 - y2))^2 <= (r1 + r2)^2`.
 */
export function circlesCollideNdc(a: CircleColliderNdc, b: CircleColliderNdc): boolean {
  const dx = a.x - b.x;
  const dy = (a.y - b.y) * NDC_ASPECT_Y;
  const radiusSum = a.radius + b.radius;
  return dx * dx + dy * dy <= radiusSum * radiusSum;
}

function pushCircleOverlay(
  out: ColliderOverlay2d[],
  x: number,
  y: number,
  ndcRadius: number,
): boolean {
  if (out.length >= MAX_COLLIDER_OVERLAYS) {
    return false;
  }
  out.push({
    shape: "circle",
    center: ndcToWorldPoint(x, y),
    radius: ndcRadiusToWorld(ndcRadius),
    color: COLLIDER_OVERLAY_COLOR,
  });
  return true;
}

/**
 * Builds green translucent circle overlays strictly for active collidable entities (DEV-6).
 * Omits background layers, hearts, off-screen descending enemies, exploding actors/bullets, and 0-health player.
 */
export function buildColliderOverlays2d(
  player: PlayerColliderSource,
  enemies: EnemyColliderSource,
): ColliderOverlay2d[] {
  const overlays: ColliderOverlay2d[] = [];

  for (const bullet of enemies.bullets) {
    if (!bullet.canCollide || bullet.isExploding) continue;
    if (!pushCircleOverlay(overlays, bullet.x, bullet.y, ENEMY_BULLET_HITBOX_RADIUS)) {
      return overlays;
    }
  }

  for (const enemy of enemies.enemies) {
    if (!enemy.canCollide || enemy.isExploding || enemy.health <= 0) continue;
    if (!pushCircleOverlay(overlays, enemy.x, enemy.y, ENEMY_HITBOX_RADIUS)) {
      return overlays;
    }
  }

  if (player.canCollide && !player.isExploding && player.health > 0) {
    if (!pushCircleOverlay(overlays, player.x, player.y, PLAYER_HITBOX_RADIUS)) {
      return overlays;
    }
  }

  for (const bullet of player.bullets) {
    if (!bullet.canCollide || bullet.toDelete) continue;
    if (!pushCircleOverlay(overlays, bullet.x, bullet.y, PLAYER_BULLET_HITBOX_RADIUS)) {
      return overlays;
    }
  }

  return overlays;
}
