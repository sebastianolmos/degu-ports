import type { Transform2d } from "@degu-gfx/core";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./config.ts";

export const ASPECT_SCALE_Y = LOGICAL_WIDTH / LOGICAL_HEIGHT;

export const IDENTITY_TRANSFORM: Transform2d = [
  [1, 0],
  [0, 1],
  [0, 0],
];

// Maps original OpenGL NDC [-1, 1] x [-1, 1] to logical world [-300, 300] x [-450, 450].
export const NDC_TO_WORLD_TRANSFORM: Transform2d = [
  [300, 0],
  [0, 450],
  [0, 0],
];

/** Applies `first`, then `second` (`second * first` for column vectors). */
export function composeTransform(first: Transform2d, second: Transform2d): Transform2d {
  const [[a1, b1], [c1, d1], [tx1, ty1]] = first;
  const [[a2, b2], [c2, d2], [tx2, ty2]] = second;
  return [
    [a2 * a1 + c2 * b1, b2 * a1 + d2 * b1],
    [a2 * c1 + c2 * d1, b2 * c1 + d2 * d1],
    [a2 * tx1 + c2 * ty1 + tx2, b2 * tx1 + d2 * ty1 + ty2],
  ];
}

export function translationTransform(x: number, y: number): Transform2d {
  return [
    [1, 0],
    [0, 1],
    [x, y],
  ];
}

export function scaleTransform(sx: number, sy: number): Transform2d {
  return [
    [sx, 0],
    [0, sy],
    [0, 0],
  ];
}

export function rotationTransform(radians: number): Transform2d {
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  return [
    [c, s],
    [-s, c],
    [0, 0],
  ];
}

/** Builds an aspect-corrected square transform in original NDC coordinates. */
export function buildSquareNdcTransform(x: number, y: number, scale: number): Transform2d {
  return composeTransform(
    scaleTransform(scale, scale * ASPECT_SCALE_Y),
    translationTransform(x, y),
  );
}

/** Builds an aspect-corrected square transform rotated 180 degrees in original NDC coordinates. */
export function buildFlippedSquareNdcTransform(x: number, y: number, scale: number): Transform2d {
  return composeTransform(
    scaleTransform(-scale, -scale * ASPECT_SCALE_Y),
    translationTransform(x, y),
  );
}

/** Converts an original NDC position to logical 600x900 world coordinates. */
export function ndcToWorldPoint(x: number, y: number): readonly [number, number] {
  return [x * (LOGICAL_WIDTH / 2), y * (LOGICAL_HEIGHT / 2)];
}

/** Converts an original aspect-corrected NDC hitbox radius to logical world units. */
export function ndcRadiusToWorld(radius: number): number {
  return radius * (LOGICAL_WIDTH / 2);
}

/** Transforms a local NDC matrix through logical world space into clip space. */
export function ndcTransformToClip(ndcLocal: Transform2d, worldToClip: Transform2d): Transform2d {
  return composeTransform(composeTransform(ndcLocal, NDC_TO_WORLD_TRANSFORM), worldToClip);
}

/** Applies a 2D affine transform to a point (primarily useful for tests). */
export function applyTransform(
  transform: Transform2d,
  x: number,
  y: number,
): readonly [number, number] {
  const [[a, b], [c, d], [tx, ty]] = transform;
  return [a * x + c * y + tx, b * x + d * y + ty];
}
