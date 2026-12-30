import assert from "node:assert/strict";
import test from "node:test";
import { ATLAS_CLIPS, SHEET_SPECS } from "../src/atlas.ts";
import { buildBackgroundSprites, createBackgroundState } from "../src/background.ts";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "../src/config.ts";
import { getMessages } from "../src/i18n.ts";
import { bindCanvasInputHost } from "../src/input-host.ts";
import {
  BULLET_DESPAWN_Y,
  BULLET_OFFSET_Y,
  BULLET_SIZE,
  BULLET_SPEED,
  HEART1_POS_X,
  HEART_COUNT_INITIAL,
  HEART_SIZE,
  HEARTS_POS_Y,
  HEARTS_SPACING_X,
  NEUTRAL_PLAYER_INPUT,
  PLAYER_ACC,
  PLAYER_FRICC,
  PLAYER_MAX_SPEED,
  PLAYER_MAX_X,
  PLAYER_MAX_Y,
  PLAYER_MIN_X,
  PLAYER_MIN_Y,
  PLAYER_SIZE,
  PLAYER_START_X,
  PLAYER_START_Y,
  buildHeartSprites,
  buildPlayerBulletSprites,
  buildPlayerSprites,
  createPlayerState,
  derivePlayerInput,
  updatePlayer,
  updatePlayerBullets,
} from "../src/player.ts";
import { ASPECT_SCALE_Y, applyTransform } from "../src/transform.ts";
import { createSpaceWarController } from "../src/view-controller.ts";

function createSeededRandom(seed = 0x2468ace1) {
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

/** Faithful JS mirror of DEGU crates/degu-gfx/src/time.rs TimeStepper. */
function createFakeTimeStepper() {
  let mode = "delta";
  let paused = false;
  let remainder = 0;
  let disposed = false;
  let totalFixedSteps = 0;
  let lastAdvanceSteps = 0;
  let disposeCount = 0;
  const FIXED_SECONDS = 1 / 60;
  const MAX_ELAPSED = 0.1;

  return {
    stats: () => ({ mode, paused, totalFixedSteps, lastAdvanceSteps, disposeCount, disposed }),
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
      if (disposed || paused || !Number.isFinite(elapsed) || elapsed <= 0) {
        lastAdvanceSteps = 0;
        return { count: 0, seconds: 0 };
      }
      const clamped = Math.min(elapsed, MAX_ELAPSED);
      if (mode === "delta") {
        lastAdvanceSteps = 1;
        return { count: 1, seconds: clamped };
      }
      const total = remainder + clamped;
      const count = Math.floor((total + 1e-12) / FIXED_SECONDS);
      remainder = Math.max(0, total - count * FIXED_SECONDS);
      lastAdvanceSteps = count;
      totalFixedSteps += count;
      return { count, seconds: FIXED_SECONDS };
    },
    dispose() {
      if (!disposed) {
        disposed = true;
        disposeCount += 1;
      }
    },
  };
}

/** Faithful JS mirror of DEGU docs/api/contract.md §9 InputState. */
function createFakeInput() {
  let focused = false;
  let disposeCount = 0;
  const heldKeys = new Set();
  const changes = [];

  return {
    stats: () => ({ focused, heldKeys: [...heldKeys], disposeCount }),
    push(event) {
      if (event.type === "focus") {
        if (focused === event.focused) return false;
        focused = event.focused;
        heldKeys.clear();
        changes.push(event);
        return true;
      }
      if (event.type === "cancel") {
        const had = heldKeys.size > 0;
        heldKeys.clear();
        changes.push(event);
        return had || true;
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
    dispose() {
      disposeCount += 1;
      heldKeys.clear();
      changes.length = 0;
    },
  };
}

function createFakeCamera() {
  return {
    frame([w, h]) {
      if (w <= 0 || h <= 0) return undefined;
      return {
        worldToClip: [
          [2 / LOGICAL_WIDTH, 0],
          [0, 2 / LOGICAL_HEIGHT],
          [0, 0],
        ],
        clipRect: { origin: [0, 0], size: [w, h] },
        worldToPixel: ([x, y]) => [x, y],
        pixelToWorld: ([x, y]) => [x, y],
        zoomAt: (_pixel, zoom) => ({ center: [0, 0], zoom }),
        dispose() {},
      };
    },
  };
}

function createFakeView() {
  let width = 0;
  let height = 0;
  let nextId = 1;
  const spriteCalls = [];
  const imageByKey = new Map();
  let disposeCount = 0;

  return {
    spriteCalls,
    imageByKey,
    getDisposeCount: () => disposeCount,
    view: {
      resize(w, h) {
        width = w;
        height = h;
      },
      drawableSize: () => [width, height],
      setSceneClip() {},
      registerSpriteImage(bytes) {
        const key = SHEET_SPECS[bytes[0] - 1]?.key ?? `img-${nextId}`;
        const id = /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ id: nextId++, key });
        imageByKey.set(key, id);
        return id;
      },
      releaseSpriteImage() {},
      setSpriteGroups(groups) {
        spriteCalls.push(groups.flatMap((group) => group.draws));
      },
      setColliderOverlays2d() {},
      setVirtualGamepad() {},
      setVirtualGamepadVisible() {},
      updateVirtualGamepad: () => ({ direction: [0, 0], buttonDown: false }),
      draw() {},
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

function createMockEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, listener, options) {
      const signal = typeof options === "object" && options ? options.signal : undefined;
      const once = typeof options === "object" && options ? options.once === true : false;
      if (signal?.aborted) return;
      const list = listeners.get(type) ?? [];
      const entry = { listener, once };
      list.push(entry);
      listeners.set(type, list);
      if (signal) {
        signal.addEventListener(
          "abort",
          () => {
            const current = listeners.get(type);
            if (!current) return;
            listeners.set(
              type,
              current.filter((item) => item !== entry),
            );
          },
          { once: true },
        );
      }
    },
    dispatch(type, event = {}) {
      const list = [...(listeners.get(type) ?? [])];
      for (const entry of list) {
        if (entry.once) {
          const current = listeners.get(type) ?? [];
          listeners.set(
            type,
            current.filter((item) => item !== entry),
          );
        }
        entry.listener(event);
      }
    },
  };
}

function findPlayerAndBulletDraws(draws) {
  const playerRegionSlow0 = ATLAS_CLIPS.playerSlow.frames[0];
  const playerRegionSlow1 = ATLAS_CLIPS.playerSlow.frames[1];
  const playerRegionFast0 = ATLAS_CLIPS.playerFast.frames[0];
  const playerRegionFast1 = ATLAS_CLIPS.playerFast.frames[1];
  const playerRegionHurt0 = ATLAS_CLIPS.playerHurt.frames[0];
  const playerRegionHurt1 = ATLAS_CLIPS.playerHurt.frames[1];
  const bulletRegion = ATLAS_CLIPS.playerBullet.frames[0];
  const heartRegion = ATLAS_CLIPS.heart.frames[0];

  const matchRegion = (a, b) =>
    a && b && a.origin[0] === b.origin[0] && a.origin[1] === b.origin[1] && a.size[0] === b.size[0] && a.size[1] === b.size[1];

  const playerDraws = draws.filter(
    (d) =>
      matchRegion(d.region, playerRegionSlow0) ||
      matchRegion(d.region, playerRegionSlow1) ||
      matchRegion(d.region, playerRegionFast0) ||
      matchRegion(d.region, playerRegionFast1) ||
      matchRegion(d.region, playerRegionHurt0) ||
      matchRegion(d.region, playerRegionHurt1),
  );
  const bulletDraws = draws.filter((d) => matchRegion(d.region, bulletRegion));
  const heartDraws = draws.filter((d) => matchRegion(d.region, heartRegion));
  return { playerDraws, bulletDraws, heartDraws };
}

test("SW-I2-01: fixed 60 Hz TimeStepper produces identical simulation across 60/120/144 Hz and clamps 250 ms spike", async () => {
  async function runAtHz(hz) {
    const view = createFakeView();
    const clock = createFakeTimeStepper();
    const input = createFakeInput();
    const scheduler = createManualScheduler();

    const controller = createSpaceWarController({
      canvas: /** @type {HTMLCanvasElement} */ ({}),
      createView: async () => view.view,
      createCamera: async () => createFakeCamera(),
      createTimeStepper: async () => clock,
      createInput: async () => input,
      loadSheetBytes: async () => createFakeSheetBytes(),
      random: createSeededRandom(12345),
      scheduleFrame: scheduler.schedule,
      cancelFrame: scheduler.cancel,
    });

    controller.resize(600, 900);
    await controller.init();
    assert.equal(clock.stats().mode, "fixed");

    controller.pushInput({ type: "focus", focused: true });
    controller.pushInput({ type: "key", code: "KeyW", down: true, repeat: false });
    controller.pushInput({ type: "key", code: "Space", down: true, repeat: false });

    const frameCount = hz * 5;
    const stepMs = 1000 / hz;
    // Anchor first frame at t = 0, then step 5.0 s worth of frames.
    scheduler.step(0);
    for (let i = 1; i <= frameCount; i += 1) {
      scheduler.step(i * stepMs);
    }

    const lastDraws = view.spriteCalls.at(-1) ?? [];
    const { playerDraws, bulletDraws, heartDraws } = findPlayerAndBulletDraws(lastDraws);
    const result = {
      steps: clock.stats().totalFixedSteps,
      playerTransform: playerDraws[0]?.transform,
      playerRegion: playerDraws[0]?.region,
      bulletCount: bulletDraws.length,
      bulletTransforms: bulletDraws.map((b) => b.transform),
      heartCount: heartDraws.length,
    };

    controller.dispose();
    assert.equal(clock.stats().disposeCount, 1);
    assert.equal(input.stats().disposeCount, 1);
    return result;
  }

  const r60 = await runAtHz(60);
  const r120 = await runAtHz(120);
  const r144 = await runAtHz(144);

  assert.equal(r60.steps, 300);
  assert.equal(r120.steps, 300);
  assert.equal(r144.steps, 300);
  assert.equal(r60.heartCount, 3);
  assert.equal(r60.bulletCount, r120.bulletCount);
  assert.equal(r60.bulletCount, r144.bulletCount);
  assert.deepEqual(r60.playerRegion, r120.playerRegion);
  assert.deepEqual(r60.playerRegion, r144.playerRegion);

  // Player clip origin comparison within 1e-5 logical world units.
  const [x60, y60] = [r60.playerTransform[2][0] * 300, r60.playerTransform[2][1] * 450];
  const [x120, y120] = [r120.playerTransform[2][0] * 300, r120.playerTransform[2][1] * 450];
  const [x144, y144] = [r144.playerTransform[2][0] * 300, r144.playerTransform[2][1] * 450];
  assert.ok(Math.abs(x60 - x120) <= 1e-5 && Math.abs(y60 - y120) <= 1e-5);
  assert.ok(Math.abs(x60 - x144) <= 1e-5 && Math.abs(y60 - y144) <= 1e-5);

  // Verify 250 ms frame spike clamps to 100 ms = exactly 6 fixed steps.
  const spikeClock = createFakeTimeStepper();
  const spikeScheduler = createManualScheduler();
  const spikeController = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => createFakeView().view,
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => spikeClock,
    createInput: async () => createFakeInput(),
    loadSheetBytes: async () => createFakeSheetBytes(),
    random: createSeededRandom(1),
    scheduleFrame: spikeScheduler.schedule,
    cancelFrame: spikeScheduler.cancel,
  });
  spikeController.resize(600, 900);
  await spikeController.init();
  spikeScheduler.step(100);
  assert.equal(spikeClock.stats().lastAdvanceSteps, 0);
  spikeScheduler.step(350);
  assert.equal(spikeClock.stats().lastAdvanceSteps, 6);
  spikeController.dispose();
});

test("SW-I2-02: player physics, bounds clamping, DEV-4 symmetric cancellation, and DEV-8 12 fps anims", () => {
  const dt = 1 / 60;
  const player = createPlayerState();
  assert.equal(player.x, PLAYER_START_X);
  assert.equal(player.y, PLAYER_START_Y);
  assert.equal(player.vx, 0);
  assert.equal(player.vy, 0);
  assert.equal(player.animKey, "slow");
  assert.equal(player.hearts, HEART_COUNT_INITIAL);

  // Hold W for 70 ticks: reaches max speed 0.7 and switches to "fast".
  for (let i = 0; i < 70; i += 1) {
    updatePlayer(player, derivePlayerInput(["KeyW"]), dt);
  }
  assert.equal(player.animKey, "fast");
  assert.ok(Math.abs(player.vy - PLAYER_MAX_SPEED) <= 1e-12);
  assert.equal(player.vx, 0);

  // Idle friction decays by 0.985/tick while staying in sticky "fast".
  const speedBeforeDecay = player.vy;
  updatePlayer(player, NEUTRAL_PLAYER_INPUT, dt);
  assert.ok(Math.abs(player.vy - speedBeforeDecay * PLAYER_FRICC) <= 1e-12);
  assert.equal(player.animKey, "fast");

  // Pressing S switches back to "slow".
  updatePlayer(player, derivePlayerInput(["KeyS"]), dt);
  assert.equal(player.animKey, "slow");

  // Diagonal velocity cap clamps magnitude strictly to PLAYER_MAX_SPEED.
  const diag = createPlayerState();
  for (let i = 0; i < 120; i += 1) {
    updatePlayer(diag, derivePlayerInput(["KeyW", "KeyD"]), dt);
  }
  const diagMag = Math.hypot(diag.vx, diag.vy);
  assert.ok(Math.abs(diagMag - PLAYER_MAX_SPEED) <= 1e-12);

  // Opposite-key cancellation on BOTH axes (DEV-4).
  const cancelled = createPlayerState();
  updatePlayer(cancelled, derivePlayerInput(["KeyW", "KeyS", "KeyA", "KeyD"]), dt);
  assert.equal(cancelled.vx, 0);
  assert.equal(cancelled.vy, 0);
  // Check horizontal alone against legacy D-over-A bug.
  const horiz = createPlayerState();
  updatePlayer(horiz, derivePlayerInput(["KeyA", "KeyD"]), dt);
  assert.equal(horiz.vx, 0);
  assert.equal(horiz.vy, 0);

  // Bounds clamping keeps previous position and zeroes only the blocked axis velocity.
  const leftEdge = createPlayerState();
  leftEdge.x = PLAYER_MIN_X;
  leftEdge.vx = -0.5;
  leftEdge.vy = 0.2;
  updatePlayer(leftEdge, derivePlayerInput(["KeyA", "KeyW"]), dt);
  assert.equal(leftEdge.x, PLAYER_MIN_X);
  assert.equal(leftEdge.vx, 0);
  assert.ok(leftEdge.vy > 0.2);

  const rightEdge = createPlayerState();
  rightEdge.x = PLAYER_MAX_X;
  rightEdge.vx = 0.5;
  updatePlayer(rightEdge, derivePlayerInput(["KeyD"]), dt);
  assert.equal(rightEdge.x, PLAYER_MAX_X);
  assert.equal(rightEdge.vx, 0);

  const bottomEdge = createPlayerState();
  bottomEdge.y = PLAYER_MIN_Y;
  bottomEdge.vy = -0.5;
  updatePlayer(bottomEdge, derivePlayerInput(["KeyS"]), dt);
  assert.equal(bottomEdge.y, PLAYER_MIN_Y);
  assert.equal(bottomEdge.vy, 0);

  const topEdge = createPlayerState();
  topEdge.y = PLAYER_MAX_Y;
  topEdge.vy = 0.5;
  updatePlayer(topEdge, derivePlayerInput(["KeyW"]), dt);
  assert.equal(topEdge.y, PLAYER_MAX_Y);
  assert.equal(topEdge.vy, 0);

  // DEV-8: 12 fps animation flips frame every exact 5 ticks at 60 Hz.
  const animPlayer = createPlayerState();
  for (let t = 0; t < 4; t += 1) {
    updatePlayer(animPlayer, NEUTRAL_PLAYER_INPUT, dt);
  }
  assert.equal(Math.floor(animPlayer.animation.position), 0);
  updatePlayer(animPlayer, NEUTRAL_PLAYER_INPUT, dt);
  assert.equal(Math.floor(animPlayer.animation.position), 1);

  // Single-tick acceleration check matches PLAYER_ACC = 0.01.
  const stepOne = createPlayerState();
  updatePlayer(stepOne, derivePlayerInput(["KeyD"]), dt);
  assert.ok(Math.abs(stepOne.vx - PLAYER_ACC) <= 1e-12);
});

test("SW-I2-03: held-Space shooting spawns immediately, follows 0.4 s cooldown, moves at 450 px/s, and despawns above y=1.2", () => {
  const dt = 1 / 60;
  const player = createPlayerState();
  const spawnTicks = [];

  for (let tick = 1; tick <= 90; tick += 1) {
    const before = player.bullets.length;
    updatePlayerBullets(player, dt);
    updatePlayer(player, derivePlayerInput(["Space"]), dt);
    if (player.bullets.length > before) {
      spawnTicks.push(tick);
      const spawned = player.bullets.at(-1);
      assert.ok(spawned);
      assert.ok(Math.abs(spawned.x - player.x) <= 1e-12);
      assert.ok(Math.abs(spawned.y - (player.y + BULLET_OFFSET_Y)) <= 1e-12);
    }
  }

  assert.deepEqual(spawnTicks, [1, 27, 53, 79]);

  // Verify exact speed (BULLET_SPEED * ASPECT_SCALE_Y NDC/s == 450 logical px/s) and despawn.
  const bulletPlayer = createPlayerState();
  bulletPlayer.bullets.push({ id: 0, x: 0, y: 0, vy: BULLET_SPEED });
  for (let i = 0; i < 60; i += 1) {
    updatePlayerBullets(bulletPlayer, dt);
  }
  assert.equal(bulletPlayer.bullets.length, 1);
  assert.ok(Math.abs(bulletPlayer.bullets[0].y - BULLET_SPEED * ASPECT_SCALE_Y) <= 1e-9);
  assert.ok(Math.abs(bulletPlayer.bullets[0].y * 450 - 450) <= 1e-6);

  bulletPlayer.bullets[0].y = BULLET_DESPAWN_Y + 0.001;
  updatePlayerBullets(bulletPlayer, dt);
  assert.equal(bulletPlayer.bullets.length, 0);
});

test("SW-I2-04: 3 blue hearts HUD sit at bottom-left strictly above background, player, and bullets", () => {
  const rng = createSeededRandom(7);
  const bg = createBackgroundState(rng);
  const player = createPlayerState();
  player.x = -0.8;
  player.y = -0.9;
  player.bullets.push({ id: 0, x: -0.75, y: -0.9, vy: BULLET_SPEED });

  const images = {
    nebulae: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "nebulae" }),
    stars: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "stars" }),
    planets: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "planets" }),
    player: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "player" }),
    enemies: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "enemies" }),
    gameover: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "gameover" }),
    win: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "win" }),
  };
  const identityWorld = [
    [1, 0],
    [0, 1],
    [0, 0],
  ];

  const bgDraws = buildBackgroundSprites(bg, images, identityWorld);
  const playerDraws = buildPlayerSprites(player, images, identityWorld);
  const bulletDraws = buildPlayerBulletSprites(player, images, identityWorld);
  const heartDraws = buildHeartSprites(player, images, identityWorld);

  assert.equal(playerDraws.length, 1);
  assert.equal(bulletDraws.length, 1);
  assert.equal(heartDraws.length, 3);

  const expectedWorldCenters = [
    [-270, -405],
    [-225, -405],
    [-180, -405],
  ];
  for (let i = 0; i < 3; i += 1) {
    const rawX = (HEART1_POS_X + i * HEARTS_SPACING_X) * 300;
    const rawY = HEARTS_POS_Y * 450;
    assert.ok(Math.abs(rawX - expectedWorldCenters[i][0]) <= 1e-9);
    assert.ok(Math.abs(rawY - expectedWorldCenters[i][1]) <= 1e-9);
  }

  for (let i = 0; i < 3; i += 1) {
    const draw = heartDraws[i];
    assert.deepEqual(draw.region, ATLAS_CLIPS.heart.frames[0]);
    const center = applyTransform(draw.transform, 0, 0);
    assert.ok(Math.abs(center[0] - expectedWorldCenters[i][0]) <= 1e-9);
    assert.ok(Math.abs(center[1] - expectedWorldCenters[i][1]) <= 1e-9);
    const minCorner = applyTransform(draw.transform, -0.5, -0.5);
    const maxCorner = applyTransform(draw.transform, 0.5, 0.5);
    assert.ok(Math.abs(maxCorner[0] - minCorner[0] - 300 * HEART_SIZE) <= 1e-9);
    assert.ok(Math.abs(maxCorner[1] - minCorner[1] - 300 * HEART_SIZE) <= 1e-9);
  }

  // Verify player and bullet quad sizes (150x150 world units).
  const pMin = applyTransform(playerDraws[0].transform, -0.5, -0.5);
  const pMax = applyTransform(playerDraws[0].transform, 0.5, 0.5);
  assert.ok(Math.abs(pMax[0] - pMin[0] - 300 * PLAYER_SIZE) <= 1e-9);
  assert.ok(Math.abs(pMax[1] - pMin[1] - 300 * PLAYER_SIZE) <= 1e-9);

  const bMin = applyTransform(bulletDraws[0].transform, -0.5, -0.5);
  const bMax = applyTransform(bulletDraws[0].transform, 0.5, 0.5);
  assert.ok(Math.abs(bMax[0] - bMin[0] - 300 * BULLET_SIZE) <= 1e-9);
  assert.ok(Math.abs(bMax[1] - bMin[1] - 300 * BULLET_SIZE) <= 1e-9);

  // Strict combined ordering: Nebulae -> Stars -> Planets -> Player -> Player_Bullets -> Hearts.
  const combined = [...bgDraws, ...playerDraws, ...bulletDraws, ...heartDraws];
  assert.equal(combined.slice(-3).every((d) => d.region === ATLAS_CLIPS.heart.frames[0]), true);
  assert.equal(combined.at(-4)?.region, ATLAS_CLIPS.playerBullet.frames[0]);
  assert.equal(combined.at(-5), playerDraws[0]);
});

test("SW-I2-05 & SW-I2-06: manual pause freezes simulation without catch-up; releasing P preserves left movement (COR-02)", async () => {
  const view = createFakeView();
  const clock = createFakeTimeStepper();
  const input = createFakeInput();
  const scheduler = createManualScheduler();

  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => view.view,
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => clock,
    createInput: async () => input,
    loadSheetBytes: async () => createFakeSheetBytes(),
    random: createSeededRandom(99),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  controller.resize(600, 900);
  await controller.init();
  controller.pushInput({ type: "focus", focused: true });

  // Hold A to move left.
  controller.pushInput({ type: "key", code: "KeyA", down: true, repeat: false });
  scheduler.step(0);
  for (let i = 1; i <= 10; i += 1) {
    scheduler.step(i * (1000 / 60));
  }
  const stepsBeforePause = clock.stats().totalFixedSteps;
  const xBeforePause = findPlayerAndBulletDraws(view.spriteCalls.at(-1) ?? []).playerDraws[0].transform[2][0];
  assert.ok(xBeforePause < 0);

  // Press P -> pauses; release P while keeping A held -> COR-02: KeyA stays held!
  controller.pushInput({ type: "key", code: "KeyP", down: true, repeat: false });
  assert.equal(controller.getState().paused, true);
  assert.equal(controller.getState().pauseReason, "manual");
  assert.equal(scheduler.size(), 0);

  controller.pushInput({ type: "key", code: "KeyP", down: false, repeat: false });
  assert.ok(input.stats().heldKeys.includes("KeyA"), "releasing P must not clear left movement");

  // 3 seconds pass while paused: zero ticks advance.
  assert.equal(clock.advance(3).count, 0);
  assert.equal(clock.stats().totalFixedSteps, stepsBeforePause);

  // Press P again -> resumes; release P while KeyA remains held.
  controller.pushInput({ type: "key", code: "KeyP", down: true, repeat: false });
  controller.pushInput({ type: "key", code: "KeyP", down: false, repeat: false });
  assert.equal(controller.getState().paused, false);
  assert.equal(controller.getState().pauseReason, null);
  assert.ok(input.stats().heldKeys.includes("KeyA"));
  assert.equal(scheduler.size(), 1);

  // First frame after resume anchors cleanly (0 catch-up ticks despite 3000 ms jump).
  scheduler.step(5000);
  assert.equal(clock.stats().totalFixedSteps, stepsBeforePause);

  // Next frame steps 1 tick and player continues moving left immediately.
  scheduler.step(5000 + 1000 / 60);
  assert.equal(clock.stats().totalFixedSteps, stepsBeforePause + 1);
  const xAfterResume = findPlayerAndBulletDraws(view.spriteCalls.at(-1) ?? []).playerDraws[0].transform[2][0];
  assert.ok(xAfterResume < xBeforePause);

  controller.dispose();
});

test("SW-I2-07 & SW-I2-08: input host handles visibility/blur auto-pause, pagehide, zero-size suspend, Esc exit, and Tab freedom", async () => {
  const view = createFakeView();
  const clock = createFakeTimeStepper();
  const input = createFakeInput();
  const scheduler = createManualScheduler();

  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => view.view,
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => clock,
    createInput: async () => input,
    loadSheetBytes: async () => createFakeSheetBytes(),
    random: createSeededRandom(5),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  const canvasTarget = createMockEventTarget();
  const docTarget = createMockEventTarget();
  const winTarget = createMockEventTarget();
  let pageHideDisposed = 0;
  let escapeExitCount = 0;

  let docHidden = false;
  let docHasFocus = true;
  let activeElement = null;
  let rect = { left: 0, top: 0, width: 600, height: 900 };

  const canvas = Object.assign(canvasTarget, {
    focus() {
      activeElement = canvas;
      canvasTarget.dispatch("focus");
    },
    getBoundingClientRect: () => rect,
  });
  const doc = Object.defineProperties(docTarget, {
    hidden: {
      get: () => docHidden,
    },
    hasFocus: {
      value: () => docHasFocus,
    },
    activeElement: {
      get: () => activeElement,
    },
  });
  const win = Object.assign(winTarget, {
    devicePixelRatio: 1,
  });

  const host = bindCanvasInputHost({
    canvas: /** @type {HTMLCanvasElement} */ (canvas),
    stage: /** @type {HTMLElement} */ ({}),
    sink: {
      pushInput: (event) => controller.pushInput(event),
      resetPointer: () => controller.resetPointer(),
      resize: (w, h) => controller.resize(w, h),
      pauseForInterruption: (reason) => controller.setPaused(true, reason),
      resetClock: () => controller.resetClock(),
    },
    onEscapeFocusExit: () => {
      escapeExitCount += 1;
      activeElement = null;
    },
    onPageHideDispose: () => {
      pageHideDisposed += 1;
      controller.dispose();
    },
    doc: /** @type {Document} */ (doc),
    win: /** @type {Window} */ (win),
  });

  host.syncSize();
  await controller.init();
  host.focusCanvas();
  assert.equal(controller.getState().status, "ready");
  assert.equal(controller.getState().paused, false);

  // Gameplay keys prevent default scrolling; Tab does NOT.
  let spacePrevented = false;
  canvasTarget.dispatch("keydown", {
    code: "Space",
    repeat: false,
    isComposing: false,
    preventDefault() {
      spacePrevented = true;
    },
  });
  let wPrevented = false;
  canvasTarget.dispatch("keydown", {
    code: "KeyW",
    repeat: false,
    isComposing: false,
    preventDefault() {
      wPrevented = true;
    },
  });
  let tabPrevented = false;
  canvasTarget.dispatch("keydown", {
    code: "Tab",
    repeat: false,
    isComposing: false,
    preventDefault() {
      tabPrevented = true;
    },
  });
  assert.equal(spacePrevented, true);
  assert.equal(wPrevented, true);
  assert.equal(tabPrevented, false);
  assert.equal(input.stats().heldKeys.includes("KeyW"), true);
  assert.equal(input.stats().heldKeys.includes("Space"), true);

  // Visibility hidden -> auto-pause ("hidden"), held keys cleared, 0 background ticks.
  docHidden = true;
  docTarget.dispatch("visibilitychange");
  assert.equal(controller.getState().paused, true);
  assert.equal(controller.getState().pauseReason, "hidden");
  assert.deepEqual(input.stats().heldKeys, []);
  assert.equal(scheduler.size(), 0);

  // Return to visible tab -> stays paused cleanly with reason preserved.
  docHidden = false;
  docTarget.dispatch("visibilitychange");
  assert.equal(controller.getState().paused, true);
  assert.equal(controller.getState().pauseReason, "hidden");

  // Resume, focus, hold W, then blur -> auto-pause ("blur") and clear stuck keys.
  controller.setPaused(false);
  host.focusCanvas();
  canvasTarget.dispatch("keydown", { code: "KeyW", repeat: false, isComposing: false, preventDefault() {} });
  assert.deepEqual(input.stats().heldKeys, ["KeyW"]);
  docHasFocus = false;
  winTarget.dispatch("blur");
  assert.equal(controller.getState().paused, true);
  assert.equal(controller.getState().pauseReason, "blur");
  assert.deepEqual(input.stats().heldKeys, []);

  // Resume, focus, press Esc -> exits canvas focus cleanly, pauses, zero trap.
  docHasFocus = true;
  controller.setPaused(false);
  host.focusCanvas();
  let escPrevented = false;
  canvasTarget.dispatch("keydown", {
    code: "Escape",
    repeat: false,
    isComposing: false,
    preventDefault() {
      escPrevented = true;
    },
  });
  assert.equal(escPrevented, true);
  assert.equal(escapeExitCount, 1);
  assert.equal(controller.getState().paused, true);
  assert.equal(activeElement, null);

  // Zero-size resize suspends and cancels held keys; non-zero restores cleanly.
  controller.setPaused(false);
  host.focusCanvas();
  canvasTarget.dispatch("keydown", { code: "KeyD", repeat: false, isComposing: false, preventDefault() {} });
  rect = { left: 0, top: 0, width: 0, height: 600 };
  host.syncSize();
  assert.equal(controller.getState().status, "suspended");
  assert.deepEqual(input.stats().heldKeys, []);
  rect = { left: 0, top: 0, width: 600, height: 900 };
  host.syncSize();
  assert.equal(controller.getState().status, "ready");

  // Persisted pagehide auto-pauses without disposing.
  winTarget.dispatch("pagehide", { persisted: true });
  assert.equal(controller.getState().paused, true);
  assert.equal(pageHideDisposed, 0);

  // Non-persisted pagehide disposes cleanly.
  winTarget.dispatch("pagehide", { persisted: false });
  assert.equal(pageHideDisposed, 1);
  assert.equal(controller.getState().status, "disposed");

  // Verify ES/EN pause strings exist and differ appropriately.
  assert.ok(getMessages("en").pauseButton.length > 0);
  assert.ok(getMessages("es").pauseButton.length > 0);
  assert.notEqual(getMessages("en").pausedTitle, getMessages("es").pausedTitle);

  host.dispose();
});
