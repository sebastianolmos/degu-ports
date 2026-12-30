import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { request } from "node:http";
import { resolve } from "node:path";
import test from "node:test";
import { createPreviewServer } from "../scripts/preview.mjs";

const repoRoot = resolve(import.meta.dirname, "..");
const distDir = resolve(repoRoot, "dist");
const gameDistDir = resolve(distDir, "space-war");
const sourceSpritesDir = resolve(repoRoot, "apps/space-war/public/sprites");
const sourceFaviconPath = resolve(repoRoot, "landing/favicon.svg");

const EXPECTED_SPRITES = [
  "BG_nebulae_sheet.png",
  "enemies_sheet.png",
  "gameover_sheet.png",
  "planets_sheet.png",
  "playerSheet.png",
  "stars_sheet.png",
  "win_sheet.png",
];

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function listFilesRecursive(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFilesRecursive(full)));
    } else {
      files.push(full);
    }
  }
  return files;
}

function httpGet(port, rawPath) {
  return new Promise((resolvePromise, rejectPromise) => {
    const req = request(
      {
        hostname: "127.0.0.1",
        port,
        path: rawPath,
        method: "GET",
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          resolvePromise({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      },
    );
    req.on("error", rejectPromise);
    req.end();
  });
}

test("landing page links relatively to ./space-war/ and does not import the game", async () => {
  const html = await readFile(resolve(distDir, "index.html"), "utf8");
  assert.match(html, /href="\.\/space-war\/"/);
  assert.match(html, /<link[^>]+rel="icon"[^>]+href="\.\/favicon\.svg"/);
  assert.doesNotMatch(html, /WebGPU integration probe/i);
  assert.doesNotMatch(html, /<script\b/i);
  assert.doesNotMatch(html, /\.wasm/i);
  assert.doesNotMatch(html, /assets\//i);

  const sourceFaviconHash = sha256(await readFile(sourceFaviconPath));
  const distFaviconHash = sha256(await readFile(resolve(distDir, "favicon.svg")));
  assert.equal(distFaviconHash, sourceFaviconHash);
});

test("space-war production build contains relative HTML, JS, CSS, one Wasm, and exact sprites", async () => {
  const html = await readFile(resolve(gameDistDir, "index.html"), "utf8");
  const scriptMatches = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  const styleMatches = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)].map(
    (m) => m[1],
  );

  assert.ok(scriptMatches.length >= 1, "expected at least one built JS module script");
  assert.ok(styleMatches.length >= 1, "expected at least one built CSS stylesheet");

  for (const ref of [...scriptMatches, ...styleMatches]) {
    assert.ok(ref.startsWith("./"), `asset reference must be relative: ${ref}`);
    const assetPath = resolve(gameDistDir, ref);
    await readFile(assetPath);
  }

  assert.match(html, /<link[^>]+rel="icon"[^>]+href="\.\/favicon\.svg"/);
  const sourceFaviconHash = sha256(await readFile(sourceFaviconPath));
  const gameFaviconHash = sha256(await readFile(resolve(gameDistDir, "favicon.svg")));
  assert.equal(gameFaviconHash, sourceFaviconHash);

  const allFiles = await listFilesRecursive(gameDistDir);
  const wasmFiles = allFiles.filter((file) => file.endsWith(".wasm"));
  assert.equal(wasmFiles.length, 1, `expected exactly 1 .wasm file, found ${wasmFiles.length}`);

  const wasmBytes = await readFile(wasmFiles[0]);
  assert.deepEqual([...wasmBytes.subarray(0, 4)], [0x00, 0x61, 0x73, 0x6d]);

  const tgzFiles = allFiles.filter((file) => file.endsWith(".tgz"));
  assert.equal(tgzFiles.length, 0, "production output must not include .tgz archives");

  const builtJsText = await Promise.all(
    allFiles.filter((file) => file.endsWith(".js")).map((file) => readFile(file, "utf8")),
  );
  const wasmBasename = wasmFiles[0].split(/[\\/]/).pop();
  assert.ok(
    builtJsText.some((code) => code.includes(wasmBasename)),
    `built JS must reference ${wasmBasename}`,
  );

  for (const text of [html, ...builtJsText]) {
    assert.doesNotMatch(text, /[A-Za-z]:\\Users\\/i, "private Windows path leaked into dist");
    assert.doesNotMatch(text, /\/(?:Users|home)\/[^/\s"'`]+/, "private POSIX path leaked into dist");
  }

  const distSpritesDir = resolve(gameDistDir, "sprites");
  const distSprites = (await readdir(distSpritesDir)).sort();
  assert.deepEqual(distSprites, [...EXPECTED_SPRITES].sort());

  for (const name of EXPECTED_SPRITES) {
    const srcHash = sha256(await readFile(resolve(sourceSpritesDir, name)));
    const distHash = sha256(await readFile(resolve(distSpritesDir, name)));
    assert.equal(distHash, srcHash, `sprite hash mismatch for ${name}`);
  }
});

test("preview server enforces trailing slash, serves Wasm/PNG MIME types, and blocks traversal", async () => {
  const server = createPreviewServer(distDir);
  await new Promise((resolvePromise) => server.listen(0, "127.0.0.1", resolvePromise));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const port = address.port;

  try {
    const landing = await httpGet(port, "/");
    assert.equal(landing.status, 200);
    assert.match(String(landing.headers["content-type"]), /^text\/html/);
    assert.match(landing.body.toString("utf8"), /href="\.\/space-war\/"/);

    const redirectPlain = await httpGet(port, "/space-war");
    assert.equal(redirectPlain.status, 301);
    assert.equal(redirectPlain.headers.location, "/space-war/");

    const redirectQuery = await httpGet(port, "/space-war?embed=1&lang=es");
    assert.equal(redirectQuery.status, 301);
    assert.equal(redirectQuery.headers.location, "/space-war/?embed=1&lang=es");

    const gameHtml = await httpGet(port, "/space-war/");
    assert.equal(gameHtml.status, 200);
    assert.match(String(gameHtml.headers["content-type"]), /^text\/html/);

    const allFiles = await listFilesRecursive(gameDistDir);
    const wasmFile = allFiles.find((file) => file.endsWith(".wasm"));
    assert.ok(wasmFile);
    const wasmRelative = wasmFile
      .slice(gameDistDir.length)
      .replaceAll("\\", "/");
    const wasmRes = await httpGet(port, `/space-war${wasmRelative}`);
    assert.equal(wasmRes.status, 200);
    assert.equal(wasmRes.headers["content-type"], "application/wasm");
    assert.deepEqual([...wasmRes.body.subarray(0, 4)], [0x00, 0x61, 0x73, 0x6d]);

    const spriteRes = await httpGet(port, "/space-war/sprites/playerSheet.png");
    assert.equal(spriteRes.status, 200);
    assert.equal(spriteRes.headers["content-type"], "image/png");

    const rootFaviconRes = await httpGet(port, "/favicon.svg");
    assert.equal(rootFaviconRes.status, 200);
    assert.equal(rootFaviconRes.headers["content-type"], "image/svg+xml");

    const gameFaviconRes = await httpGet(port, "/space-war/favicon.svg");
    assert.equal(gameFaviconRes.status, 200);
    assert.equal(gameFaviconRes.headers["content-type"], "image/svg+xml");

    const traversal = await httpGet(port, "/../../package.json");
    assert.ok(traversal.status === 403 || traversal.status === 404);
  } finally {
    await new Promise((resolvePromise) => server.close(resolvePromise));
  }
});
