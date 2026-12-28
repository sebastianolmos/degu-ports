import assert from "node:assert/strict";
import test from "node:test";
import { ATLAS_CLIPS, SHEET_SPECS } from "../src/atlas.ts";
import { buildBackgroundSprites, createBackgroundState } from "../src/background.ts";
import {
  COLLIDER_OVERLAY_COLOR,
  ENEMY_BULLET_HITBOX_RADIUS,
  ENEMY_HITBOX_RADIUS,
  MAX_COLLIDER_OVERLAYS,
  PLAYER_BULLET_HITBOX_RADIUS,
  PLAYER_HITBOX_RADIUS,
  buildColliderOverlays2d,
  circlesCollideNdc,
} from "../src/collisions.ts";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "../src/config.ts";
import {
  BULLET0_SAVE_ZONE_TIME,
  BULLET0_SPEED,
  BULLET1_SPEED,
  BULLET2_SPEED,
  DEFAULT_ENEMY_COUNT,
  ENEMY0_AMOUNT,
  ENEMY0_POSY,
  ENEMY0_RELOAD_TIME,
  ENEMY0_SPAWN_POSY,
  ENEMY1_AMOUNT,
  ENEMY1_POSY,
  ENEMY1_RELOAD_TIME,
  ENEMY1_SPAWN_POSY,
  ENEMY2_AMOUNT,
  ENEMY2_ANGULAR_SPEED,
  ENEMY2_ELLIPSE_SCALE_X,
  ENEMY2_POSY,
  ENEMY2_RADIUS,
  ENEMY2_RELOAD_TIME,
  ENEMY2_SPAWN_POSY,
  ENEMY_ENABLED_POSY,
  buildEnemyBulletSprites,
  buildEnemySprites,
  createEnemySystemState,
  getTotalRemainingEnemies,
  parseEnemyCount,
  updateEnemies,
  updateEnemyBullets,
} from "../src/enemies.ts";
import { getMessages } from "../src/i18n.ts";
import { bindCanvasInputHost } from "../src/input-host.ts";
import {
  BULLET_SPEED,
  HURTED_TIME,
  NEUTRAL_PLAYER_INPUT,
  buildHeartSprites,
  buildPlayerBulletSprites,
  buildPlayerSprites,
  createPlayerState,
  updatePlayer,
  updatePlayerBullets,
} from "../src/player.ts";
import { ASPECT_SCALE_Y } from "../src/transform.ts";
import { createSpaceWarController } from "../src/view-controller.ts";

const DT = 1 / 60;

function createSeededRandom(seed = 0x13579bdf) {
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
    stats: () => ({ focused, heldKeys: [...heldKeys] }),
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
    dispose() {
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
  const overlayCalls = [];
  return {
    spriteCalls,
    overlayCalls,
    view: {
      resize(w, h) {
        width = w;
        height = h;
      },
      drawableSize: () => [width, height],
      setSceneClip() {},
      registerSpriteImage() {
        return /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ id: nextId++ });
      },
      releaseSpriteImage() {},
      setSpriteGroups(groups) {
        spriteCalls.push(groups.flatMap((group) => group.draws));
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
      if (signal?.aborted) return;
      const list = listeners.get(type) ?? [];
      list.push(listener);
      listeners.set(type, list);
      if (signal) {
        signal.addEventListener(
          "abort",
          () => {
            const current = listeners.get(type);
            if (!current) return;
            listeners.set(
              type,
              current.filter((item) => item !== listener),
            );
          },
          { once: true },
        );
      }
    },
    dispatch(type, event = {}) {
      for (const listener of [...(listeners.get(type) ?? [])]) {
        listener(event);
      }
    },
  };
}

function killAllCurrentWave(state, player, rng) {
  if (state.currentArchetype === 2) {
    state.enemy2CanInteract = true;
    state.enemy2CenterY = ENEMY2_POSY;
    for (const enemy of state.enemies) {
      enemy.x = state.enemy2CenterX + ENEMY2_RADIUS * Math.cos(enemy.theta) * ENEMY2_ELLIPSE_SCALE_X;
      enemy.y = state.enemy2CenterY - ENEMY2_RADIUS * Math.sin(enemy.theta) * ASPECT_SCALE_Y;
    }
  }
  for (const enemy of state.enemies) {
    if (enemy.isExploding) continue;
    enemy.canCollide = true;
    enemy.canInteract = true;
    if (state.currentArchetype !== 2) {
      enemy.y = Math.min(enemy.y, 0.5);
    }
    player.bullets.push({
      id: player.nextBulletId++,
      x: enemy.x,
      y: enemy.y,
      vy: 0,
      canCollide: true,
      toDelete: false,
    });
  }
  // Tick until all explosions (9f @ 12 fps = 45 ticks) complete.
  for (let i = 0; i < 60 && state.enemies.length > 0; i += 1) {
    updateEnemies(state, player, DT, rng);
    updatePlayerBullets(player, DT);
  }
}

test("SW-I3-01: N=3 and N=5 spawn exact single Enemy 1 waves", () => {
  for (const n of [3, 5]) {
    const rng = createScriptedRandom({ ints: [2, 2], defaultFloat: 0.99 });
    const state = createEnemySystemState(n, rng);
    const player = createPlayerState();

    assert.equal(state.currentArchetype, 1);
    assert.equal(state.enemies.length, n);
    assert.equal(state.remainingToSpawn, 0);
    assert.ok(state.enemies.every((e) => e.archetype === 1));

    killAllCurrentWave(state, player, rng);
    assert.equal(state.enemies.length, 0);
    assert.equal(state.remainingToSpawn, 0);
    assert.equal(getTotalRemainingEnemies(state), 0);
  }
});

test("SW-I3-02: COR-01 / DEV-7 — initial N=6 never spawns Enemy 2 and never underflows", () => {
  // Forced rolls 0 (Enemy 0 -> 5 + 1) and 1 (Enemy 1 -> 6) and 2 (clamped to index 1 -> Enemy 1).
  for (const forcedRoll of [0, 1, 2]) {
    const rng = createScriptedRandom({ ints: [forcedRoll], defaultFloat: 0.99 });
    const state = createEnemySystemState(6, rng);
    const player = createPlayerState();
    let totalSpawned = state.enemies.length;

    assert.notEqual(state.currentArchetype, 2);
    assert.ok(state.remainingToSpawn >= 0);

    while (getTotalRemainingEnemies(state) > 0) {
      killAllCurrentWave(state, player, rng);
      assert.ok(state.remainingToSpawn >= 0);
      if (state.enemies.length === 0 && state.remainingToSpawn > 0) {
        updateEnemies(state, player, DT, rng);
        totalSpawned += state.enemies.length;
        assert.ok(state.remainingToSpawn >= 0);
      }
    }
    assert.equal(totalSpawned, 6);
  }

  // 1,000 randomized trials at N=6.
  const rng = createSeededRandom(60606);
  for (let trial = 0; trial < 1000; trial += 1) {
    const state = createEnemySystemState(6, rng);
    assert.ok(state.currentArchetype === 0 || state.currentArchetype === 1);
    assert.ok(state.remainingToSpawn >= 0);
    assert.equal(state.remainingToSpawn + state.enemies.length, 6);
  }
});

test("SW-I3-03: COR-01 / DEV-7 — mid-run remaining === 6 excludes Enemy 2 for N=11, 12, 13", () => {
  const cases = [
    { total: 11, firstRoll: 0, expectedFirstCount: ENEMY0_AMOUNT },
    { total: 12, firstRoll: 1, expectedFirstCount: ENEMY1_AMOUNT },
    { total: 13, firstRoll: 2, expectedFirstCount: ENEMY2_AMOUNT },
  ];

  for (const tc of cases) {
    // Force second roll to try Enemy 2 (2 -> clamped inside eligible [Enemy 0, Enemy 1]).
    const rng = createScriptedRandom({ ints: [tc.firstRoll, 2, 0], defaultFloat: 0.99 });
    const state = createEnemySystemState(tc.total, rng);
    const player = createPlayerState();

    assert.equal(state.enemies.length, tc.expectedFirstCount);
    assert.equal(state.remainingToSpawn, 6);

    killAllCurrentWave(state, player, rng);
    assert.equal(state.enemies.length, 0);
    assert.equal(state.remainingToSpawn, 6);

    // Spawn Wave 2: must NOT pick Enemy 2 (7).
    updateEnemies(state, player, DT, rng);
    assert.ok(state.currentArchetype === 0 || state.currentArchetype === 1);
    assert.ok(state.enemies.length <= 6);
    assert.ok(state.remainingToSpawn >= 0);

    let totalSpawned = tc.expectedFirstCount + state.enemies.length;
    while (getTotalRemainingEnemies(state) > 0) {
      killAllCurrentWave(state, player, rng);
      assert.ok(state.remainingToSpawn >= 0);
      if (state.enemies.length === 0 && state.remainingToSpawn > 0) {
        updateEnemies(state, player, DT, rng);
        totalSpawned += state.enemies.length;
        assert.ok(state.remainingToSpawn >= 0);
      }
    }
    assert.equal(totalSpawned, tc.total);
  }
});

test("SW-I3-04: N=7 produces exact canonical waves across RNG rolls 0, 1, and 2", () => {
  const expectations = [
    { roll: 0, wave1Arch: 0, wave1Count: 5, wave2Arch: 1, wave2Count: 2 },
    { roll: 1, wave1Arch: 1, wave1Count: 6, wave2Arch: 1, wave2Count: 1 },
    { roll: 2, wave1Arch: 2, wave1Count: 7, wave2Arch: null, wave2Count: 0 },
  ];

  for (const exp of expectations) {
    const rng = createScriptedRandom({ ints: [exp.roll], defaultFloat: 0.99 });
    const state = createEnemySystemState(7, rng);
    const player = createPlayerState();

    assert.equal(state.currentArchetype, exp.wave1Arch);
    assert.equal(state.enemies.length, exp.wave1Count);
    assert.equal(state.remainingToSpawn, exp.wave2Count);

    killAllCurrentWave(state, player, rng);
    if (exp.wave2Count > 0) {
      updateEnemies(state, player, DT, rng);
      assert.equal(state.currentArchetype, exp.wave2Arch);
      assert.equal(state.enemies.length, exp.wave2Count);
      assert.equal(state.remainingToSpawn, 0);
      killAllCurrentWave(state, player, rng);
    }
    assert.equal(getTotalRemainingEnemies(state), 0);
  }
});

test("SW-I3-05: DEV-1 — destroying final Enemy 2 wave causes zero division/NaN errors", async () => {
  const rng = createScriptedRandom({ ints: [2], defaultFloat: 0.99 });
  const state = createEnemySystemState(7, rng);
  const player = createPlayerState();

  assert.equal(state.currentArchetype, 2);
  killAllCurrentWave(state, player, rng);
  assert.equal(state.enemies.length, 0);
  assert.equal(state.remainingToSpawn, 0);

  // Advance 10 extra ticks with an empty Enemy 2 wave.
  for (let i = 0; i < 10; i += 1) {
    assert.doesNotThrow(() => updateEnemies(state, player, DT, rng));
    assert.equal(state.enemies.length, 0);
    assert.equal(Number.isNaN(state.enemy2CenterY), false);
    assert.equal(Number.isFinite(state.enemy2CenterY), true);
  }

  // Also verify controller transitions cleanly to interim "victory".
  const view = createFakeView();
  const scheduler = createManualScheduler();
  const ctrlRng = createScriptedRandom({ ints: [2], defaultFloat: 0.99 });
  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => view.view,
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeInput(),
    loadSheetBytes: async () => createFakeSheetBytes(),
    enemyCount: 3,
    random: ctrlRng,
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });
  controller.resize(600, 900);
  await controller.init();
  assert.equal(controller.getState().phase, "playing");
  assert.equal(controller.getState().remainingEnemies, 3);
  controller.dispose();
});

test("SW-I3-06: Enemy 0 descent, y<0.95 activation, 2s diagonal sway, safe-lane sweep, and lone alternation", () => {
  const rng = createScriptedRandom({ ints: [0], defaultFloat: 0.0 });
  const e0State = createEnemySystemState(7, rng);
  assert.equal(e0State.currentArchetype, 0);
  assert.equal(e0State.enemies.length, 5);

  const player = createPlayerState();
  // Verify exact initial X positions and spawn Y.
  for (let i = 0; i < 5; i += 1) {
    const expectedX = -1 + 1 / 5 - 0.05 + i * (2 / 5);
    assert.ok(Math.abs(e0State.enemies[i].x - expectedX) <= 1e-12);
    assert.equal(e0State.enemies[i].y, ENEMY0_SPAWN_POSY);
    assert.equal(e0State.enemies[i].canCollide, false);
  }

  // Advance until descent crosses y < 0.95 (activation).
  while (e0State.enemies[0].y >= ENEMY_ENABLED_POSY) {
    assert.equal(e0State.enemies[0].canCollide, false);
    updateEnemies(e0State, player, DT, rng);
  }
  assert.equal(e0State.enemies[0].canCollide, true);

  // Advance until all Enemy 0s reach ENEMY0_POSY (0.8) and enter active sway.
  for (let i = 0; i < 300 && !e0State.enemies[0].canInteract; i += 1) {
    updateEnemies(e0State, player, DT, rng);
  }
  assert.equal(e0State.enemies[0].canInteract, true);
  assert.ok(Math.abs(e0State.enemies[0].y - ENEMY0_POSY) <= 0.01);

  // Measure active diagonal sway over 1 tick (18 px/s in both X and Y).
  e0State.enemy0Timer = 0;
  e0State.enemy0GoForward = true;
  e0State.bullets = [];
  const x0 = e0State.enemies[0].x;
  const y0 = e0State.enemies[0].y;
  updateEnemies(e0State, player, DT, rng);
  assert.ok(Math.abs((e0State.enemies[0].x - x0) * 300 / DT - 18) <= 1e-5);
  assert.ok(Math.abs((e0State.enemies[0].y - y0) * 450 / DT - 18) <= 1e-5);

  // Active volley: all except enemy0SavedIndex fire after ENEMY0_RELOAD_TIME.
  e0State.enemy0SavedIndex = 2;
  e0State.bullets = [];
  for (const e of e0State.enemies) {
    e.reloadTimer = ENEMY0_RELOAD_TIME + 0.01;
  }
  updateEnemies(e0State, player, DT, rng);
  assert.equal(e0State.bullets.length, 4);
  assert.ok(e0State.bullets.every((b) => Math.abs(b.vy + BULLET0_SPEED) <= 1e-12));

  // Verify safe-lane sweep direction bounces at edges (0->1->2->3->4->3).
  e0State.enemy0SavedIndex = 0;
  e0State.enemy0SavedIncrease = 1;
  const visited = [0];
  for (let step = 0; step < 5; step += 1) {
    e0State.enemy0Timer = BULLET0_SAVE_ZONE_TIME + 0.01;
    updateEnemies(e0State, player, DT, rng);
    visited.push(e0State.enemy0SavedIndex);
  }
  assert.deepEqual(visited, [0, 1, 2, 3, 4, 3]);

  // Lone remaining Enemy 0 alternates 0 <-> 1 every 2 s.
  e0State.enemies = [e0State.enemies[0]];
  e0State.enemy0SavedIndex = 0;
  e0State.enemy0Timer = BULLET0_SAVE_ZONE_TIME + 0.01;
  updateEnemies(e0State, player, DT, rng);
  assert.equal(e0State.enemy0SavedIndex, 1);
  e0State.enemy0Timer = BULLET0_SAVE_ZONE_TIME + 0.01;
  updateEnemies(e0State, player, DT, rng);
  assert.equal(e0State.enemy0SavedIndex, 0);
});

test("SW-I3-07: Enemy 1 descent, clockwise rectangle patrol (2/6 x 0.6*2/6), and 1.0s probabilistic fire", () => {
  const rngFire = createScriptedRandom({ ints: [1], floats: [0.5], defaultFloat: 0.5 });
  const state = createEnemySystemState(6, rngFire);
  const player = createPlayerState();

  assert.equal(state.currentArchetype, 1);
  assert.equal(state.enemies.length, 6);
  assert.equal(state.enemies[0].y, ENEMY1_SPAWN_POSY);

  // Descend until active patrol starts at ENEMY1_POSY (0.7).
  for (let i = 0; i < 400 && !state.enemies[0].canInteract; i += 1) {
    updateEnemies(state, player, DT, rngFire);
  }
  assert.equal(state.enemies[0].canInteract, true);
  assert.ok(Math.abs(state.enemies[0].y - ENEMY1_POSY) <= 0.01);
  assert.equal(state.enemies[0].dirX, 1);
  assert.equal(state.enemies[0].dirY, 0);

  // Verify fixed rectangle target offset uses ENEMY1_AMOUNT (6) even for N=3 waves.
  const smallState = createEnemySystemState(3, createScriptedRandom({ ints: [1], defaultFloat: 0.99 }));
  for (let i = 0; i < 400 && !smallState.enemies[0].canInteract; i += 1) {
    updateEnemies(smallState, player, DT, rngFire);
  }
  assert.ok(Math.abs((smallState.enemies[0].targetX - smallState.enemies[0].x) - 2 / ENEMY1_AMOUNT) <= 1e-6);

  // Advance through right edge -> switches clockwise to Down (0, -1).
  for (let i = 0; i < 260 && state.enemies[0].dirX === 1; i += 1) {
    updateEnemies(state, player, DT, rngFire);
  }
  assert.equal(state.enemies[0].dirX, 0);
  assert.equal(state.enemies[0].dirY, -1);

  // Verify probabilistic fire: 0.5 fires at BULLET1_SPEED, 0.5001 holds.
  state.bullets = [];
  for (const e of state.enemies) {
    e.reloadTimer = ENEMY1_RELOAD_TIME + 0.01;
  }
  updateEnemies(state, player, DT, createScriptedRandom({ defaultFloat: 0.5 }));
  assert.equal(state.bullets.length, 6);
  assert.ok(state.bullets.every((b) => Math.abs(b.vy + BULLET1_SPEED) <= 1e-12));

  state.bullets = [];
  for (const e of state.enemies) {
    e.reloadTimer = ENEMY1_RELOAD_TIME + 0.01;
  }
  updateEnemies(state, player, DT, createScriptedRandom({ defaultFloat: 0.5001 }));
  assert.equal(state.bullets.length, 0);
});

test("SW-I3-08: Enemy 2 center descent, elliptical orbit, 1.4/k angular acceleration, and 0.7s fire", () => {
  const rng = createScriptedRandom({ ints: [2], defaultFloat: 0.99 });
  const state = createEnemySystemState(7, rng);
  const player = createPlayerState();

  assert.equal(state.currentArchetype, 2);
  assert.equal(state.enemies.length, ENEMY2_AMOUNT);
  assert.equal(state.enemy2CenterY, ENEMY2_SPAWN_POSY);

  // Descend center to ENEMY2_POSY (0.7).
  for (let i = 0; i < 500 && !state.enemy2CanInteract; i += 1) {
    updateEnemies(state, player, DT, rng);
  }
  assert.equal(state.enemy2CanInteract, true);
  assert.ok(Math.abs(state.enemy2CenterY - ENEMY2_POSY) <= 0.01);

  // Verify angular speed at 7 enemies is 0.2 rad/s and semi-axes match 0.875 x 0.2333.
  const thetaBefore7 = state.enemies[0].theta;
  updateEnemies(state, player, DT, rng);
  const dTheta7 = state.enemies[0].theta - thetaBefore7;
  assert.ok(Math.abs(dTheta7 / DT - ENEMY2_ANGULAR_SPEED) <= 1e-9);

  const rx = ENEMY2_RADIUS * ENEMY2_ELLIPSE_SCALE_X;
  const ry = ENEMY2_RADIUS * ASPECT_SCALE_Y;
  assert.ok(Math.abs(rx - 0.875) <= 1e-12);
  assert.ok(Math.abs(ry - 0.35 * (2 / 3)) <= 1e-12);

  // Reduce to 1 enemy -> angular speed scales 7x (1.4 rad/s).
  state.enemies = [state.enemies[0]];
  const thetaBefore1 = state.enemies[0].theta;
  updateEnemies(state, player, DT, rng);
  const dTheta1 = state.enemies[0].theta - thetaBefore1;
  assert.ok(Math.abs(dTheta1 / DT - ENEMY2_ANGULAR_SPEED * ENEMY2_AMOUNT) <= 1e-9);

  // Verify probabilistic fire at ENEMY2_RELOAD_TIME (0.3 fires, 0.3001 holds).
  state.bullets = [];
  state.enemies[0].reloadTimer = ENEMY2_RELOAD_TIME + 0.01;
  updateEnemies(state, player, DT, createScriptedRandom({ defaultFloat: 0.3 }));
  assert.equal(state.bullets.length, 1);
  assert.ok(Math.abs(state.bullets[0].vy + BULLET2_SPEED) <= 1e-12);

  state.bullets = [];
  state.enemies[0].reloadTimer = ENEMY2_RELOAD_TIME + 0.01;
  updateEnemies(state, player, DT, createScriptedRandom({ defaultFloat: 0.3001 }));
  assert.equal(state.bullets.length, 0);
});

test("SW-I3-09: aspect-corrected collisions, explosions, hurt i-frames, heart loss, and layer order", () => {
  // Exact X and Y tangent vs just outside for player (0.08) + enemy bullet (0.02) = 0.10 NDC X / (0.10 / 1.5) NDC Y.
  const sumPE = PLAYER_HITBOX_RADIUS + ENEMY_BULLET_HITBOX_RADIUS;
  assert.equal(circlesCollideNdc({ x: 0, y: 0, radius: PLAYER_HITBOX_RADIUS }, { x: sumPE, y: 0, radius: ENEMY_BULLET_HITBOX_RADIUS }), true);
  assert.equal(circlesCollideNdc({ x: 0, y: 0, radius: PLAYER_HITBOX_RADIUS }, { x: sumPE + 1e-4, y: 0, radius: ENEMY_BULLET_HITBOX_RADIUS }), false);
  assert.equal(circlesCollideNdc({ x: 0, y: 0, radius: PLAYER_HITBOX_RADIUS }, { x: 0, y: sumPE / 1.5, radius: ENEMY_BULLET_HITBOX_RADIUS }), true);
  assert.equal(circlesCollideNdc({ x: 0, y: 0, radius: PLAYER_HITBOX_RADIUS }, { x: 0, y: sumPE / 1.5 + 1e-4, radius: ENEMY_BULLET_HITBOX_RADIUS }), false);

  // Player bullet (0.03) + enemy (0.08) = 0.11.
  const sumBE = ENEMY_HITBOX_RADIUS + PLAYER_BULLET_HITBOX_RADIUS;
  assert.equal(circlesCollideNdc({ x: 0, y: 0, radius: ENEMY_HITBOX_RADIUS }, { x: sumBE, y: 0, radius: PLAYER_BULLET_HITBOX_RADIUS }), true);
  assert.equal(circlesCollideNdc({ x: 0, y: 0, radius: ENEMY_HITBOX_RADIUS }, { x: sumBE + 1e-4, y: 0, radius: PLAYER_BULLET_HITBOX_RADIUS }), false);

  // Ship-over-enemy deals zero damage to both.
  const rng = createScriptedRandom({ ints: [1], defaultFloat: 0.99 });
  const state = createEnemySystemState(3, rng);
  const player = createPlayerState();
  state.enemies[0].x = player.x;
  state.enemies[0].y = player.y;
  state.enemies[0].canInteract = true;
  state.enemies[0].canCollide = true;
  updateEnemies(state, player, DT, rng);
  updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, state.bullets);
  assert.equal(player.health, 3);
  assert.equal(player.hearts, 3);
  assert.equal(state.enemies[0].health, 1);

  // Player bullet hits enemy -> bullet pruned same step, enemy plays 9f explosion (45 ticks).
  player.bullets.push({
    id: 0,
    x: state.enemies[0].x,
    y: state.enemies[0].y,
    vy: BULLET_SPEED,
    canCollide: true,
    toDelete: false,
  });
  updateEnemies(state, player, DT, rng);
  assert.equal(state.enemies[0].isExploding, true);
  assert.equal(state.enemies[0].canCollide, false);
  assert.equal(state.enemies[0].animKey, "explode");
  assert.equal(player.bullets[0].toDelete, true);
  updatePlayerBullets(player, DT);
  assert.equal(player.bullets.length, 0);

  // Enemy bullet hits player -> bullet explodes (6f @ 12 fps = 30 ticks), rightmost heart removed, 1.5s hurt blink.
  const eBullet = {
    id: 99,
    archetype: 1,
    x: player.x,
    y: player.y,
    vy: -BULLET1_SPEED,
    canCollide: true,
    isExploding: false,
    animKey: "shooted",
    animation: { frameCount: 1, fps: 1, loop: true, position: 0, isFinished: false },
  };
  state.bullets = [eBullet];
  updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, state.bullets);
  assert.equal(player.health, 2);
  assert.equal(player.hearts, 2);
  assert.equal(player.isHurted, true);
  assert.equal(player.animKey, "hurt");
  assert.equal(eBullet.isExploding, true);
  assert.equal(eBullet.canCollide, false);
  assert.equal(eBullet.vy, 0);

  // Bullet explosion completes in 30 ticks.
  for (let i = 0; i < 30; i += 1) {
    updateEnemyBullets(state, DT);
  }
  assert.equal(state.bullets.length, 0);

  // Second hit inside 1.5 s invulnerability window is ignored.
  const ignoredBullet = {
    id: 100,
    archetype: 1,
    x: player.x,
    y: player.y,
    vy: -BULLET1_SPEED,
    canCollide: true,
    isExploding: false,
    animKey: "shooted",
    animation: { frameCount: 1, fps: 1, loop: true, position: 0, isFinished: false },
  };
  state.bullets = [ignoredBullet];
  updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, state.bullets);
  assert.equal(player.health, 2);
  assert.equal(ignoredBullet.isExploding, false);

  // Wait past HURTED_TIME (1.5 s -> 92 ticks) -> returns to "slow" and takes 2nd & 3rd hits.
  state.bullets = [];
  for (let i = 0; i < Math.ceil(HURTED_TIME / DT) + 2; i += 1) {
    updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, state.bullets);
  }
  assert.equal(player.isHurted, false);
  assert.equal(player.animKey, "slow");

  state.bullets = [{ ...ignoredBullet, id: 101 }];
  updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, state.bullets);
  assert.equal(player.health, 1);
  assert.equal(player.hearts, 1);

  state.bullets = [];
  for (let i = 0; i < Math.ceil(HURTED_TIME / DT) + 2; i += 1) {
    updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, state.bullets);
  }
  state.bullets = [{ ...ignoredBullet, id: 102 }];
  updatePlayer(player, NEUTRAL_PLAYER_INPUT, DT, state.bullets);
  assert.equal(player.health, 0);
  assert.equal(player.hearts, 0);
  assert.equal(player.canCollide, false);
  assert.equal(player.isExploding, true);

  // Strict layer order: Nebulae -> Stars -> Planets -> Enemy_Bullets -> Enemies -> Player -> Player_Bullets -> Hearts.
  const images = {
    nebulae: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "nebulae" }),
    stars: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "stars" }),
    planets: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "planets" }),
    enemies: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "enemies" }),
    player: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "player" }),
    gameover: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "gameover" }),
    win: /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ k: "win" }),
  };
  const world = [
    [1, 0],
    [0, 1],
    [0, 0],
  ];
  const orderPlayer = createPlayerState();
  orderPlayer.bullets.push({ id: 0, x: 0, y: 0, vy: BULLET_SPEED, canCollide: true, toDelete: false });
  const orderEnemies = createEnemySystemState(3, createScriptedRandom({ ints: [1], defaultFloat: 0.99 }));
  orderEnemies.bullets.push({ ...ignoredBullet, id: 103 });
  const draws = [
    ...buildBackgroundSprites(createBackgroundState(createSeededRandom(1)), images, world),
    ...buildEnemyBulletSprites(orderEnemies, images, world),
    ...buildEnemySprites(orderEnemies, images, world),
    ...buildPlayerSprites(orderPlayer, images, world),
    ...buildPlayerBulletSprites(orderPlayer, images, world),
    ...buildHeartSprites(orderPlayer, images, world),
  ];
  assert.equal(draws.at(-1)?.region, ATLAS_CLIPS.heart.frames[0]);
  assert.equal(draws.at(-4)?.region, ATLAS_CLIPS.playerBullet.frames[0]);
  assert.equal(draws.at(-5)?.region, ATLAS_CLIPS.playerSlow.frames[0]);
  assert.equal(draws.at(-6)?.region, ATLAS_CLIPS.enemy1.flying.frames[0]);
  assert.equal(draws.at(-9)?.region, ATLAS_CLIPS.enemy1.bullet.frames[0]);
});

test("SW-I3-10: Tab & DOM hitboxes toggle, DEV-6 active-only overlays, cap <= 256, and Esc -> Tab freedom", async () => {
  // Pure DEV-6 filter + 256 cap check.
  const capPlayer = createPlayerState();
  for (let i = 0; i < 300; i += 1) {
    capPlayer.bullets.push({ id: i, x: 0, y: 0, vy: 0, canCollide: true, toDelete: false });
  }
  const capEnemies = createEnemySystemState(3, createScriptedRandom({ ints: [1] }));
  const capped = buildColliderOverlays2d(capPlayer, capEnemies);
  assert.equal(capped.length, MAX_COLLIDER_OVERLAYS);
  assert.ok(capped.every((o) => o.shape === "circle" && o.color === COLLIDER_OVERLAY_COLOR));

  const view = createFakeView();
  const input = createFakeInput();
  const scheduler = createManualScheduler();
  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => view.view,
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => input,
    loadSheetBytes: async () => createFakeSheetBytes(),
    enemyCount: 3,
    random: createScriptedRandom({ ints: [1], defaultFloat: 0.99 }),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  const canvasTarget = createMockEventTarget();
  const docTarget = createMockEventTarget();
  const winTarget = createMockEventTarget();
  let activeElement = null;
  const canvas = Object.assign(canvasTarget, {
    focus() {
      activeElement = canvas;
      canvasTarget.dispatch("focus");
    },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 900 }),
  });
  const doc = Object.defineProperties(docTarget, {
    hidden: { get: () => false },
    hasFocus: { value: () => true },
    activeElement: { get: () => activeElement },
  });
  const win = Object.assign(winTarget, { devicePixelRatio: 1 });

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
    shouldCaptureTab: () => {
      const s = controller.getState();
      return s.status === "ready" && !s.paused && s.phase === "playing";
    },
    onEscapeFocusExit: () => {
      activeElement = null;
    },
    doc: /** @type {Document} */ (doc),
    win: /** @type {Window} */ (win),
  });

  host.syncSize();
  await controller.init();
  host.focusCanvas();

  // Initially hitboxes are off (empty overlay list).
  assert.equal(controller.getState().showHitboxes, false);
  assert.deepEqual(view.overlayCalls.at(-1)?.overlays, []);

  // Active focused Tab toggles hitboxes ON and calls preventDefault.
  let tabPrevented = false;
  canvasTarget.dispatch("keydown", {
    code: "Tab",
    repeat: false,
    isComposing: false,
    preventDefault() {
      tabPrevented = true;
    },
  });
  assert.equal(tabPrevented, true);
  assert.equal(controller.getState().showHitboxes, true);
  // Enemies are still above y=0.95 at spawn, so DEV-6 shows ONLY the player circle (radius 24).
  const initialOverlays = view.overlayCalls.at(-1)?.overlays ?? [];
  assert.equal(initialOverlays.length, 1);
  assert.deepEqual(initialOverlays[0], {
    shape: "circle",
    center: [0, -225],
    radius: 24,
    color: [0, 1, 0, 0.4],
  });

  // Release Tab, then press Tab again -> toggles OFF.
  canvasTarget.dispatch("keyup", { code: "Tab", repeat: false, isComposing: false, preventDefault() {} });
  assert.equal(input.stats().heldKeys.includes("Tab"), false);
  canvasTarget.dispatch("keydown", { code: "Tab", repeat: false, isComposing: false, preventDefault() {} });
  assert.equal(controller.getState().showHitboxes, false);
  assert.deepEqual(view.overlayCalls.at(-1)?.overlays, []);

  // DOM button toggle works even while paused.
  controller.setPaused(true, "manual");
  controller.toggleHitboxes();
  assert.equal(controller.getState().showHitboxes, true);
  assert.equal((view.overlayCalls.at(-1)?.overlays ?? []).length, 1);

  // While paused, Tab does NOT preventDefault and does NOT toggle hitboxes.
  let pausedTabPrevented = false;
  canvasTarget.dispatch("keydown", {
    code: "Tab",
    repeat: false,
    isComposing: false,
    preventDefault() {
      pausedTabPrevented = true;
    },
  });
  assert.equal(pausedTabPrevented, false);
  assert.equal(controller.getState().showHitboxes, true);

  // Resume, press Esc -> exits focus; Tab stays free.
  controller.setPaused(false);
  host.focusCanvas();
  canvasTarget.dispatch("keydown", { code: "Escape", repeat: false, isComposing: false, preventDefault() {} });
  let afterEscTabPrevented = false;
  canvasTarget.dispatch("keydown", {
    code: "Tab",
    repeat: false,
    isComposing: false,
    preventDefault() {
      afterEscTabPrevented = true;
    },
  });
  assert.equal(afterEscTabPrevented, false);

  host.dispose();
  controller.dispose();
});

test("SW-I3-11: DEV-7 — enemy count N validation (1..99, default 15, preset 3) and ES/EN parity", async () => {
  assert.equal(DEFAULT_ENEMY_COUNT, 15);
  for (const valid of [1, 3, 5, 6, 7, 15, 99, "3", " 42 "]) {
    const parsed = parseEnemyCount(valid);
    assert.ok(parsed !== null && parsed >= 1 && parsed <= 99);
  }
  for (const invalid of [0, -4, 100, 1.5, Number.NaN, "", "0", "-1", "100", "3px", "abc"]) {
    assert.equal(parseEnemyCount(invalid), null);
  }

  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => createFakeView().view,
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeInput(),
    loadSheetBytes: async () => createFakeSheetBytes(),
    random: createScriptedRandom({ ints: [1] }),
    scheduleFrame: () => 1,
    cancelFrame: () => {},
  });

  assert.equal(controller.getState().configuredEnemyCount, 15);
  assert.equal(controller.setEnemyCount("0"), false);
  assert.equal(controller.setEnemyCount("abc"), false);
  assert.equal(controller.getState().configuredEnemyCount, 15);

  assert.equal(controller.setEnemyCount(3), true);
  assert.equal(controller.getState().configuredEnemyCount, 3);
  controller.resize(600, 900);
  await controller.init();
  assert.equal(controller.getState().remainingEnemies, 3);

  // Invalid update during active play does not disrupt state.
  assert.equal(controller.setEnemyCount(100), false);
  assert.equal(controller.getState().configuredEnemyCount, 3);
  assert.equal(controller.getState().remainingEnemies, 3);

  controller.dispose();

  // Verify ES/EN labels exist for new I3 controls.
  assert.notEqual(getMessages("en").hitboxesOff, getMessages("es").hitboxesOff);
  assert.notEqual(getMessages("en").enemyCountLabel, getMessages("es").enemyCountLabel);
});
