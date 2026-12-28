import assert from "node:assert/strict";
import test from "node:test";
import { DeguError, createView } from "@degu-gfx/core";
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
      return {
        resize(width, height) {
          calls.push(["resize", width, height]);
        },
        draw() {
          calls.push(["draw"]);
        },
        drawableSize() {
          return [400, 600];
        },
        dispose() {
          calls.push(["dispose"]);
        },
      };
    },
  });

  assert.equal(controller.getState().status, "idle");
  assert.equal(mountCount, 0);

  controller.resize(400, 600);
  assert.equal(mountCount, 0);

  await controller.init();
  assert.equal(mountCount, 1);
  assert.equal(controller.getState().status, "ready");
  assert.deepEqual(controller.getState().drawableSize, [400, 600]);
  assert.deepEqual(calls, [
    ["resize", 400, 600],
    ["draw"],
  ]);

  controller.resize(0, 600);
  assert.equal(controller.getState().status, "suspended");
  assert.deepEqual(controller.getState().drawableSize, [0, 0]);

  controller.resize(300, 450);
  assert.equal(controller.getState().status, "ready");

  controller.dispose();
  controller.dispose();
  assert.equal(controller.getState().status, "disposed");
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
        resolveMount = () =>
          resolvePromise({
            resize() {},
            draw() {},
            drawableSize: () => [600, 900],
            dispose() {
              disposedLate += 1;
            },
          });
      }),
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

test("real @degu-gfx/core createView reports GPU_UNAVAILABLE when navigator.gpu is missing", async () => {
  await assert.rejects(
    () => createView(/** @type {HTMLCanvasElement} */ ({}), [0, 0, 0, 1]),
    (error) => error instanceof DeguError && error.code === "GPU_UNAVAILABLE",
  );
});
