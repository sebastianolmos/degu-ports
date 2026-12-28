import assert from "node:assert/strict";
import test from "node:test";
import { ATLAS_CLIPS, SHEET_SPECS } from "../src/atlas.ts";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "../src/config.ts";
import {
  GAMEOVER_BACKDROP_SCALE_X,
  GAMEOVER_BACKDROP_SCALE_Y,
  GAMEOVER_LETTERS_SCALE_BASE,
  GAMEOVER_LETTERS_SCALE_MAX,
  WIN_SCALE_X,
  WIN_SCALE_Y,
  buildGameOverSprites,
  buildWinSprites,
  createEndgameState,
  updateGameOverAnimation,
  updateWinAnimation,
} from "../src/endgame.ts";
import {
  BULLET1_SPEED,
  ENEMY_LEAVE_MIN_Y,
  ENEMY_LEAVE_SPEED,
  createEnemySystemState,
  getTotalRemainingEnemies,
  updateEnemies,
} from "../src/enemies.ts";
import { getMessages } from "../src/i18n.ts";
import {
  NEUTRAL_PLAYER_INPUT,
  PLAYER_LEAVE_MAX_Y,
  PLAYER_LEAVE_SPEED,
  PLAYER_START_X,
  PLAYER_START_Y,
  buildPlayerSprites,
  createPlayerState,
  enterPlayerVictoryState,
  updatePlayer,
} from "../src/player.ts";
import { ASPECT_SCALE_Y } from "../src/transform.ts";
import { createSpaceWarController } from "../src/view-controller.ts";

const DT = 1 / 60;

function createSeededRandom(seed = 0x51a7c0de) {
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

function createScriptedRandom({ ints = [], floats = [], defaultInt = 0, defaultFloat = 0.99 } = {}) {
  let intIdx = 0;
  let floatIdx = 0;
  return {
    nextInt(min, max) {
      const value = intIdx < ints.length ? ints[intIdx++] : defaultInt;
      return Math.max(min, Math.min(max, value));
    },
    nextFloat() {
      return floatIdx < floats.length ? floats[floatIdx++] : defaultFloat;
    },
  };
}

function createFakeSheetBytes() {
  return Object.fromEntries(
    SHEET_SPECS.map((spec, idx) => [spec.key, new Uint8Array([idx + 1])]),
  );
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

function createFakeTimeStepper() {
  let mode = "delta";
  let paused = false;
  let remainder = 0;
  let totalSteps = 0;
  let resetCount = 0;
  const FIXED_SECONDS = 1 / 60;
  const MAX_ELAPSED = 0.1;
  return {
    stats: () => ({ mode, paused, totalSteps, resetCount }),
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
      resetCount += 1;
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
      totalSteps += count;
      return { count, seconds: FIXED_SECONDS };
    },
    dispose() {},
  };
}

function createFakeInput() {
  let focused = false;
  const heldKeys = new Set();
  const changes = [];
  let resetPointerCount = 0;
  let resetTouchesCount = 0;
  let cancelCount = 0;
  return {
    stats: () => ({
      focused,
      heldKeys: [...heldKeys],
      resetPointerCount,
      resetTouchesCount,
      cancelCount,
    }),
    push(event) {
      if (event.type === "focus") {
        if (focused === event.focused) return false;
        focused = event.focused;
        heldKeys.clear();
        changes.push(event);
        return true;
      }
      if (event.type === "cancel") {
        cancelCount += 1;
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
    resetPointer() {
      resetPointerCount += 1;
      return true;
    },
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
    resetTouches() {
      resetTouchesCount += 1;
      return true;
    },
    dispose() {
      heldKeys.clear();
      changes.length = 0;
    },
  };
}

function createFakeView() {
  let width = 0;
  let height = 0;
  let nextId = 1;
  const registeredKeys = [];
  let releaseCount = 0;
  const groupCalls = [];
  const overlayCalls = [];
  const imageByKey = new Map();
  const keyById = new Map();

  return {
    groupCalls,
    overlayCalls,
    imageByKey,
    keyById,
    stats: () => ({
      registerCount: registeredKeys.length,
      releaseCount,
    }),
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
        registeredKeys.push(key);
        imageByKey.set(key, id);
        keyById.set(id, key);
        return id;
      },
      releaseSpriteImage() {
        releaseCount += 1;
      },
      setSpriteGroups(groups) {
        groupCalls.push(groups);
      },
      setColliderOverlays2d(worldToClip, overlays) {
        overlayCalls.push({ worldToClip, overlays });
      },
      setVirtualGamepad() {},
      setVirtualGamepadVisible() {},
      updateVirtualGamepad: () => ({ direction: [0, 0], buttonDown: false }),
      draw() {},
      dispose() {},
    },
  };
}

function createManualScheduler() {
  let nextId = 1;
  const pending = new Map();
  let currentMs = 0;
  return {
    size: () => pending.size,
    now: () => currentMs,
    schedule(cb) {
      const id = nextId++;
      pending.set(id, cb);
      return id;
    },
    cancel(id) {
      pending.delete(id);
    },
    step(timestampMs) {
      currentMs = timestampMs;
      const entries = [...pending.entries()];
      pending.clear();
      for (const [, cb] of entries) {
        cb(timestampMs);
      }
    },
    advanceTicks(ticks, dtMs = 1000 / 60) {
      for (let i = 0; i < ticks; i += 1) {
        this.step(currentMs + dtMs);
      }
    },
  };
}

function matchRegion(a, b) {
  return (
    Boolean(a && b) &&
    a.origin[0] === b.origin[0] &&
    a.origin[1] === b.origin[1] &&
    a.size[0] === b.size[0] &&
    a.size[1] === b.size[1]
  );
}

function makeEnemyBullet(id, x, y, archetype = 1) {
  return {
    id,
    archetype,
    x,
    y,
    vy: -BULLET1_SPEED,
    canCollide: true,
    isExploding: false,
    animKey: "shooted",
    animation: { frameCount: 1, fps: 1, loop: true, position: 0, isFinished: false },
  };
}

test("SW-I4-01: Defeat sequence explodes player, clears enemies downward, ramps grayscale 0->1 in 1s, and plays colored YOU DIED", () => {
  const rng = createScriptedRandom({ ints: [1], defaultFloat: 0.0 });
  const player = createPlayerState();
  const enemies = createEnemySystemState(3, rng);
  const endgame = createEndgameState();

  const images = {
    nebulae: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "nebulae" }),
    stars: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "stars" }),
    planets: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "planets" }),
    enemies: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "enemies" }),
    player: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "player" }),
    gameover: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "gameover" }),
    win: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "win" }),
  };
  const worldToClip = [
    [2 / LOGICAL_WIDTH, 0],
    [0, 2 / LOGICAL_HEIGHT],
    [0, 0],
  ];

  // Deliver 3 hits separated past HURTED_TIME.
  for (let hit = 1; hit <= 3; hit += 1) {
    enemies.bullets = [makeEnemyBullet(hit, player.x, player.y)];
    updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, enemies.bullets, getTotalRemainingEnemies(enemies));
    assert.equal(player.health, 3 - hit);
    assert.equal(player.hearts, 3 - hit);
    if (hit < 3) {
      assert.equal(player.isHurted, true);
      enemies.bullets = [];
      for (let t = 0; t < 95; t += 1) {
        updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, enemies.bullets, getTotalRemainingEnemies(enemies));
      }
    }
  }

  assert.equal(player.hearts, 0);
  assert.equal(player.canCollide, false);
  assert.equal(player.isExploding, true);
  assert.equal(player.isDead, false);
  assert.equal(player.animKey, "explode");

  // During player explosion, surviving enemies stop fighting and drift downward at ENEMY_LEAVE_SPEED (45 px/s).
  enemies.enemies[0].canCollide = true;
  enemies.bullets = [];
  const startEnemyY = enemies.enemies[0].y;
  updateEnemies(enemies, player, DT, rng);
  assert.equal(enemies.enemies[0].canCollide, false);
  assert.equal(enemies.bullets.length, 0);
  assert.ok(Math.abs((startEnemyY - enemies.enemies[0].y) - ENEMY_LEAVE_SPEED * DT * ASPECT_SCALE_Y) <= 1e-12);

  // Advance until 10-frame player explosion (9 fps -> ~67 ticks) finishes.
  let explodeTicks = 0;
  while (!player.isDead && explodeTicks < 100) {
    updateEnemies(enemies, player, DT, rng);
    updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, enemies.bullets, getTotalRemainingEnemies(enemies));
    explodeTicks += 1;
  }
  assert.equal(player.isDead, true);
  assert.ok(explodeTicks >= 66 && explodeTicks <= 68, `Expected ~67 explode ticks, got ${explodeTicks}`);
  assert.deepEqual(buildPlayerSprites(player, images, worldToClip), []);

  // Enemies keep descending and stop cleanly at ENEMY_LEAVE_MIN_Y (-1.5).
  for (let i = 0; i < 2000; i += 1) {
    updateEnemies(enemies, player, DT, rng);
  }
  assert.ok(enemies.enemies.every((e) => e.y <= ENEMY_LEAVE_MIN_Y));
  const settledY = enemies.enemies[0].y;
  updateEnemies(enemies, player, DT, rng);
  assert.equal(enemies.enemies[0].y, settledY);

  // Grayscale ramps 0 -> 1 over 1.0 s (60 ticks), bounded strictly in [0, 1].
  for (let t = 0; t < 59; t += 1) {
    updateGameOverAnimation(endgame, DT);
    assert.ok(endgame.grayscale >= 0 && endgame.grayscale < 1);
  }
  updateGameOverAnimation(endgame, DT);
  assert.equal(endgame.grayscale, 1);

  // Check mid-growth backdrop/letters transforms: backdrop is 600x300, letters grow 0.4 -> 0.7 over 3.0 s.
  const midBanner = buildGameOverSprites(endgame, images, worldToClip);
  assert.equal(midBanner.length, 2);
  assert.equal(midBanner[0].image, images.gameover);
  assert.equal(midBanner[1].image, images.gameover);
  assert.equal(midBanner[0].filter, "nearest");
  assert.equal(midBanner[0].alpha, "blend");
  // Backdrop clip width = 2 * 300 * (2 / 600) = 2; clip height = 1 * (2/3) * 450 * (2 / 900) = 2/3.
  assert.ok(Math.abs(midBanner[0].transform[0][0] - GAMEOVER_BACKDROP_SCALE_X) <= 1e-12);
  assert.ok(Math.abs(midBanner[0].transform[1][1] - GAMEOVER_BACKDROP_SCALE_Y * ASPECT_SCALE_Y) <= 1e-12);
  // Final growth after 2.0 s more (3.0 s total -> 180 ticks).
  for (let t = 0; t < 180; t += 1) {
    updateGameOverAnimation(endgame, DT);
    assert.ok(endgame.grayscale >= 0 && endgame.grayscale <= 1);
  }
  assert.equal(endgame.grayscale, 1);
  assert.equal(endgame.lettersScaleOffset, GAMEOVER_LETTERS_SCALE_MAX);
  assert.equal(endgame.gameOverBackdrop.isFinished, true);
  assert.equal(endgame.gameOverLetters.isFinished, true);

  const finalBanner = buildGameOverSprites(endgame, images, worldToClip);
  const expectedFactor = GAMEOVER_LETTERS_SCALE_BASE + GAMEOVER_LETTERS_SCALE_MAX;
  assert.ok(Math.abs(finalBanner[1].transform[0][0] - 2 * expectedFactor) <= 1e-12);
  assert.ok(Math.abs(finalBanner[1].transform[1][1] - expectedFactor * ASPECT_SCALE_Y) <= 1e-12);
  assert.ok(matchRegion(finalBanner[0].region, ATLAS_CLIPS.gameOverBackdrop.frames[9]));
  assert.ok(matchRegion(finalBanner[1].region, ATLAS_CLIPS.gameOverLetters.frames[9]));
});

test("SW-I4-02: Victory sequence waits for final explosion, flies player up in fast anim, and plays 22-frame You Win!", async () => {
  const view = createFakeView();
  const input = createFakeInput();
  const clock = createFakeTimeStepper();
  const scheduler = createManualScheduler();
  const rng = createScriptedRandom({ ints: [1], defaultFloat: 0.99 });

  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => view.view,
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => clock,
    createInput: async () => input,
    loadSheetBytes: async () => createFakeSheetBytes(),
    enemyCount: 3,
    random: rng,
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  controller.resize(600, 900);
  await controller.init();
  assert.equal(controller.getState().phase, "playing");
  assert.equal(controller.getState().remainingEnemies, 3);

  // Verify unit-level victory upward exit and 22-frame You Win! animation (12 fps -> 110 ticks).
  const player = createPlayerState();
  enterPlayerVictoryState(player);
  assert.equal(player.canCollide, false);
  assert.equal(player.animKey, "fast");
  const startY = player.y;
  updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, [], 0);
  assert.ok(Math.abs((player.y - startY) - PLAYER_LEAVE_SPEED * DT * ASPECT_SCALE_Y) <= 1e-12);

  for (let i = 0; i < 3000; i += 1) {
    updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, [], 0);
  }
  assert.ok(player.y >= PLAYER_LEAVE_MAX_Y);
  const topY = player.y;
  updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, [], 0);
  assert.equal(player.y, topY);

  const endgame = createEndgameState();
  const worldToClip = [
    [2 / LOGICAL_WIDTH, 0],
    [0, 2 / LOGICAL_HEIGHT],
    [0, 0],
  ];
  const images = {
    nebulae: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "nebulae" }),
    stars: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "stars" }),
    planets: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "planets" }),
    enemies: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "enemies" }),
    player: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "player" }),
    gameover: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "gameover" }),
    win: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "win" }),
  };

  for (let t = 0; t < 109; t += 1) {
    updateWinAnimation(endgame, DT);
    assert.equal(endgame.winAppear.isFinished, false);
  }
  updateWinAnimation(endgame, DT);
  assert.equal(endgame.winAppear.isFinished, true);

  const winDraws = buildWinSprites(endgame, images, worldToClip);
  assert.equal(winDraws.length, 1);
  assert.equal(winDraws[0].image, images.win);
  assert.ok(matchRegion(winDraws[0].region, ATLAS_CLIPS.winAppear.frames[21]));
  assert.ok(Math.abs(winDraws[0].transform[0][0] - WIN_SCALE_X) <= 1e-12);
  assert.ok(Math.abs(winDraws[0].transform[1][1] - WIN_SCALE_Y) <= 1e-12);

  // Confirm initial controller group submission is full-color with empty banner.
  const initialGroups = view.groupCalls.at(-1) ?? [];
  assert.equal(initialGroups.length, 2);
  assert.equal(initialGroups[0].grayscale, 0);
  assert.deepEqual(initialGroups[1], { draws: [], grayscale: 0 });

  controller.dispose();
});

test("SW-I4-03: DEV-3 locks Defeat over Victory on simultaneous explosion, and DEV-2 pauses endgames", async () => {
  // (a) DEV-3: last enemy finishes 9-frame explosion (45 ticks) before player's 10-frame explosion (67 ticks).
  for (const enemyHeadStart of [0, 1]) {
    const rng = createScriptedRandom({ ints: [1], defaultFloat: 0.99 });
    const player = createPlayerState();
    player.health = 1;
    player.hearts = 1;
    const enemies = createEnemySystemState(1, rng);
    enemies.enemies[0].x = 0;
    enemies.enemies[0].y = 0.2;
    enemies.enemies[0].canInteract = true;
    enemies.enemies[0].canCollide = true;

    // Trigger enemy 9-frame explosion.
    player.bullets.push({
      id: 0,
      x: 0,
      y: 0.2,
      vy: 0,
      canCollide: true,
      toDelete: false,
    });
    updateEnemies(enemies, player, DT, rng);
    assert.equal(enemies.enemies[0].isExploding, true);

    if (enemyHeadStart > 0) {
      updateEnemies(enemies, player, DT, rng);
    }

    // Trigger player's 3rd fatal hit while last enemy is exploding.
    enemies.bullets = [makeEnemyBullet(1, player.x, player.y)];
    updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, enemies.bullets, getTotalRemainingEnemies(enemies));
    assert.equal(player.health, 0);
    assert.equal(player.isExploding, true);
    assert.equal(player.animKey, "explode");

    // Advance past enemy finish (tick ~45) and past player finish (tick ~67).
    for (let t = 0; t < 80; t += 1) {
      const enemiesBefore = getTotalRemainingEnemies(enemies);
      updateEnemies(enemies, player, DT, rng);
      updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, enemies.bullets, enemiesBefore);
    }

    assert.equal(getTotalRemainingEnemies(enemies), 0);
    assert.equal(player.isDead, true);
    assert.equal(player.animKey, "explode");
    assert.equal(player.y, PLAYER_START_Y);
  }

  // (b) DEV-2: pausing during Defeat and Victory freezes grayscale/banner/player completely.
  const view = createFakeView();
  const input = createFakeInput();
  const clock = createFakeTimeStepper();
  const scheduler = createManualScheduler();
  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => view.view,
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => clock,
    createInput: async () => input,
    loadSheetBytes: async () => createFakeSheetBytes(),
    enemyCount: 3,
    random: createScriptedRandom({ ints: [1], defaultFloat: 0.99 }),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  controller.resize(600, 900);
  await controller.init();
  controller.pushInput({ type: "focus", focused: true });
  scheduler.step(0);

  // Verify pause works via KeyP even when manually paused/resumed, and freezes frames with zero catch-up.
  const stepsBeforePause = clock.stats().totalSteps;
  controller.pushInput({ type: "key", code: "KeyP", down: true, repeat: false });
  controller.pushInput({ type: "key", code: "KeyP", down: false, repeat: false });
  assert.equal(controller.getState().paused, true);
  assert.equal(scheduler.size(), 0);
  scheduler.advanceTicks(180);
  assert.equal(clock.stats().totalSteps, stepsBeforePause);

  // Verify blur auto-pause works and resumes cleanly.
  controller.pushInput({ type: "key", code: "KeyP", down: true, repeat: false });
  controller.pushInput({ type: "key", code: "KeyP", down: false, repeat: false });
  assert.equal(controller.getState().paused, false);
  assert.equal(scheduler.size(), 1);
  controller.pushInput({ type: "focus", focused: false });
  assert.equal(controller.getState().paused, true);
  assert.equal(controller.getState().pauseReason, "blur");

  controller.dispose();
});

test("SW-I4-03: DEV-2 controller pauses mid-Victory You Win! playback with zero advance", async () => {
  const view = createFakeView();
  const input = createFakeInput();
  const clock = createFakeTimeStepper();
  const scheduler = createManualScheduler();
  // Use N=1 and shoot=0.99 so enemy spawns directly above player at x=-0.93, no wait: steer left+fire!
  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => view.view,
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => clock,
    createInput: async () => input,
    loadSheetBytes: async () => createFakeSheetBytes(),
    enemyCount: 1,
    random: createScriptedRandom({ ints: [1], defaultFloat: 0.99 }),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  controller.resize(600, 900);
  await controller.init();
  controller.pushInput({ type: "focus", focused: true });
  controller.pushInput({ type: "key", code: "KeyA", down: true, repeat: false });
  controller.pushInput({ type: "key", code: "Space", down: true, repeat: false });
  scheduler.step(0);

  // Run until victory triggers (single Enemy 1 sits at x = -0.93).
  for (let i = 0; i < 600 && controller.getState().phase !== "victory"; i += 1) {
    scheduler.step((i + 1) * (1000 / 60));
  }
  assert.equal(controller.getState().phase, "victory");
  assert.equal(controller.getState().remainingEnemies, 0);

  // Advance ~25 ticks into You Win! animation (frame > 0, not finished yet).
  scheduler.advanceTicks(25);
  const groupsAtPause = view.groupCalls.at(-1);
  assert.ok(groupsAtPause);
  assert.equal(groupsAtPause[0].grayscale, 0);
  assert.equal(groupsAtPause[1].grayscale, 0);
  assert.equal(groupsAtPause[1].draws.length, 1);
  assert.equal(groupsAtPause[1].draws[0].image, view.imageByKey.get("win"));
  const pausedWinRegion = groupsAtPause[1].draws[0].region;
  const pausedWinFrameIdx = ATLAS_CLIPS.winAppear.frames.findIndex((r) => matchRegion(r, pausedWinRegion));
  assert.ok(pausedWinFrameIdx > 0 && pausedWinFrameIdx < 21);

  // Pause mid-Victory (DEV-2): KeyP works in victory phase!
  const stepsBefore = clock.stats().totalSteps;
  controller.pushInput({ type: "key", code: "KeyP", down: true, repeat: false });
  assert.equal(controller.getState().paused, true);
  assert.equal(scheduler.size(), 0);
  scheduler.advanceTicks(180);
  assert.equal(clock.stats().totalSteps, stepsBefore);
  const stillGroups = view.groupCalls.at(-1);
  assert.deepEqual(stillGroups[1].draws[0].region, pausedWinRegion);

  // Resume mid-Victory and finish 22-frame You Win! cleanly.
  controller.pushInput({ type: "key", code: "KeyP", down: false, repeat: false });
  controller.pushInput({ type: "key", code: "KeyP", down: true, repeat: false });
  assert.equal(controller.getState().paused, false);
  scheduler.advanceTicks(120);
  const finishedGroups = view.groupCalls.at(-1);
  assert.deepEqual(finishedGroups[1].draws[0].region, ATLAS_CLIPS.winAppear.frames[21]);

  controller.dispose();
});

test("SW-I4-04: ENH-01 zero-reload Restart resets all state across active/paused/victory and 5x cycles without re-uploading sheets", async () => {
  const view = createFakeView();
  const input = createFakeInput();
  const clock = createFakeTimeStepper();
  const scheduler = createManualScheduler();
  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => view.view,
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => clock,
    createInput: async () => input,
    loadSheetBytes: async () => createFakeSheetBytes(),
    enemyCount: 15,
    random: createSeededRandom(98765),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  // Safe no-op before init.
  assert.equal(controller.restart(), false);

  controller.resize(600, 900);
  await controller.init();
  assert.equal(view.stats().registerCount, 7);
  assert.equal(view.stats().releaseCount, 0);

  const counts = [15, 3, 6, 7, 5];
  for (let i = 0; i < counts.length; i += 1) {
    const nextN = counts[i];
    // Mutate state differently before each restart.
    controller.pushInput({ type: "focus", focused: true });
    controller.pushInput({ type: "key", code: "KeyW", down: true, repeat: false });
    controller.pushInput({ type: "key", code: "Space", down: true, repeat: false });
    controller.setShowHitboxes(true);
    scheduler.step(i * 1000);
    scheduler.advanceTicks(30);
    if (i % 2 === 1) {
      controller.setPaused(true, "manual");
    }

    assert.equal(controller.setEnemyCount(nextN), true);
    const cancelsBefore = input.stats().cancelCount;
    const pointerResetsBefore = input.stats().resetPointerCount;
    const touchResetsBefore = input.stats().resetTouchesCount;
    const clockResetsBefore = clock.stats().resetCount;

    assert.equal(controller.restart(), true);

    const s = controller.getState();
    assert.equal(s.status, "ready");
    assert.equal(s.phase, "playing");
    assert.equal(s.paused, false);
    assert.equal(s.pauseReason, null);
    assert.equal(s.showHitboxes, false);
    assert.equal(s.configuredEnemyCount, nextN);
    assert.equal(s.remainingEnemies, nextN);
    assert.equal(s.playerHealth, 3);

    // Input and clock reset cleanly.
    assert.ok(input.stats().cancelCount > cancelsBefore);
    assert.ok(input.stats().resetPointerCount > pointerResetsBefore);
    assert.ok(input.stats().resetTouchesCount > touchResetsBefore);
    assert.ok(clock.stats().resetCount > clockResetsBefore);
    assert.deepEqual(input.stats().heldKeys, []);

    // Fresh full-color scene, empty banner, cleared collider overlays, 3 hearts, ship at (0, -0.5).
    const groups = view.groupCalls.at(-1);
    assert.equal(groups[0].grayscale, 0);
    assert.deepEqual(groups[1], { draws: [], grayscale: 0 });
    assert.deepEqual(view.overlayCalls.at(-1)?.overlays, []);

    const heartDraws = groups[0].draws.filter((d) => matchRegion(d.region, ATLAS_CLIPS.heart.frames[0]));
    assert.equal(heartDraws.length, 3);
    const playerDraws = groups[0].draws.filter((d) => matchRegion(d.region, ATLAS_CLIPS.playerSlow.frames[0]));
    assert.equal(playerDraws.length, 1);
    assert.ok(Math.abs(playerDraws[0].transform[2][0] - PLAYER_START_X) <= 1e-12);
    assert.ok(Math.abs(playerDraws[0].transform[2][1] - PLAYER_START_Y) <= 1e-12);

    // GPU image count stays strictly 7 (zero re-uploads / zero releases).
    assert.equal(view.stats().registerCount, 7);
    assert.equal(view.stats().releaseCount, 0);
  }

  // Safe no-op after dispose.
  controller.dispose();
  assert.equal(controller.restart(), false);
  assert.equal(view.stats().releaseCount, 7);

  // Verify ES/EN Restart localization.
  assert.equal(getMessages("en").restartButton, "Restart");
  assert.equal(getMessages("es").restartButton, "Reiniciar");
  assert.notEqual(getMessages("en").statusDefeat, getMessages("es").statusDefeat);
  assert.notEqual(getMessages("en").statusVictory, getMessages("es").statusVictory);
});

test("SW-I4-01 & SW-I4-03 & SW-I4-04: controller end-to-end Defeat grayscale, mid-Defeat pause, and Restart", async () => {
  const view = createFakeView();
  const input = createFakeInput();
  const clock = createFakeTimeStepper();
  const scheduler = createManualScheduler();
  // N=6 roll 1 spawns 6 Enemy 1 ships including x = 0.07 directly above player (x = 0).
  // float = 0.0 forces continuous firing so the player naturally takes 3 hits.
  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => view.view,
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => clock,
    createInput: async () => input,
    loadSheetBytes: async () => createFakeSheetBytes(),
    enemyCount: 6,
    random: createScriptedRandom({ ints: [1], defaultFloat: 0.0 }),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  controller.resize(600, 900);
  await controller.init();
  controller.pushInput({ type: "focus", focused: true });
  scheduler.step(0);

  // Wait until player takes 3 hits (defeat phase).
  for (let i = 0; i < 1200 && controller.getState().phase !== "defeat"; i += 1) {
    scheduler.step((i + 1) * (1000 / 60));
  }
  assert.equal(controller.getState().phase, "defeat");
  assert.equal(controller.getState().playerHealth, 0);

  // Advance until player explosion completes and grayscale is mid-ramp (0 < grayscale < 1).
  let midGray = 0;
  for (let i = 0; i < 120; i += 1) {
    scheduler.advanceTicks(1);
    const g = view.groupCalls.at(-1)?.[0]?.grayscale ?? 0;
    if (g > 0.25 && g < 0.75) {
      midGray = g;
      break;
    }
  }
  assert.ok(midGray > 0.25 && midGray < 0.75, `Expected mid-ramp grayscale, got ${midGray}`);
  const midGroups = view.groupCalls.at(-1);
  assert.equal(midGroups[1].grayscale, 0);
  assert.equal(midGroups[1].draws.length, 2);
  assert.equal(midGroups[1].draws[0].image, view.imageByKey.get("gameover"));
  assert.equal(midGroups[1].draws[1].image, view.imageByKey.get("gameover"));
  const pausedLettersTransform = midGroups[1].draws[1].transform;

  // DEV-2: Pause mid-Defeat freezes grayscale, YOU DIED frames, and growth.
  const stepsBefore = clock.stats().totalSteps;
  controller.pushInput({ type: "key", code: "KeyP", down: true, repeat: false });
  assert.equal(controller.getState().paused, true);
  assert.equal(scheduler.size(), 0);
  scheduler.advanceTicks(180);
  assert.equal(clock.stats().totalSteps, stepsBefore);
  assert.equal(view.groupCalls.at(-1)[0].grayscale, midGray);
  assert.deepEqual(view.groupCalls.at(-1)[1].draws[1].transform, pausedLettersTransform);

  // Resume mid-Defeat and let grayscale finish to 1.
  controller.pushInput({ type: "key", code: "KeyP", down: false, repeat: false });
  controller.pushInput({ type: "key", code: "KeyP", down: true, repeat: false });
  scheduler.advanceTicks(180);
  assert.equal(view.groupCalls.at(-1)[0].grayscale, 1);
  assert.equal(view.groupCalls.at(-1)[1].grayscale, 0);

  // Restart directly from Defeat resets grayscale to 0, clears banner, restores 3 hearts, and reuses 7 textures.
  assert.equal(controller.restart(), true);
  const resetState = controller.getState();
  assert.equal(resetState.phase, "playing");
  assert.equal(resetState.paused, false);
  assert.equal(resetState.playerHealth, 3);
  assert.equal(resetState.remainingEnemies, 6);
  const resetGroups = view.groupCalls.at(-1);
  assert.equal(resetGroups[0].grayscale, 0);
  assert.deepEqual(resetGroups[1], { draws: [], grayscale: 0 });
  assert.equal(view.stats().registerCount, 7);
  assert.equal(view.stats().releaseCount, 0);

  controller.dispose();
});
