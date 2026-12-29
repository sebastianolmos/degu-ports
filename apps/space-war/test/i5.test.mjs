import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import { DeguError } from "@degu-gfx/core";
import { ATLAS_CLIPS, SHEET_SPECS } from "../src/atlas.ts";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "../src/config.ts";
import {
  SPACE_WAR_GAMEPAD_CONFIG,
  detectDefaultTouchControls,
} from "../src/gamepad.ts";
import { getMessages } from "../src/i18n.ts";
import { bindCanvasInputHost } from "../src/input-host.ts";
import {
  HEART1_POS_X,
  HEARTS_POS_Y,
  PLAYER_START_X,
  PLAYER_START_Y,
  combinePlayerInput,
  createPlayerState,
  updatePlayer,
} from "../src/player.ts";
import { createSpaceWarController } from "../src/view-controller.ts";

const DT = 1 / 60;
const appDir = resolve(import.meta.dirname, "..");

function createFakeSheetBytes() {
  return Object.fromEntries(
    SHEET_SPECS.map((spec, idx) => [spec.key, new Uint8Array([idx + 1])]),
  );
}

function createScriptedRandom({ ints = [], floats = [], defaultInt = 1, defaultFloat = 0.99 } = {}) {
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

function createFakeCamera() {
  let frameCount = 0;
  let disposedCount = 0;
  return {
    stats: () => ({ frameCount, disposedCount }),
    camera: {
      frame([w, h]) {
        if (w <= 0 || h <= 0) return undefined;
        frameCount += 1;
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
  let disposeCount = 0;
  const FIXED_SECONDS = 1 / 60;
  const MAX_ELAPSED = 0.1;
  return {
    stats: () => ({ disposeCount }),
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
    dispose() {
      disposeCount += 1;
    },
  };
}

/** Faithful JS mirror of DEGU docs/api/contract.md §9 TouchInput (Node fetch cannot load file:// .wasm). */
function createFakeTouchInput() {
  let focused = false;
  let disposed = false;
  const heldKeys = new Set();
  const keyChanges = [];
  const contacts = new Map();
  let touchChanges = [];
  let disposeCount = 0;

  function cancelAllContacts() {
    for (const id of [...contacts.keys()].sort((a, b) => a - b)) {
      contacts.delete(id);
      touchChanges.push({ type: "cancel", id });
    }
  }

  return {
    stats: () => ({ focused, heldKeys: [...heldKeys], contactCount: contacts.size, disposeCount }),
    push(event) {
      if (disposed) return false;
      if (event.type === "focus") {
        if (focused === event.focused) return false;
        focused = event.focused;
        heldKeys.clear();
        keyChanges.push(event);
        if (!focused) cancelAllContacts();
        return true;
      }
      if (event.type === "cancel") {
        heldKeys.clear();
        keyChanges.push(event);
        cancelAllContacts();
        return true;
      }
      if (event.type === "key") {
        if (!focused || event.repeat) return false;
        if (event.down) {
          if (heldKeys.has(event.code)) return false;
          heldKeys.add(event.code);
          keyChanges.push(event);
          return true;
        }
        if (!heldKeys.delete(event.code)) return false;
        keyChanges.push(event);
        return true;
      }
      return false;
    },
    resetPointer() {
      if (disposed) return false;
      const hadContacts = contacts.size > 0;
      const keptTerminals = touchChanges.filter((ev) => ev.type === "end" || ev.type === "cancel");
      const activeIds = [...contacts.keys()].sort((a, b) => a - b);
      contacts.clear();
      touchChanges = [
        ...keptTerminals,
        ...activeIds.map((id) => ({ type: "cancel", id })),
      ];
      return hadContacts || touchChanges.length > 0;
    },
    read() {
      const drained = keyChanges.splice(0, keyChanges.length);
      return {
        focused,
        heldKeys: [...heldKeys],
        position: undefined,
        primaryDown: false,
        changes: drained,
      };
    },
    canvasPosition(client, metrics) {
      if (disposed) return undefined;
      const [cx, cy] = client;
      const [ox, oy] = metrics.origin;
      const [cw, ch] = metrics.cssSize;
      const [dw, dh] = metrics.drawableSize;
      if (
        !Number.isFinite(cx) || !Number.isFinite(cy) ||
        !Number.isFinite(ox) || !Number.isFinite(oy) ||
        !Number.isFinite(cw) || !Number.isFinite(ch) || cw <= 0 || ch <= 0 ||
        !Number.isFinite(dw) || !Number.isFinite(dh) || dw <= 0 || dh <= 0
      ) {
        return undefined;
      }
      return [((cx - ox) / cw) * dw, ((cy - oy) / ch) * dh];
    },
    pushTouch(event) {
      if (disposed || !focused) return false;
      if (!Number.isInteger(event.id) || event.id < -2147483648 || event.id > 2147483647) {
        return false;
      }
      if (event.type === "start") {
        const [x, y] = event.position;
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        if (contacts.has(event.id)) return false;
        contacts.set(event.id, [x, y]);
        touchChanges.push(event);
        return true;
      }
      if (event.type === "move") {
        const [x, y] = event.position;
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        const prev = contacts.get(event.id);
        if (!prev) return false;
        if (prev[0] === x && prev[1] === y) return false;
        contacts.set(event.id, [x, y]);
        touchChanges.push(event);
        return true;
      }
      if (event.type === "end" || event.type === "cancel") {
        if (!contacts.delete(event.id)) return false;
        touchChanges.push(event);
        return true;
      }
      return false;
    },
    readTouches() {
      const activeContacts = [...contacts.entries()]
        .sort(([a], [b]) => a - b)
        .map(([id, position]) => ({ id, position }));
      const drained = touchChanges.splice(0, touchChanges.length);
      return { contacts: activeContacts, changes: drained };
    },
    resetTouches() {
      if (disposed) return false;
      const hadContacts = contacts.size > 0;
      const keptTerminals = touchChanges.filter((ev) => ev.type === "end" || ev.type === "cancel");
      const activeIds = [...contacts.keys()].sort((a, b) => a - b);
      contacts.clear();
      touchChanges = [
        ...keptTerminals,
        ...activeIds.map((id) => ({ type: "cancel", id })),
      ];
      return hadContacts || touchChanges.length > 0;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeCount += 1;
      heldKeys.clear();
      contacts.clear();
      keyChanges.length = 0;
      touchChanges.length = 0;
    },
  };
}

function createManualScheduler() {
  let nextId = 1;
  const pending = new Map();
  let currentMs = 0;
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

/** Faithful JS mirror of DEGU 025 VirtualGamepad contract (docs/api/contract.md §9). */
function createVirtualGamepadViewMock({ onResize, onDraw } = {}) {
  let width = 0;
  let height = 0;
  let nextId = 1;
  let registerCount = 0;
  let releaseCount = 0;
  let disposeCount = 0;
  let config = null;
  let visible = false;
  let joystickOwner = null;
  let buttonOwner = null;
  let direction = [0, 0];
  let buttonDown = false;
  const configCalls = [];
  const visibleCalls = [];
  const groupCalls = [];

  function neutralize() {
    joystickOwner = null;
    buttonOwner = null;
    direction = [0, 0];
    buttonDown = false;
  }

  function toBoard(pos) {
    if (!config || width <= 0 || height <= 0) return null;
    const scale = Math.min(width / config.boardSize[0], height / config.boardSize[1]);
    const originX = (width - config.boardSize[0] * scale) * 0.5;
    const originY = (height - config.boardSize[1] * scale) * 0.5;
    return [(pos[0] - originX) / scale, (pos[1] - originY) / scale];
  }

  function updateJoystick(boardPos) {
    const dx = boardPos[0] - config.joystickCenter[0];
    const dy = boardPos[1] - config.joystickCenter[1];
    const dist = Math.hypot(dx, dy);
    if (dist <= config.deadZone) {
      direction = [0, 0];
      return;
    }
    const clamped = Math.min(1, (dist - config.deadZone) / (config.joystickRadius - config.deadZone));
    direction = [(dx / dist) * clamped, (-dy / dist) * clamped];
  }

  return {
    configCalls,
    visibleCalls,
    groupCalls,
    stats: () => ({ registerCount, releaseCount, disposeCount, config, visible, joystickOwner, buttonOwner, direction, buttonDown }),
    view: {
      resize(w, h) {
        onResize?.(w, h);
        width = w;
        height = h;
        if (w <= 0 || h <= 0) neutralize();
      },
      drawableSize: () => [width, height],
      setSceneClip() {},
      registerSpriteImage() {
        registerCount += 1;
        return /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ id: nextId++ });
      },
      releaseSpriteImage() {
        releaseCount += 1;
      },
      setSpriteGroups(groups) {
        groupCalls.push(groups);
      },
      setColliderOverlays2d() {},
      setVirtualGamepad(nextConfig) {
        configCalls.push(nextConfig);
        config = nextConfig;
        if (nextConfig) {
          visible = true;
        } else {
          visible = false;
        }
        neutralize();
      },
      setVirtualGamepadVisible(nextVisible) {
        visibleCalls.push(nextVisible);
        visible = nextVisible;
        if (!nextVisible) neutralize();
      },
      updateVirtualGamepad(changes) {
        if (!config || !visible || width <= 0 || height <= 0) {
          neutralize();
          return { direction: [0, 0], buttonDown: false };
        }
        for (const ev of changes) {
          if (ev.type === "start") {
            const p = toBoard(ev.position);
            if (!p) continue;
            if (
              joystickOwner === null &&
              Math.hypot(p[0] - config.joystickCenter[0], p[1] - config.joystickCenter[1]) <=
                config.joystickRadius
            ) {
              joystickOwner = ev.id;
              updateJoystick(p);
            } else if (
              buttonOwner === null &&
              Math.hypot(p[0] - config.buttonCenter[0], p[1] - config.buttonCenter[1]) <=
                config.buttonRadius
            ) {
              buttonOwner = ev.id;
              buttonDown = true;
            }
          } else if (ev.type === "move") {
            if (ev.id === joystickOwner) {
              const p = toBoard(ev.position);
              if (p) updateJoystick(p);
            }
          } else if (ev.type === "end" || ev.type === "cancel") {
            if (ev.id === joystickOwner) {
              joystickOwner = null;
              direction = [0, 0];
            }
            if (ev.id === buttonOwner) {
              buttonOwner = null;
              buttonDown = false;
            }
          }
        }
        return { direction: [direction[0], direction[1]], buttonDown };
      },
      draw() {
        onDraw?.();
      },
      dispose() {
        disposeCount += 1;
      },
    },
  };
}

function createTrackingEventTarget() {
  const listeners = new Map();
  let activeCount = 0;
  return {
    activeCount: () => activeCount,
    addEventListener(name, handler, options = {}) {
      const signal = options.signal;
      if (signal?.aborted) return;
      if (!listeners.has(name)) listeners.set(name, new Set());
      const entry = { handler, once: Boolean(options.once) };
      listeners.get(name).add(entry);
      activeCount += 1;
      if (signal) {
        signal.addEventListener(
          "abort",
          () => {
            if (listeners.get(name)?.delete(entry)) {
              activeCount -= 1;
            }
          },
          { once: true },
        );
      }
    },
    removeEventListener(name, handler) {
      const set = listeners.get(name);
      if (!set) return;
      for (const entry of set) {
        if (entry.handler === handler) {
          set.delete(entry);
          activeCount -= 1;
          break;
        }
      }
    },
    dispatch(name, event = {}) {
      const set = listeners.get(name);
      if (!set) return;
      for (const entry of [...set]) {
        if (entry.once) {
          set.delete(entry);
          activeCount -= 1;
        }
        entry.handler(event);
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

test("SW-I5-01: SPACE_WAR_GAMEPAD_CONFIG satisfies DEGU 025 invariants and DEV-9 heart clearance", () => {
  const cfg = SPACE_WAR_GAMEPAD_CONFIG;
  assert.deepEqual(cfg.boardSize, [LOGICAL_WIDTH, LOGICAL_HEIGHT]);
  assert.ok(cfg.knobRadius > 0 && cfg.knobRadius < cfg.joystickRadius);
  assert.ok(cfg.deadZone >= 0 && cfg.deadZone < cfg.joystickRadius);
  assert.ok(cfg.buttonRadius > 0);

  // Both initial zones strictly inside [0..600] x [0..900].
  assert.ok(cfg.joystickCenter[0] - cfg.joystickRadius >= 0);
  assert.ok(cfg.joystickCenter[0] + cfg.joystickRadius <= cfg.boardSize[0]);
  assert.ok(cfg.joystickCenter[1] - cfg.joystickRadius >= 0);
  assert.ok(cfg.joystickCenter[1] + cfg.joystickRadius <= cfg.boardSize[1]);
  assert.ok(cfg.buttonCenter[0] - cfg.buttonRadius >= 0);
  assert.ok(cfg.buttonCenter[0] + cfg.buttonRadius <= cfg.boardSize[0]);
  assert.ok(cfg.buttonCenter[1] - cfg.buttonRadius >= 0);
  assert.ok(cfg.buttonCenter[1] + cfg.buttonRadius <= cfg.boardSize[1]);

  // Disjoint initial zones.
  const centerDist = Math.hypot(
    cfg.buttonCenter[0] - cfg.joystickCenter[0],
    cfg.buttonCenter[1] - cfg.joystickCenter[1],
  );
  assert.ok(centerDist > cfg.joystickRadius + cfg.buttonRadius);

  // All linear RGBA palette entries in [0, 1] and translucent.
  for (const [name, rgba] of Object.entries(cfg.palette)) {
    assert.equal(rgba.length, 4, `${name} must have 4 channels`);
    for (const c of rgba) {
      assert.ok(Number.isFinite(c) && c >= 0 && c <= 1, `${name} channel out of [0,1]: ${c}`);
    }
    assert.ok(rgba[3] > 0 && rgba[3] < 1, `${name} should remain translucent`);
  }

  // DEV-9 clearance: bottom-left hearts are at NDC (-0.9, -0.9) => top-left logical y = 855.
  const heartRowLogicalY = (1 - HEARTS_POS_Y) * (LOGICAL_HEIGHT / 2);
  const firstHeartLogicalX = (HEART1_POS_X + 1) * (LOGICAL_WIDTH / 2);
  assert.ok(Math.abs(heartRowLogicalY - 855) <= 1e-12);
  assert.ok(Math.abs(firstHeartLogicalX - 30) <= 1e-12);
  const joystickBottomEdge = cfg.joystickCenter[1] + cfg.joystickRadius;
  assert.ok(
    joystickBottomEdge <= 820 && joystickBottomEdge < heartRowLogicalY,
    `Joystick bottom edge ${joystickBottomEdge} must clear heart row ${heartRowLogicalY}`,
  );
});

test("SW-I5-01: TouchInput contract drives simultaneous joystick + Fire with independent cancellation", async () => {
  const realInput = createFakeTouchInput();
  const mockView = createVirtualGamepadViewMock();
  const scheduler = createManualScheduler();
  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => mockView.view,
    createCamera: async () => createFakeCamera().camera,
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => realInput,
    loadSheetBytes: async () => createFakeSheetBytes(),
    enemyCount: 3,
    initialTouchControlsVisible: true,
    random: createScriptedRandom(),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  controller.resize(600, 900);
  await controller.init();
  assert.equal(controller.getState().touchControlsVisible, true);
  assert.equal(mockView.stats().visible, true);

  // Focus canvas so DEGU TouchInput accepts touch transitions.
  controller.pushInput({ type: "focus", focused: true });

  // Dead zone produces exact [0, 0].
  controller.pushTouch({ type: "start", id: 1, position: [115, 740] });
  assert.deepEqual(mockView.stats().direction, [0, 0]);

  // Finger 1 drags far up-right (clamped to length <= 1), Finger 2 presses Fire simultaneously.
  controller.pushTouch({ type: "move", id: 1, position: [210, 620] });
  controller.pushTouch({ type: "start", id: 2, position: [490, 740] });
  const activeDir = mockView.stats().direction;
  assert.ok(activeDir[0] > 0 && activeDir[1] > 0);
  assert.ok(Math.hypot(activeDir[0], activeDir[1]) <= 1 + 1e-6);
  assert.equal(mockView.stats().buttonDown, true);

  scheduler.step(0);
  scheduler.advanceTicks(10);

  const drawsAfterMove = mockView.groupCalls.at(-1)?.[0]?.draws ?? [];
  const fastPlayer = drawsAfterMove.filter((d) => matchRegion(d.region, ATLAS_CLIPS.playerFast.frames[0]) || matchRegion(d.region, ATLAS_CLIPS.playerFast.frames[1]));
  const bullets = drawsAfterMove.filter((d) => matchRegion(d.region, ATLAS_CLIPS.playerBullet.frames[0]));
  assert.equal(fastPlayer.length, 1);
  assert.ok(fastPlayer[0].transform[2][0] > PLAYER_START_X);
  assert.ok(fastPlayer[0].transform[2][1] > PLAYER_START_Y);
  assert.ok(bullets.length >= 1);

  // Cancel Finger 2 (Fire) while Finger 1 (joystick) remains active.
  controller.pushTouch({ type: "cancel", id: 2 });
  assert.equal(mockView.stats().buttonDown, false);
  assert.deepEqual(mockView.stats().direction, activeDir);

  // Press Fire with Finger 3, then release Finger 1 -> Fire stays active while joystick resets.
  controller.pushTouch({ type: "start", id: 3, position: [490, 740] });
  controller.pushTouch({ type: "end", id: 1 });
  assert.equal(mockView.stats().buttonDown, true);
  assert.deepEqual(mockView.stats().direction, [0, 0]);

  controller.dispose();
});

test("SW-I5-02: hiding virtual gamepad neutralizes touches, keeps keyboard D+Space, and requires fresh touch", async () => {
  const realInput = createFakeTouchInput();
  const mockView = createVirtualGamepadViewMock();
  const scheduler = createManualScheduler();
  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => mockView.view,
    createCamera: async () => createFakeCamera().camera,
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => realInput,
    loadSheetBytes: async () => createFakeSheetBytes(),
    enemyCount: 3,
    initialTouchControlsVisible: true,
    random: createScriptedRandom(),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  controller.resize(600, 900);
  await controller.init();
  controller.pushInput({ type: "focus", focused: true });

  // Hold both keyboard D+Space and touch joystick+Fire.
  controller.pushInput({ type: "key", code: "KeyD", down: true, repeat: false });
  controller.pushInput({ type: "key", code: "Space", down: true, repeat: false });
  controller.pushTouch({ type: "start", id: 10, position: [60, 740] });
  controller.pushTouch({ type: "start", id: 11, position: [490, 740] });
  assert.ok(mockView.stats().direction[0] < 0);
  assert.equal(mockView.stats().buttonDown, true);

  // Hide virtual gamepad: touches neutralized, keyboard D+Space preserved.
  controller.setTouchControlsVisible(false);
  assert.equal(controller.getState().touchControlsVisible, false);
  assert.equal(mockView.stats().visible, false);
  assert.deepEqual(mockView.stats().direction, [0, 0]);
  assert.equal(mockView.stats().buttonDown, false);

  scheduler.step(0);
  scheduler.advanceTicks(15);
  const drawsHidden = mockView.groupCalls.at(-1)?.[0]?.draws ?? [];
  const playerHidden = drawsHidden.find((d) =>
    matchRegion(d.region, ATLAS_CLIPS.playerSlow.frames[0]) ||
    matchRegion(d.region, ATLAS_CLIPS.playerSlow.frames[1]),
  );
  const bulletsHidden = drawsHidden.filter((d) => matchRegion(d.region, ATLAS_CLIPS.playerBullet.frames[0]));
  assert.ok(playerHidden && playerHidden.transform[2][0] > PLAYER_START_X, "Keyboard D must continue moving right");
  assert.ok(bulletsHidden.length >= 1, "Keyboard Space must continue firing");

  // Move lingering finger 10 while hidden -> ignored.
  assert.equal(controller.pushTouch({ type: "move", id: 10, position: [170, 740] }), false);

  // Re-show gamepad and move lingering finger 10 again -> still ignored until fresh start!
  controller.setTouchControlsVisible(true);
  assert.equal(controller.pushTouch({ type: "move", id: 10, position: [170, 740] }), false);
  assert.deepEqual(mockView.stats().direction, [0, 0]);

  // Release keyboard, start fresh finger 12 -> joystick responds immediately.
  controller.pushInput({ type: "key", code: "KeyD", down: false, repeat: false });
  controller.pushInput({ type: "key", code: "Space", down: false, repeat: false });
  controller.pushTouch({ type: "start", id: 12, position: [170, 740] });
  assert.ok(mockView.stats().direction[0] > 0.5);

  controller.dispose();
});

test("SW-I5-02: combinePlayerInput gives keyboard movement priority, ORs Fire, and switches thruster on analogY", () => {
  const pad = { direction: [0.6, -0.8], buttonDown: true };
  // Keyboard move overrides joystick direction; Fire ORs.
  const combined = combinePlayerInput(["KeyA"], pad, true);
  assert.equal(combined.left, true);
  assert.equal(combined.analogX, undefined);
  assert.equal(combined.fire, true);

  // Hidden gamepad ignored entirely.
  const hidden = combinePlayerInput(["KeyD"], pad, false);
  assert.equal(hidden.right, true);
  assert.equal(hidden.fire, false);

  // Analog Y > 0 switches slow -> fast; analog Y < 0 switches fast -> slow.
  const player = createPlayerState();
  assert.equal(player.animKey, "slow");
  updatePlayer(player, combinePlayerInput([], { direction: [0, 0.75], buttonDown: false }, true), DT);
  assert.equal(player.animKey, "fast");
  assert.ok(player.vy > 0);
  updatePlayer(player, combinePlayerInput([], { direction: [0, -0.5], buttonDown: false }, true), DT);
  assert.equal(player.animKey, "slow");
});

test("SW-I5-01 & SW-I5-05: input-host handles multi-pointer capture, mouse-as-contact, scroll resync, and 30x zero-leak cycles", async () => {
  const realInput = createFakeTouchInput();
  const canvasTarget = createTrackingEventTarget();
  const docTarget = createTrackingEventTarget();
  const winTarget = createTrackingEventTarget();
  const captured = new Set();
  const touchEvents = [];
  let resetPointerCount = 0;
  let resetTouchesCount = 0;
  let rect = { left: 10, top: 20, width: 600, height: 900 };
  let activeElement = null;
  let touchEnabled = true;

  const canvas = Object.assign(canvasTarget, {
    getBoundingClientRect: () => rect,
    focus() {
      activeElement = canvas;
    },
    setPointerCapture(id) {
      if (id === 99) {
        const err = new Error("Pointer gone");
        err.name = "NotFoundError";
        throw err;
      }
      captured.add(id);
    },
    hasPointerCapture: (id) => captured.has(id),
    releasePointerCapture: (id) => captured.delete(id),
  });
  const doc = Object.assign(docTarget, {
    hidden: false,
    hasFocus: () => true,
  });
  Object.defineProperty(doc, "activeElement", {
    get: () => activeElement,
  });
  const win = Object.assign(winTarget, { devicePixelRatio: 1 });

  const host = bindCanvasInputHost({
    canvas: /** @type {HTMLCanvasElement} */ (canvas),
    stage: /** @type {HTMLElement} */ ({}),
    sink: {
      pushInput: (e) => realInput.push(e),
      pushTouch: (e) => {
        touchEvents.push(e);
        return realInput.pushTouch(e);
      },
      resetPointer: () => {
        resetPointerCount += 1;
        return realInput.resetPointer();
      },
      resetTouches: () => {
        resetTouchesCount += 1;
        return realInput.resetTouches();
      },
      canvasPosition: (client, metrics) => realInput.canvasPosition(client, metrics),
      getDrawableSize: () => [600, 900],
      resize() {},
      pauseForInterruption() {},
      resetClock() {},
    },
    isTouchEnabled: () => touchEnabled,
    onEscapeFocusExit: () => {
      activeElement = null;
    },
    doc: /** @type {Document} */ (doc),
    win: /** @type {Window} */ (win),
  });

  host.syncSize();
  // Touch 1 (joystick) and Touch 2 (Fire) captured independently.
  canvasTarget.dispatch("pointerdown", { pointerType: "touch", pointerId: 1, clientX: 120, clientY: 760, button: 0 });
  canvasTarget.dispatch("pointerdown", { pointerType: "touch", pointerId: 2, clientX: 500, clientY: 760, button: 0 });
  assert.equal(captured.has(1), true);
  assert.equal(captured.has(2), true);

  // NotFoundError capture fails safely without dropping existing contacts.
  canvasTarget.dispatch("pointerdown", { pointerType: "touch", pointerId: 99, clientX: 300, clientY: 500, button: 0 });
  assert.equal(captured.has(1), true);
  assert.equal(captured.has(2), true);
  assert.equal(captured.has(99), false);

  // Desktop mouse-as-contact works while touch controls are enabled.
  canvasTarget.dispatch("pointerdown", { pointerType: "mouse", pointerId: 3, clientX: 200, clientY: 700, button: 0 });
  assert.equal(captured.has(3), true);

  // Cancelling pointerId 2 via pointerleave keeps pointerId 1 and 3 active.
  canvasTarget.dispatch("pointerleave", { pointerType: "touch", pointerId: 2 });
  assert.equal(captured.has(2), false);
  assert.equal(captured.has(1), true);
  assert.equal(captured.has(3), true);

  // Scroll resyncs origin and resets mapping.
  rect = { left: 10, top: 60, width: 600, height: 900 };
  docTarget.dispatch("scroll");
  assert.ok(resetPointerCount >= 1);
  assert.equal(captured.size, 0);

  // releaseTouches clears only touch captures.
  canvasTarget.dispatch("pointerdown", { pointerType: "touch", pointerId: 4, clientX: 120, clientY: 760, button: 0 });
  assert.equal(captured.has(4), true);
  host.releaseTouches();
  assert.equal(captured.size, 0);
  assert.ok(resetTouchesCount >= 1);

  touchEnabled = false;
  host.dispose();
  realInput.dispose();

  // 30x bindCanvasInputHost mount/unmount leak check (including ResizeObserver).
  const origRO = globalThis.ResizeObserver;
  let observed = 0;
  let disconnected = 0;
  globalThis.ResizeObserver = class {
    observe() {
      observed += 1;
    }
    disconnect() {
      disconnected += 1;
    }
  };
  try {
    for (let i = 0; i < 30; i += 1) {
      const h = bindCanvasInputHost({
        canvas: /** @type {HTMLCanvasElement} */ (canvas),
        stage: /** @type {HTMLElement} */ ({}),
        sink: {
          pushInput: () => false,
          resetPointer: () => false,
          resize() {},
          pauseForInterruption() {},
          resetClock() {},
        },
        onEscapeFocusExit() {},
        doc: /** @type {Document} */ (doc),
        win: /** @type {Window} */ (win),
      });
      h.dispose();
    }
    assert.equal(canvasTarget.activeCount(), 0);
    assert.equal(docTarget.activeCount(), 0);
    assert.equal(winTarget.activeCount(), 0);
    assert.equal(observed, 30);
    assert.equal(disconnected, 30);
  } finally {
    globalThis.ResizeObserver = origRO;
  }
});

test("SW-I5-03 & SW-I5-04: touch detection, responsive CSS/embed contract, and ES/EN parity", async () => {
  assert.equal(
    detectDefaultTouchControls({ matchMedia: () => ({ matches: true }) }, { maxTouchPoints: 0 }),
    true,
  );
  assert.equal(
    detectDefaultTouchControls({ matchMedia: () => ({ matches: false }) }, { maxTouchPoints: 5 }),
    true,
  );
  assert.equal(
    detectDefaultTouchControls({ matchMedia: () => ({ matches: false }) }, { maxTouchPoints: 0 }),
    false,
  );

  const css = await readFile(resolve(appDir, "src/style.css"), "utf8");
  assert.match(css, /canvas\[data-gamepad-visible\]\s*\{[^}]*touch-action:\s*none/s);
  assert.match(css, /\.overlay\s*\{[^}]*overflow-y:\s*auto/s);
  assert.match(css, /\.overlay\s*>\s*:first-child\s*\{[^}]*margin-top:\s*auto/s);
  assert.match(css, /\.overlay\s*>\s*:last-child\s*\{[^}]*margin-bottom:\s*auto/s);
  assert.match(css, /\.shell--embed\s+\.stage-wrap\s*\{[^}]*container-type:\s*size/s);
  assert.match(css, /100cqi/);
  assert.match(css, /100cqb/);
  assert.match(css, /\.embed-toolbar\s*\{[^}]*flex-wrap:\s*wrap/s);
  assert.match(css, /@media\s*\(max-width:\s*480px\)/);

  const mainTs = await readFile(resolve(appDir, "src/main.ts"), "utf8");
  assert.match(mainTs, /data-gamepad-visible/);
  assert.match(mainTs, /dataset\.action\s*=\s*"touch-controls"/);
  assert.match(mainTs, /embed-enemy-controls/);
  assert.match(mainTs, /!current\.paused && current\.touchControlsVisible/);
  assert.match(mainTs, /bindControlButton\(fullscreenButton/);
  assert.match(mainTs, /bindControlButton\(enemyPresetButton/);
  assert.match(mainTs, /pauseStateAtPointerDown/);

  const en = getMessages("en");
  const es = getMessages("es");
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort());
  assert.doesNotMatch(en.subtitle, /\(I4\)/);
  assert.doesNotMatch(es.subtitle, /\(I4\)/);
  assert.equal(en.touchControlsButton, "Touch");
  assert.equal(es.touchControlsButton, "Táctil");
});

test("SW-I5-05: DEVICE_LOST / SURFACE_ERROR recovery and 30x controller mount/unmount lifecycle stress", async () => {
  // DEVICE_LOST mid-draw and retry recovery.
  let failDraw = true;
  const errController = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () =>
      createVirtualGamepadViewMock({
        onDraw() {
          if (failDraw) {
            throw new DeguError("DEVICE_LOST", "Simulated GPU device loss");
          }
        },
      }).view,
    createCamera: async () => createFakeCamera().camera,
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeTouchInput(),
    loadSheetBytes: async () => createFakeSheetBytes(),
    scheduleFrame: () => 1,
    cancelFrame: () => {},
  });
  errController.resize(600, 900);
  await errController.init();
  assert.equal(errController.getState().status, "error");
  assert.equal(errController.getState().error?.code, "DEVICE_LOST");
  failDraw = false;
  await errController.init();
  assert.equal(errController.getState().status, "ready");
  errController.dispose();

  // SURFACE_ERROR on resize and retry recovery.
  let failResize = true;
  const surfController = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () =>
      createVirtualGamepadViewMock({
        onResize() {
          if (failResize) {
            throw new DeguError("SURFACE_ERROR", "Simulated surface failure");
          }
        },
      }).view,
    createCamera: async () => createFakeCamera().camera,
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeTouchInput(),
    loadSheetBytes: async () => createFakeSheetBytes(),
    scheduleFrame: () => 1,
    cancelFrame: () => {},
  });
  surfController.resize(600, 900);
  await surfController.init();
  assert.equal(surfController.getState().status, "error");
  assert.equal(surfController.getState().error?.code, "SURFACE_ERROR");
  failResize = false;
  await surfController.init();
  assert.equal(surfController.getState().status, "ready");
  surfController.dispose();

  // 30x mount/unmount lifecycle stress test.
  let totalRegistered = 0;
  let totalReleased = 0;
  let totalGamepadClears = 0;
  let totalViewDisposes = 0;
  let totalClockDisposes = 0;
  let totalInputDisposes = 0;
  let totalFrames = 0;
  let totalFramesDisposed = 0;

  for (let i = 0; i < 30; i += 1) {
    const mock = createVirtualGamepadViewMock();
    const cam = createFakeCamera();
    const clock = createFakeTimeStepper();
    const input = createFakeTouchInput();
    const scheduler = createManualScheduler();
    const c = createSpaceWarController({
      canvas: /** @type {HTMLCanvasElement} */ ({}),
      createView: async () => mock.view,
      createCamera: async () => cam.camera,
      createTimeStepper: async () => clock,
      createInput: async () => input,
      loadSheetBytes: async () => createFakeSheetBytes(),
      initialTouchControlsVisible: i % 2 === 0,
      scheduleFrame: scheduler.schedule,
      cancelFrame: scheduler.cancel,
    });
    c.resize(600, 900);
    await c.init();
    c.pushInput({ type: "focus", focused: true });
    c.pushTouch({ type: "start", id: 1, position: [140, 740] });
    scheduler.step(0);
    scheduler.advanceTicks(2);
    c.dispose();

    const s = mock.stats();
    totalRegistered += s.registerCount;
    totalReleased += s.releaseCount;
    totalGamepadClears += mock.configCalls.filter((x) => x === null).length;
    totalViewDisposes += s.disposeCount;
    totalClockDisposes += clock.stats().disposeCount;
    totalInputDisposes += input.stats().disposeCount;
    totalFrames += cam.stats().frameCount;
    totalFramesDisposed += cam.stats().disposedCount;
  }

  assert.equal(totalRegistered, 210);
  assert.equal(totalReleased, 210);
  assert.equal(totalGamepadClears, 30);
  assert.equal(totalViewDisposes, 30);
  assert.equal(totalClockDisposes, 30);
  assert.equal(totalInputDisposes, 30);
  assert.equal(totalFrames, totalFramesDisposed);
});

test("Post-audit regression: pause neutralizes & redraws active gamepad, preserves KeyA, and init teardown cleans late handles & images", async () => {
  // 1. Pausing while holding both keyboard KeyA and touch joystick+Fire neutralizes touches,
  // redraws the neutralized gamepad onto the frozen canvas, and keeps KeyA held (COR-02).
  let drawCalls = 0;
  const realInput = createFakeTouchInput();
  const mockView = createVirtualGamepadViewMock({
    onDraw() {
      drawCalls += 1;
    },
  });
  const scheduler = createManualScheduler();
  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => mockView.view,
    createCamera: async () => createFakeCamera().camera,
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => realInput,
    loadSheetBytes: async () => createFakeSheetBytes(),
    enemyCount: 3,
    initialTouchControlsVisible: true,
    random: createScriptedRandom(),
    scheduleFrame: scheduler.schedule,
    cancelFrame: scheduler.cancel,
  });

  controller.resize(600, 900);
  await controller.init();
  controller.pushInput({ type: "focus", focused: true });
  controller.pushInput({ type: "key", code: "KeyA", down: true, repeat: false });
  controller.pushTouch({ type: "start", id: 1, position: [170, 740] });
  controller.pushTouch({ type: "start", id: 2, position: [490, 740] });
  assert.ok(mockView.stats().direction[0] > 0.5);
  assert.equal(mockView.stats().buttonDown, true);

  const drawsBeforePause = drawCalls;
  controller.setPaused(true, "manual");
  assert.equal(controller.getState().paused, true);
  assert.equal(controller.getState().pauseReason, "manual");
  assert.deepEqual(mockView.stats().direction, [0, 0]);
  assert.equal(mockView.stats().buttonDown, false);
  assert.equal(drawCalls, drawsBeforePause + 1);
  assert.ok(realInput.stats().heldKeys.includes("KeyA"), "manual pause touch reset must preserve held KeyA");

  // Upgrading blur -> manual pause stays paused cleanly.
  controller.setPaused(false);
  controller.setPaused(true, "blur");
  assert.equal(controller.getState().pauseReason, "blur");
  controller.setPaused(true, "manual");
  assert.equal(controller.getState().paused, true);
  assert.equal(controller.getState().pauseReason, "manual");
  controller.dispose();

  // 2. DEF-04a: late-resolving TimeStepper / TouchInput are disposed when loadSheetBytes rejects first.
  let resolveLateClock;
  let resolveLateInput;
  const lateClock = createFakeTimeStepper();
  const lateInput = createFakeTouchInput();
  const lateMockView = createVirtualGamepadViewMock();
  const lateController = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => lateMockView.view,
    createCamera: async () => createFakeCamera().camera,
    createTimeStepper: () =>
      new Promise((resolvePromise) => {
        resolveLateClock = () => resolvePromise(lateClock);
      }),
    createInput: () =>
      new Promise((resolvePromise) => {
        resolveLateInput = () => resolvePromise(lateInput);
      }),
    loadSheetBytes: async () => {
      throw new DeguError("TEXTURE_LOAD_FAILED", "Immediate 404");
    },
    scheduleFrame: () => 1,
    cancelFrame: () => {},
  });

  lateController.resize(600, 900);
  await lateController.init();
  assert.equal(lateController.getState().status, "error");
  assert.equal(lateMockView.stats().disposeCount, 1);

  resolveLateClock();
  resolveLateInput();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(lateClock.stats().disposeCount, 1);
  assert.equal(lateInput.stats().disposeCount, 1);

  // 3. DEF-04b: throwing inside setVirtualGamepad after registerSpriteAtlas explicitly releases all 7 images.
  const gpFailMock = createVirtualGamepadViewMock();
  const gpFailView = {
    ...gpFailMock.view,
    setVirtualGamepad(cfg) {
      if (cfg !== null) {
        throw new DeguError("INVALID_VIRTUAL_GAMEPAD_CONFIG", "Simulated gamepad config error");
      }
      gpFailMock.view.setVirtualGamepad(cfg);
    },
  };
  const gpFailController = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => gpFailView,
    createCamera: async () => createFakeCamera().camera,
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeTouchInput(),
    loadSheetBytes: async () => createFakeSheetBytes(),
    scheduleFrame: () => 1,
    cancelFrame: () => {},
  });

  gpFailController.resize(600, 900);
  await gpFailController.init();
  assert.equal(gpFailController.getState().status, "error");
  assert.equal(gpFailController.getState().error?.code, "INVALID_VIRTUAL_GAMEPAD_CONFIG");
  assert.equal(gpFailMock.stats().registerCount, 7);
  assert.equal(gpFailMock.stats().releaseCount, 7);
  assert.equal(gpFailMock.stats().disposeCount, 1);
});
