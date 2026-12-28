import type { Sprite2d, Transform2d } from "@degu-gfx/core";
import { advanceAnimation, createAnimationState, getAnimationFrameIndex, type AnimationState } from "./animation.ts";
import { ATLAS_CLIPS, type SpriteImageMap } from "./atlas.ts";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./config.ts";
import { randomRange, type RandomSource } from "./random.ts";
import {
  composeTransform,
  ndcTransformToClip,
  rotationTransform,
  scaleTransform,
  translationTransform,
} from "./transform.ts";

export const NEBULA_LOADED = 3;
export const STARS_LOADED = 12;
export const PLANETS_LOADED = 5;

export const NEBULA_SPEED = 0.05;
export const NEBULA_MIN_SCALE = 1;
export const NEBULA_MAX_SCALE = 3;

export const STAR_POS_Y_STEP = 0.2;
export const STAR_DELTA_POS_Y = 0.03;
export const STARS_IN_ROW_MIN = 3;
export const STARS_IN_ROW_MAX = 6;
export const STAR_MIN_SIZE = 0.03;
export const STAR_MAX_SIZE = 0.12;
export const STAR_MIN_FPS = 2;
export const STAR_MAX_FPS = 8;
export const STARS_SPEED = 0.1;

export const PLANET_MIN_POS_Y = 0.8;
export const PLANET_MAX_POS_Y = 1.2;
export const PLANET_MIN_SIZE = 0.3;
export const PLANET_MAX_SIZE = 0.8;
export const PLANET_SPEED = 0.2;

export const ASPECT_SCALE_Y = LOGICAL_WIDTH / LOGICAL_HEIGHT;

const WHITE_TINT: readonly [number, number, number] = [1, 1, 1];
const QUARTER_TURN_RADIANS = Math.PI / 2;

export interface NebulaItem {
  x: number;
  y: number;
  scale: number;
  quarterTurns: 0 | 1 | 2 | 3;
  variantIndex: number;
}

export interface StarItem {
  offsetX: number;
  offsetY: number;
  scale: number;
  styleIndex: number;
  animation: AnimationState;
}

export interface StarRow {
  y: number;
  stars: StarItem[];
}

export interface PlanetItem {
  x: number;
  y: number;
  scale: number;
  variantIndex: number;
}

export interface BackgroundState {
  nebulae: NebulaItem[];
  starRows: StarRow[];
  planets: PlanetItem[];
}

function createNebula(previous: NebulaItem | undefined, rng: RandomSource): NebulaItem {
  const scale = randomRange(rng, NEBULA_MIN_SCALE, NEBULA_MAX_SCALE);
  const quarterTurns = rng.nextInt(0, 3) as 0 | 1 | 2 | 3;
  const x = rng.nextInt(-1, 1) * rng.nextFloat() * scale * 0.5;
  const y = previous ? previous.y + previous.scale * 0.5 + scale * 0.5 : -1 + scale * 0.5;
  const variantIndex = rng.nextInt(0, ATLAS_CLIPS.nebulae.frames.length - 1);
  return { x, y, scale, quarterTurns, variantIndex };
}

function createStarRow(previous: StarRow | undefined, rng: RandomSource): StarRow {
  const y = previous ? previous.y + STAR_POS_Y_STEP : -1;
  const count = rng.nextInt(STARS_IN_ROW_MIN, STARS_IN_ROW_MAX);
  const laneWidth = 2 / count;
  const stars: StarItem[] = [];

  for (let i = 0; i < count; i += 1) {
    const styleIndex = rng.nextInt(0, ATLAS_CLIPS.starStyles.length - 1);
    const fps = rng.nextInt(STAR_MIN_FPS, STAR_MAX_FPS);
    const scale = randomRange(rng, STAR_MIN_SIZE, STAR_MAX_SIZE);
    const offsetX = -1 + laneWidth * i + rng.nextFloat() * laneWidth;
    const offsetY = (-1 + rng.nextFloat() * 2) * STAR_DELTA_POS_Y;
    const styleClip = ATLAS_CLIPS.starStyles[styleIndex];
    const frameCount = styleClip ? styleClip.frames.length : 10;

    stars.push({
      offsetX,
      offsetY,
      scale,
      styleIndex,
      animation: createAnimationState({ frameCount, fps, loop: true }),
    });
  }

  return { y, stars };
}

function createPlanet(previous: PlanetItem | undefined, rng: RandomSource): PlanetItem {
  const baseY = previous ? previous.y : -1;
  const y = baseY + randomRange(rng, PLANET_MIN_POS_Y, PLANET_MAX_POS_Y);
  const x = -1 + rng.nextFloat() * 2;
  const scale = randomRange(rng, PLANET_MIN_SIZE, PLANET_MAX_SIZE);
  const variantIndex = rng.nextInt(0, ATLAS_CLIPS.planets.frames.length - 1);
  return { x, y, scale, variantIndex };
}

export function createBackgroundState(rng: RandomSource): BackgroundState {
  const nebulae: NebulaItem[] = [];
  for (let i = 0; i < NEBULA_LOADED; i += 1) {
    nebulae.push(createNebula(nebulae[nebulae.length - 1], rng));
  }

  const starRows: StarRow[] = [];
  for (let i = 0; i < STARS_LOADED; i += 1) {
    starRows.push(createStarRow(starRows[starRows.length - 1], rng));
  }

  const planets: PlanetItem[] = [];
  for (let i = 0; i < PLANETS_LOADED; i += 1) {
    planets.push(createPlanet(planets[planets.length - 1], rng));
  }

  return { nebulae, starRows, planets };
}

export function updateBackground(
  state: BackgroundState,
  deltaSeconds: number,
  rng: RandomSource,
): void {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return;
  }

  const nebulaDeltaY = NEBULA_SPEED * deltaSeconds * ASPECT_SCALE_Y;
  for (const nebula of state.nebulae) {
    nebula.y -= nebulaDeltaY;
  }
  while (state.nebulae[0] && state.nebulae[0].y < -1 - state.nebulae[0].scale) {
    state.nebulae.shift();
    state.nebulae.push(createNebula(state.nebulae[state.nebulae.length - 1], rng));
  }

  const starDeltaY = STARS_SPEED * deltaSeconds * ASPECT_SCALE_Y;
  for (const row of state.starRows) {
    row.y -= starDeltaY;
    for (const star of row.stars) {
      advanceAnimation(star.animation, deltaSeconds);
    }
  }
  while (state.starRows[0] && state.starRows[0].y < -1.1) {
    state.starRows.shift();
    state.starRows.push(createStarRow(state.starRows[state.starRows.length - 1], rng));
  }

  const planetDeltaY = PLANET_SPEED * deltaSeconds * ASPECT_SCALE_Y;
  for (const planet of state.planets) {
    planet.y -= planetDeltaY;
  }
  while (state.planets[0] && state.planets[0].y < -1.2) {
    state.planets.shift();
    state.planets.push(createPlanet(state.planets[state.planets.length - 1], rng));
  }
}

export function buildNebulaNdcTransform(nebula: NebulaItem): Transform2d {
  // Match original game_object.py: uniformScale before rotationZ in NDC, then translate.
  const scaled = scaleTransform(nebula.scale, nebula.scale);
  const rotated = rotationTransform(nebula.quarterTurns * QUARTER_TURN_RADIANS);
  const translated = translationTransform(nebula.x, nebula.y);
  return composeTransform(composeTransform(scaled, rotated), translated);
}

export function buildSquareNdcTransform(x: number, y: number, scale: number): Transform2d {
  return composeTransform(
    scaleTransform(scale, scale * ASPECT_SCALE_Y),
    translationTransform(x, y),
  );
}

export function buildBackgroundSprites(
  state: BackgroundState,
  images: SpriteImageMap,
  worldToClip: Transform2d,
): Sprite2d[] {
  const draws: Sprite2d[] = [];

  for (const nebula of state.nebulae) {
    const region = ATLAS_CLIPS.nebulae.frames[nebula.variantIndex];
    if (!region) continue;
    draws.push({
      image: images.nebulae,
      transform: ndcTransformToClip(buildNebulaNdcTransform(nebula), worldToClip),
      tint: WHITE_TINT,
      flipX: false,
      alpha: "blend",
      filter: "nearest",
      region,
    });
  }

  for (const row of state.starRows) {
    for (const star of row.stars) {
      const styleClip = ATLAS_CLIPS.starStyles[star.styleIndex];
      const region = styleClip?.frames[getAnimationFrameIndex(star.animation)];
      if (!region) continue;
      draws.push({
        image: images.stars,
        transform: ndcTransformToClip(
          buildSquareNdcTransform(star.offsetX, row.y + star.offsetY, star.scale),
          worldToClip,
        ),
        tint: WHITE_TINT,
        flipX: false,
        alpha: "blend",
        filter: "nearest",
        region,
      });
    }
  }

  for (const planet of state.planets) {
    const region = ATLAS_CLIPS.planets.frames[planet.variantIndex];
    if (!region) continue;
    draws.push({
      image: images.planets,
      transform: ndcTransformToClip(
        buildSquareNdcTransform(planet.x, planet.y, planet.scale),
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
