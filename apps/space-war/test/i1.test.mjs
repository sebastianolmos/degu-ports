import assert from "node:assert/strict";
import test from "node:test";
import { DeguError } from "@degu-gfx/core";
import {
  advanceAnimation,
  createAnimationState,
  getAnimationFrameIndex,
} from "../src/animation.ts";
import {
  ATLAS_CLIPS,
  SHEET_SPECS,
  getSheetSpec,
  listAllAtlasClips,
  loadSpriteSheetBytes,
  registerSpriteAtlas,
  releaseSpriteAtlas,
} from "../src/atlas.ts";
import {
  NEBULA_LOADED,
  PLANETS_LOADED,
  STARS_LOADED,
  buildBackgroundSprites,
  buildNebulaNdcTransform,
  buildSquareNdcTransform,
  createBackgroundState,
  updateBackground,
} from "../src/background.ts";
import { CLEAR_COLOR, LOGICAL_HEIGHT, LOGICAL_WIDTH, SPRITE_SHEETS } from "../src/config.ts";
import { applyTransform, composeTransform, NDC_TO_WORLD_TRANSFORM } from "../src/transform.ts";
import { createSpaceWarController } from "../src/view-controller.ts";

function createSeededRandom(seed = 0x12345678) {
  let state = seed >>> 0;
  const nextFloat = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    nextFloat,
    nextInt(min, max) {
      return min + Math.floor(nextFloat() * (max - min + 1));
    },
  };
}

function createFakeSheetBytes() {
  return Object.fromEntries(
    SHEET_SPECS.map((spec, idx) => [spec.key, new Uint8Array([idx + 1])]),
  );
}

function createFakeCamera() {
  let frameCount = 0;
  let disposedCount = 0;
  return {
    stats: () => ({ frameCount, disposedCount }),
    camera: {
      frame([drawableWidth, drawableHeight]) {
        if (drawableWidth <= 0 || drawableHeight <= 0) return undefined;
        const scale = Math.min(drawableWidth / LOGICAL_WIDTH, drawableHeight / LOGICAL_HEIGHT);
        const clipWidth = Math.round(LOGICAL_WIDTH * scale);
        const clipHeight = Math.round(LOGICAL_HEIGHT * scale);
        if (clipWidth <= 0 || clipHeight <= 0) return undefined;
        const originX = Math.round((drawableWidth - clipWidth) / 2);
        const originY = Math.round((drawableHeight - clipHeight) / 2);
        const sx = (2 * scale) / drawableWidth;
        const sy = (2 * scale) / drawableHeight;
        frameCount += 1;
        return {
          worldToClip: [
            [sx, 0],
            [0, sy],
            [0, 0],
          ],
          clipRect: {
            origin: [originX, originY],
            size: [clipWidth, clipHeight],
          },
          worldToPixel: ([x, y]) => [drawableWidth / 2 + x * scale, drawableHeight / 2 - y * scale],
          pixelToWorld: ([px, py]) => [(px - drawableWidth / 2) / scale, (drawableHeight / 2 - py) / scale],
          zoomAt: (_pixel, zoom) => ({ center: [0, 0], zoom }),
          dispose() {
            disposedCount += 1;
          },
        };
      },
    },
  };
}

function createFakeTimeStepper() {
  let mode = "delta";
  let paused = false;
  let remainder = 0;
  const FIXED_SECONDS = 1 / 60;
  const MAX_ELAPSED = 0.1;
  return {
    setMode(nextMode) {
      if (mode !== nextMode) {
        mode = nextMode;
        remainder = 0;
      }
    },
    setPaused(nextPaused) {
      if (paused !== nextPaused) {
        paused = nextPaused;
        remainder = 0;
      }
    },
    reset() {
      remainder = 0;
    },
    advance(elapsed) {
      if (paused || !Number.isFinite(elapsed) || elapsed <= 0) {
        return { count: 0, seconds: 0 };
      }
      const clamped = Math.min(elapsed, MAX_ELAPSED);
      if (mode === "delta") return { count: 1, seconds: clamped };
      const total = remainder + clamped;
      const count = Math.floor((total + 1e-12) / FIXED_SECONDS);
      remainder = Math.max(0, total - count * FIXED_SECONDS);
      return { count, seconds: FIXED_SECONDS };
    },
    dispose() {},
  };
}

function createFakeInput() {
  let focused = false;
  const heldKeys = new Set();
  const changes = [];
  return {
    push(event) {
      if (event.type === "focus") {
        if (focused === event.focused) return false;
        focused = event.focused;
        heldKeys.clear();
        changes.push(event);
        return true;
      }
      if (event.type === "cancel") {
        heldKeys.clear();
        changes.push(event);
        return true;
      }
      if (event.type === "key") {
        if (!focused || event.repeat) return false;
        if (event.down) {
          if (heldKeys.has(event.code)) return false;
          heldKeys.add(event.code);
          changes.push(event);
          return true;
        }
        if (!heldKeys.delete(event.code)) return false;
        changes.push(event);
        return true;
      }
      return false;
    },
    resetPointer: () => false,
    read() {
      return {
        focused,
        heldKeys: [...heldKeys],
        position: undefined,
        primaryDown: false,
        changes: changes.splice(0, changes.length),
      };
    },
    canvasPosition: () => undefined,
    pushTouch: () => false,
    readTouches: () => ({ contacts: [], changes: [] }),
    resetTouches: () => false,
    dispose() {},
  };
}

function createFakeView() {
  let width = 0;
  let height = 0;
  let nextImageId = 1;
  const registered = [];
  const released = [];
  const clips = [];
  const spriteCalls = [];
  let drawCount = 0;
  let disposeCount = 0;

  return {
    registered,
    released,
    clips,
    spriteCalls,
    getDrawCount: () => drawCount,
    getDisposeCount: () => disposeCount,
    view: {
      resize(w, h) {
        width = w;
        height = h;
      },
      drawableSize: () => [width, height],
      setSceneClip(rect) {
        clips.push(rect);
      },
      registerSpriteImage(bytes) {
        const id = /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ id: nextImageId++, byte0: bytes[0] });
        registered.push(id);
        return id;
      },
      releaseSpriteImage(id) {
        released.push(id);
      },
      setSpriteGroups(groups) {
        spriteCalls.push(groups.flatMap((group) => group.draws));
      },
      setColliderOverlays2d() {},
      setVirtualGamepad() {},
      setVirtualGamepadVisible() {},
      updateVirtualGamepad: () => ({ direction: [0, 0], buttonDown: false }),
      draw() {
        drawCount += 1;
      },
      dispose() {
        disposeCount += 1;
      },
    },
  };
}

function createManualScheduler() {
  let nextId = 1;
  const pending = new Map();
  return {
    size: () => pending.size,
    schedule(cb) {
      const id = nextId++;
      pending.set(id, cb);
      return id;
    },
    cancel(id) {
      pending.delete(id);
    },
    step(timestampMs) {
      const entries = [...pending.entries()];
      pending.clear();
      for (const [, cb] of entries) {
        cb(timestampMs);
      }
    },
  };
}

test("SW-I1-01: pure black clear, Camera2d 600x900 uniform clip, resize, suspend, and frame disposal", async () => {
  assert.deepEqual(CLEAR_COLOR, [0, 0, 0, 1]);

  const fakeView = createFakeView();
  const fakeCam = createFakeCamera();
  const scheduler = createManualScheduler();
  let cameraCalls = 0;

  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async (_canvas, clearColor) => {
      assert.deepEqual(clearColor, [0, 0, 0, 1]);
      return fakeView.view;
    },
    createCamera: async () => {
      cameraCalls += 1;
      return fakeCam.camera;
    },
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeInput(),
    loadSheetBytes: async () => createFakeSheetBytes(),
    random: createSeededRandom(1),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  controller.resize(600, 900);
  await controller.init();
  assert.equal(cameraCalls, 1);
  assert.equal(controller.getState().status, "ready");
  assert.equal(scheduler.size(), 1);

  const cases = [
    { css: [1280, 720], expectedSize: [480, 720], expectedOrigin: [400, 0] },
    { css: [600, 900], expectedSize: [600, 900], expectedOrigin: [0, 0] },
    { css: [360, 640], expectedSize: [360, 540], expectedOrigin: [0, 50] },
    { css: [413, 619], expectedSize: [413, 619], expectedOrigin: [0, 0] },
    { css: [300, 450], dpr: 2, expectedSize: [600, 900], expectedOrigin: [0, 0] },
  ];

  for (const testCase of cases) {
    const dpr = testCase.dpr ?? 1;
    controller.resize(testCase.css[0] * dpr, testCase.css[1] * dpr);
    const clip = fakeView.clips.at(-1);
    assert.ok(clip);
    assert.ok(Math.abs(clip.size[0] - testCase.expectedSize[0]) <= 1);
    assert.ok(Math.abs(clip.size[1] - testCase.expectedSize[1]) <= 1);
    assert.ok(Math.abs(clip.origin[0] - testCase.expectedOrigin[0]) <= 1);
    assert.ok(Math.abs(clip.origin[1] - testCase.expectedOrigin[1]) <= 1);
  }

  const drawsBeforeSuspend = fakeView.getDrawCount();
  controller.resize(0, 600);
  assert.equal(controller.getState().status, "suspended");
  assert.equal(scheduler.size(), 0);
  assert.equal(fakeView.getDrawCount(), drawsBeforeSuspend);

  controller.resize(600, 0);
  assert.equal(controller.getState().status, "suspended");
  assert.equal(scheduler.size(), 0);

  controller.resize(600, 900);
  assert.equal(controller.getState().status, "ready");
  assert.equal(scheduler.size(), 1);
  assert.equal(fakeView.getDrawCount(), drawsBeforeSuspend + 1);

  scheduler.step(1000);
  scheduler.step(1016.6667);
  assert.equal(fakeView.getDrawCount(), drawsBeforeSuspend + 3);

  controller.dispose();
  assert.equal(scheduler.size(), 0);
  assert.equal(fakeCam.stats().frameCount, fakeCam.stats().disposedCount);
});

test("SW-I1-02: 7 single-upload sheets and exact 295 PixelRect atlas regions", async () => {
  assert.equal(SHEET_SPECS.length, 7);
  assert.deepEqual(
    SHEET_SPECS.map((s) => s.filename).sort(),
    [...SPRITE_SHEETS].sort(),
  );

  const expectedDims = {
    nebulae: [1840, 460],
    stars: [110, 176],
    planets: [256, 192],
    player: [896, 384],
    enemies: [576, 768],
    gameover: [512, 760],
    win: [1408, 384],
  };
  for (const spec of SHEET_SPECS) {
    assert.deepEqual([spec.width, spec.height], expectedDims[spec.key]);
  }

  const allClips = listAllAtlasClips();
  let totalFrames = 0;
  for (const clip of allClips) {
    const sheet = getSheetSpec(clip.sheet);
    for (const rect of clip.frames) {
      totalFrames += 1;
      const [x, y] = rect.origin;
      const [w, h] = rect.size;
      assert.ok(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && Number.isInteger(h));
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0);
      assert.ok(x + w <= sheet.width, `${clip.sheet} rect x+w out of bounds: ${x + w} > ${sheet.width}`);
      assert.ok(y + h <= sheet.height, `${clip.sheet} rect y+h out of bounds: ${y + h} > ${sheet.height}`);
    }
  }
  assert.equal(totalFrames, 295);

  // Spot-check key atlas coordinates against reference.md §4.3.
  assert.deepEqual(ATLAS_CLIPS.nebulae.frames[2], { origin: [920, 0], size: [460, 460] });
  assert.deepEqual(ATLAS_CLIPS.starStyles[15]?.frames[9], { origin: [99, 165], size: [11, 11] });
  assert.deepEqual(ATLAS_CLIPS.planets.frames[11], { origin: [192, 128], size: [64, 64] });
  assert.deepEqual(ATLAS_CLIPS.playerExplode.frames[9], { origin: [768, 128], size: [128, 128] });
  assert.deepEqual(ATLAS_CLIPS.enemy2.bulletExplode.frames[5], { origin: [320, 704], size: [64, 64] });
  assert.deepEqual(ATLAS_CLIPS.gameOverLetters.frames[9], { origin: [256, 684], size: [256, 76] });
  assert.deepEqual(ATLAS_CLIPS.winAppear.frames[21], { origin: [1280, 192], size: [128, 192] });

  const fakeView = createFakeView();
  const fakeCam = createFakeCamera();
  const scheduler = createManualScheduler();
  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => fakeView.view,
    createCamera: async () => fakeCam.camera,
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeInput(),
    loadSheetBytes: async () => createFakeSheetBytes(),
    random: createSeededRandom(2),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  controller.resize(600, 900);
  await controller.init();
  assert.equal(fakeView.registered.length, 7);

  const draws = fakeView.spriteCalls.at(-1) ?? [];
  assert.ok(draws.length > 0);
  for (const draw of draws) {
    assert.equal(draw.filter, "nearest");
    assert.equal(draw.alpha, "blend");
    assert.deepEqual(draw.tint, [1, 1, 1]);
    assert.equal(draw.flipX, false);
    assert.ok(draw.region);
  }

  controller.dispose();
  assert.deepEqual(fakeView.spriteCalls.at(-1), []);
  assert.equal(fakeView.released.length, 7);
  assert.equal(fakeView.getDisposeCount(), 1);
});

test("SW-I1-03: 3-layer parallax 1:2:4 speed ratio, nebula rotations, recycling, draw order, and DEV-8 animation", () => {
  const rng = createSeededRandom(42);
  const bg = createBackgroundState(rng);

  assert.equal(bg.nebulae.length, NEBULA_LOADED);
  assert.equal(bg.starRows.length, STARS_LOADED);
  assert.equal(bg.planets.length, PLANETS_LOADED);

  // Verify initial nebula adjacency.
  for (let i = 1; i < bg.nebulae.length; i += 1) {
    const prev = bg.nebulae[i - 1];
    const curr = bg.nebulae[i];
    assert.ok(prev && curr);
    const expectedGap = (prev.scale + curr.scale) * 0.5;
    assert.ok(Math.abs(curr.y - prev.y - expectedGap) <= 1e-12);
  }

  // Verify nebula world bounding extent across all 4 quarter-turn rotations (uniformScale before rotate).
  for (const quarterTurns of [0, 1, 2, 3]) {
    const scale = 2.25;
    const ndcTransform = buildNebulaNdcTransform({
      x: 0.1,
      y: -0.2,
      scale,
      quarterTurns,
      variantIndex: 0,
    });
    const toWorld = composeTransform(ndcTransform, NDC_TO_WORLD_TRANSFORM);
    const corners = [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ].map(([cx, cy]) => applyTransform(toWorld, cx, cy));
    const xs = corners.map((c) => c[0]);
    const ys = corners.map((c) => c[1]);
    const width = Math.max(...xs) - Math.min(...xs);
    const height = Math.max(...ys) - Math.min(...ys);
    assert.ok(Math.abs(width - 300 * scale) <= 1e-9);
    assert.ok(Math.abs(height - 450 * scale) <= 1e-9);
  }

  // Verify star/planet square world extent.
  const squareToWorld = composeTransform(buildSquareNdcTransform(0.2, -0.3, 0.4), NDC_TO_WORLD_TRANSFORM);
  const sqCorners = [
    [-0.5, -0.5],
    [0.5, 0.5],
  ].map(([cx, cy]) => applyTransform(squareToWorld, cx, cy));
  assert.ok(Math.abs(Math.abs(sqCorners[1][0] - sqCorners[0][0]) - 120) <= 1e-9);
  assert.ok(Math.abs(Math.abs(sqCorners[1][1] - sqCorners[0][1]) - 120) <= 1e-9);

  // Measure exact 1-second displacement on a controlled state (no recycle during 1 s).
  const fixedState = {
    nebulae: [{ x: 0, y: 0, scale: 1, quarterTurns: 0, variantIndex: 0 }],
    starRows: [{ y: 0, stars: [] }],
    planets: [{ x: 0, y: 0, scale: 0.5, variantIndex: 0 }],
  };
  for (let i = 0; i < 60; i += 1) {
    updateBackground(fixedState, 1 / 60, rng);
  }
  const nebWorldDelta = -fixedState.nebulae[0].y * 450;
  const starWorldDelta = -fixedState.starRows[0].y * 450;
  const planetWorldDelta = -fixedState.planets[0].y * 450;
  assert.ok(Math.abs(nebWorldDelta - 15) <= 1e-5);
  assert.ok(Math.abs(starWorldDelta - 30) <= 1e-5);
  assert.ok(Math.abs(planetWorldDelta - 60) <= 1e-5);

  // Long run (30 s = 1800 fixed 60 Hz ticks) verifying gapless pools and valid bounds.
  const fakeImages = {
    nebulae: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "nebulae" }),
    stars: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "stars" }),
    planets: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "planets" }),
    player: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "player" }),
    enemies: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "enemies" }),
    gameover: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "gameover" }),
    win: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "win" }),
  };

  for (let tick = 0; tick < 1800; tick += 1) {
    updateBackground(bg, 1 / 60, rng);
    assert.equal(bg.nebulae.length, NEBULA_LOADED);
    assert.equal(bg.starRows.length, STARS_LOADED);
    assert.equal(bg.planets.length, PLANETS_LOADED);
    for (const row of bg.starRows) {
      assert.ok(row.stars.length >= 3 && row.stars.length <= 6);
    }
    assert.ok(bg.nebulae[0].y >= -1 - bg.nebulae[0].scale);
    assert.ok(bg.starRows[0].y >= -1.1);
    assert.ok(bg.planets[0].y >= -1.2);
  }

  // Verify strict back-to-front draw order: Nebulae -> Stars -> Planets.
  const draws = buildBackgroundSprites(bg, fakeImages, [
    [1, 0],
    [0, 1],
    [0, 0],
  ]);
  const layerOrder = draws.map((d) => /** @type {{ k: string }} */ (d.image).k);
  const firstStar = layerOrder.indexOf("stars");
  const lastStar = layerOrder.lastIndexOf("stars");
  const firstPlanet = layerOrder.indexOf("planets");
  assert.ok(firstStar > 0 && lastStar >= firstStar && firstPlanet > lastStar);
  assert.ok(layerOrder.slice(0, firstStar).every((k) => k === "nebulae"));
  assert.ok(layerOrder.slice(firstStar, firstPlanet).every((k) => k === "stars"));
  assert.ok(layerOrder.slice(firstPlanet).every((k) => k === "planets"));

  // DEV-8: remainder-preserving animation cadence at exact 60 Hz (12 fps = exactly 5 ticks per frame).
  const loopAnim = createAnimationState({ frameCount: 4, fps: 12, loop: true });
  for (let t = 0; t < 4; t += 1) advanceAnimation(loopAnim, 1 / 60);
  assert.equal(getAnimationFrameIndex(loopAnim), 0);
  advanceAnimation(loopAnim, 1 / 60);
  assert.equal(getAnimationFrameIndex(loopAnim), 1);

  const onceAnim = createAnimationState({ frameCount: 3, fps: 12, loop: false });
  let completedAtTick = -1;
  for (let t = 1; t <= 20; t += 1) {
    if (advanceAnimation(onceAnim, 1 / 60)) {
      completedAtTick = t;
    }
  }
  assert.equal(completedAtTick, 15);
  assert.equal(onceAnim.isFinished, true);
  assert.equal(getAnimationFrameIndex(onceAnim), 2);
});

test("SW-I1-04: loadSpriteSheetBytes handles HTTP failure and abort cleanly", async () => {
  const controller404 = new AbortController();
  await assert.rejects(
    () =>
      loadSpriteSheetBytes(
        controller404.signal,
        async () => new Response("Not Found", { status: 404 }),
        "./",
      ),
    (err) => err instanceof DeguError && err.code === "TEXTURE_LOAD_FAILED",
  );

  const controllerAbort = new AbortController();
  let seenAborts = 0;
  const loadPromise = loadSpriteSheetBytes(
    controllerAbort.signal,
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          seenAborts += 1;
          reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
        });
      }),
    "./",
  );
  controllerAbort.abort();
  await assert.rejects(loadPromise, (err) => err instanceof Error && err.name === "AbortError");
  assert.equal(seenAborts, 7);
});

test("SW-I1-04: registerSpriteAtlas rolls back partial registrations on INVALID_TEXTURE", () => {
  const fakeView = createFakeView();
  let count = 0;
  const failingTarget = {
    registerSpriteImage(bytes) {
      count += 1;
      if (count === 4) {
        throw new DeguError("INVALID_TEXTURE", "corrupt PNG");
      }
      return fakeView.view.registerSpriteImage(bytes);
    },
    releaseSpriteImage: (id) => fakeView.view.releaseSpriteImage(id),
  };

  assert.throws(
    () => registerSpriteAtlas(failingTarget, createFakeSheetBytes()),
    (err) => err instanceof DeguError && err.code === "INVALID_TEXTURE",
  );
  assert.equal(fakeView.registered.length, 3);
  assert.equal(fakeView.released.length, 3);

  const okAtlas = registerSpriteAtlas(fakeView.view, createFakeSheetBytes());
  assert.equal(fakeView.registered.length, 10);
  releaseSpriteAtlas(fakeView.view, okAtlas);
  assert.equal(fakeView.released.length, 10);
});
