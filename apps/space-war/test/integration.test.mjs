import assert from "node:assert/strict";
import test from "node:test";
import { DeguError, createView } from "@degu-gfx/core";
import { SHEET_SPECS } from "../src/atlas.ts";
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  SPRITE_SHEETS,
  buildModeSearch,
  parsePageOptions,
  resolveAssetUrl,
} from "../src/config.ts";
import { getMessages } from "../src/i18n.ts";
import { computePhysicalSize } from "../src/viewport.ts";
import { createSpaceWarController } from "../src/view-controller.ts";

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
          [2 / w, 0],
          [0, 2 / h],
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
  let disposed = false;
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
      if (disposed || paused || !Number.isFinite(elapsed) || elapsed <= 0) {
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
      disposed = true;
    },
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
      const drained = changes.splice(0, changes.length);
      return {
        focused,
        heldKeys: [...heldKeys],
        position: undefined,
        primaryDown: false,
        changes: drained,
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

function createMockView(calls, onSize) {
  let width = 0;
  let height = 0;
  let nextId = 1;
  return {
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      onSize?.(nextWidth, nextHeight);
      calls?.push(["resize", nextWidth, nextHeight]);
    },
    draw() {
      calls?.push(["draw"]);
    },
    drawableSize() {
      return [width, height];
    },
    setSceneClip() {},
    registerSpriteImage() {
      calls?.push(["registerSpriteImage"]);
      return /** @type {import("@degu-gfx/core").SpriteImageId} */ ({ id: nextId++ });
    },
    releaseSpriteImage() {
      calls?.push(["releaseSpriteImage"]);
    },
    setSpriteGroups() {},
    setColliderOverlays2d() {},
    setVirtualGamepad() {},
    setVirtualGamepadVisible() {},
    updateVirtualGamepad: () => ({ direction: [0, 0], buttonDown: false }),
    dispose() {
      calls?.push(["dispose"]);
    },
  };
}

test("parsePageOptions and buildModeSearch handle embed and language modes", () => {
  assert.deepEqual(parsePageOptions("", "en-US"), { embed: false, lang: "en" });
  assert.deepEqual(parsePageOptions("", "es-CL"), { embed: false, lang: "es" });
  assert.deepEqual(parsePageOptions("?embed=1&lang=es", "en-US"), { embed: true, lang: "es" });
  assert.deepEqual(parsePageOptions("?embed=0&lang=en", "es-ES"), { embed: false, lang: "en" });
  assert.deepEqual(parsePageOptions("?embed=1&lang=fr", "es-MX"), { embed: true, lang: "es" });

  assert.equal(buildModeSearch({ embed: false, lang: "es" }), "?lang=es");
  assert.equal(buildModeSearch({ embed: true, lang: "en" }), "?embed=1&lang=en");
});

test("resolveAssetUrl resolves relative paths from BASE_URL safely", () => {
  assert.equal(LOGICAL_WIDTH, 600);
  assert.equal(LOGICAL_HEIGHT, 900);
  assert.equal(SPRITE_SHEETS.length, 7);

  assert.equal(resolveAssetUrl("sprites/playerSheet.png", "./"), "./sprites/playerSheet.png");
  assert.equal(
    resolveAssetUrl("/sprites/playerSheet.png", "/space-war"),
    "/space-war/sprites/playerSheet.png",
  );
  assert.equal(
    resolveAssetUrl("sprites/win_sheet.png", "https://play.solmos.dev/space-war/"),
    "https://play.solmos.dev/space-war/sprites/win_sheet.png",
  );
});

test("Spanish and English message catalogs share complete keys", () => {
  const en = getMessages("en");
  const es = getMessages("es");
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort());

  for (const [key, value] of Object.entries(en)) {
    if (Array.isArray(value)) {
      assert.ok(value.length > 0, `en.${key} must not be empty`);
      assert.ok(es[key].length === value.length, `es.${key} length mismatch`);
    } else {
      assert.ok(typeof value === "string" && value.length > 0, `en.${key} must not be empty`);
      assert.ok(typeof es[key] === "string" && es[key].length > 0, `es.${key} must not be empty`);
    }
  }
});

test("computePhysicalSize handles DPR scaling and zero/invalid suspension", () => {
  assert.deepEqual(computePhysicalSize(600, 900, 1), [600, 900]);
  assert.deepEqual(computePhysicalSize(300, 450, 2), [600, 900]);
  assert.deepEqual(computePhysicalSize(300.4, 450.6, 1.5), [451, 676]);
  assert.deepEqual(computePhysicalSize(0, 900, 2), [0, 0]);
  assert.deepEqual(computePhysicalSize(600, -10, 2), [0, 0]);
  assert.deepEqual(computePhysicalSize(Number.NaN, 900, 1), [0, 0]);
  assert.deepEqual(computePhysicalSize(600, 900, 0), [0, 0]);
});

test("controller mounts explicitly, resizes, suspends, disposes idempotently, and retries", async () => {
  const calls = [];
  let mountCount = 0;

  const controller = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => {
      mountCount += 1;
      return createMockView(calls);
    },
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeInput(),
    loadSheetBytes: async () => createFakeSheetBytes(),
    scheduleFrame: () => 1,
    cancelFrame: () => {},
  });

  assert.equal(controller.getState().status, "idle");
  assert.equal(mountCount, 0);

  controller.resize(400, 600);
  assert.equal(mountCount, 0);

  await controller.init();
  assert.equal(mountCount, 1);
  assert.equal(controller.getState().status, "ready");
  assert.deepEqual(controller.getState().drawableSize, [400, 600]);
  assert.equal(calls.filter((entry) => entry[0] === "registerSpriteImage").length, 7);
  assert.deepEqual(
    calls.filter((entry) => entry[0] === "resize" || entry[0] === "draw"),
    [
      ["resize", 400, 600],
      ["draw"],
    ],
  );

  controller.resize(0, 600);
  assert.equal(controller.getState().status, "suspended");
  assert.deepEqual(controller.getState().drawableSize, [0, 0]);

  controller.resize(300, 450);
  assert.equal(controller.getState().status, "ready");

  controller.dispose();
  controller.dispose();
  assert.equal(controller.getState().status, "disposed");
  assert.equal(calls.filter((entry) => entry[0] === "releaseSpriteImage").length, 7);
  assert.equal(calls.filter((entry) => entry[0] === "dispose").length, 1);

  await controller.init();
  assert.equal(mountCount, 2);
  assert.equal(controller.getState().status, "ready");
});

test("controller handles GPU_UNAVAILABLE and disposes late mounts after teardown", async () => {
  const errorController = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => {
      throw new DeguError("GPU_UNAVAILABLE", "No WebGPU adapter");
    },
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeInput(),
    loadSheetBytes: async () => createFakeSheetBytes(),
    scheduleFrame: () => 1,
    cancelFrame: () => {},
  });

  await errorController.init();
  assert.equal(errorController.getState().status, "error");
  assert.equal(errorController.getState().error?.code, "GPU_UNAVAILABLE");

  let resolveMount;
  let disposedLate = 0;
  const raceController = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: () =>
      new Promise((resolvePromise) => {
        resolveMount = () => {
          const mock = createMockView();
          resolvePromise({
            ...mock,
            dispose() {
              disposedLate += 1;
            },
          });
        };
      }),
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeInput(),
    loadSheetBytes: async () => createFakeSheetBytes(),
    scheduleFrame: () => 1,
    cancelFrame: () => {},
  });

  const pending = raceController.init();
  assert.equal(raceController.getState().status, "initializing");
  raceController.dispose();
  assert.equal(raceController.getState().status, "disposed");

  resolveMount();
  await pending;
  assert.equal(disposedLate, 1);
  assert.equal(raceController.getState().status, "disposed");
});

test("SW-I1-04: controller surfaces asset load failure, aborts mid-fetch on dispose, and retries", async () => {
  let attempt = 0;
  const calls = [];
  const loadErrorController = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => createMockView(calls),
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeInput(),
    loadSheetBytes: async () => {
      attempt += 1;
      if (attempt === 1) {
        throw new DeguError("TEXTURE_LOAD_FAILED", "HTTP 404 loading planets_sheet.png");
      }
      return createFakeSheetBytes();
    },
    scheduleFrame: () => 1,
    cancelFrame: () => {},
  });

  loadErrorController.resize(600, 900);
  await loadErrorController.init();
  assert.equal(loadErrorController.getState().status, "error");
  assert.equal(loadErrorController.getState().error?.code, "TEXTURE_LOAD_FAILED");
  assert.equal(calls.filter((e) => e[0] === "dispose").length, 1);
  assert.equal(calls.filter((e) => e[0] === "registerSpriteImage").length, 0);

  await loadErrorController.init();
  assert.equal(loadErrorController.getState().status, "ready");
  assert.equal(calls.filter((e) => e[0] === "registerSpriteImage").length, 7);

  let abortedSignal;
  let resolveFetch;
  const abortCalls = [];
  const abortController = createSpaceWarController({
    canvas: /** @type {HTMLCanvasElement} */ ({}),
    createView: async () => createMockView(abortCalls),
    createCamera: async () => createFakeCamera(),
    createTimeStepper: async () => createFakeTimeStepper(),
    createInput: async () => createFakeInput(),
    loadSheetBytes: (signal) => {
      abortedSignal = signal;
      return new Promise((resolvePromise) => {
        resolveFetch = () => resolvePromise(createFakeSheetBytes());
      });
    },
    scheduleFrame: () => 1,
    cancelFrame: () => {},
  });

  abortController.resize(600, 900);
  const pending = abortController.init();
  // Let createView resolve so loadSheetBytes starts.
  await Promise.resolve();
  assert.equal(abortedSignal?.aborted, false);

  abortController.dispose();
  assert.equal(abortedSignal?.aborted, true);
  assert.equal(abortController.getState().status, "disposed");

  resolveFetch();
  await pending;
  assert.equal(abortCalls.filter((e) => e[0] === "registerSpriteImage").length, 0);
  assert.equal(abortCalls.filter((e) => e[0] === "draw").length, 0);
  assert.equal(abortCalls.filter((e) => e[0] === "dispose").length, 1);
});

test("real @degu-gfx/core createView reports GPU_UNAVAILABLE when navigator.gpu is missing", async () => {
  await assert.rejects(
    () => createView(/** @type {HTMLCanvasElement} */ ({}), [0, 0, 0, 1]),
    (error) => error instanceof DeguError && error.code === "GPU_UNAVAILABLE",
  );
});
