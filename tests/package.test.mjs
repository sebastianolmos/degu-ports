import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";

const repoRoot = resolve(import.meta.dirname, "..");
const appDir = resolve(repoRoot, "apps/space-war");
const expectedPackageUrl =
  "https://github.com/sebastianolmos/degu/releases/download/v0.1.0-rc.1/degu-gfx-core-0.1.0-rc.1.tgz";
const expectedIntegrity =
  "sha512-MwpUrgdRSYM+z65XRhz3kAySPsDvKtQx6SmDPh3X+N0PCR044akDooXdteGA8ESr4bVYcXgnE+CtQQYZMx1BTg==";

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

async function listSourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listSourceFiles(full)));
    } else if (/\.(ts|mts|js|mjs|css|html)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

test("root and workspace package contracts are pinned and isolated", async () => {
  const rootPkg = await readJson(resolve(repoRoot, "package.json"));
  assert.equal(rootPkg.private, true);
  assert.deepEqual(rootPkg.workspaces, ["apps/*"]);
  assert.equal(rootPkg.dependencies, undefined, "root package must not declare runtime dependencies");
  assert.deepEqual(Object.keys(rootPkg.scripts).sort(), [
    "build",
    "dev",
    "preview",
    "test",
    "typecheck",
  ]);

  for (const [name, version] of Object.entries(rootPkg.devDependencies ?? {})) {
    assert.match(version, /^\d+\.\d+\.\d+$/, `devDependency ${name} must be exact: ${version}`);
  }

  const appPkg = await readJson(resolve(appDir, "package.json"));
  assert.equal(appPkg.private, true);
  assert.equal(appPkg.type, "module");
  assert.equal(appPkg.name, "@degu-ports/space-war");
  assert.equal(appPkg.dependencies?.["@degu-gfx/core"], expectedPackageUrl);
});

test("single root lockfile locks @degu-gfx/core to verified URL and integrity", async () => {
  const lockfile = await readJson(resolve(repoRoot, "package-lock.json"));
  const pkgEntry = lockfile.packages?.["node_modules/@degu-gfx/core"];
  assert.ok(pkgEntry, "node_modules/@degu-gfx/core entry missing in root package-lock.json");
  assert.equal(pkgEntry.version, "0.1.0-rc.1");
  assert.equal(pkgEntry.resolved, expectedPackageUrl);
  assert.equal(pkgEntry.integrity, expectedIntegrity);

  await assert.rejects(() => readFile(resolve(appDir, "package-lock.json")));
});

test("real @degu-gfx/core package resolves from apps/space-war public facade", async () => {
  const resolvedEntry = import.meta.resolve("@degu-gfx/core", new URL("../apps/space-war/package.json", import.meta.url).href);
  const mod = await import(resolvedEntry);

  assert.equal(typeof mod.createView, "function");
  assert.equal(typeof mod.DeguError, "function");

  const err = new mod.DeguError("GPU_UNAVAILABLE", "missing adapter");
  assert.equal(err.code, "GPU_UNAVAILABLE");
  assert.equal(err.name, "DeguError");
});

test("app sources never import sibling repos, internal dist paths, or file specs", async () => {
  const files = [...(await listSourceFiles(resolve(appDir, "src"))), resolve(appDir, "vite.config.mjs")];
  const forbidden = [
    /@degu-gfx\/core\/dist/,
    /\.\.\/\.\.\/\.\.\/degu/,
    /\.\.\/\.\.\/\.\.\/space_war/,
    /["']file:/,
    /degu_web\.js/,
    /degu_web_bg\.wasm/,
  ];

  for (const file of files) {
    const content = await readFile(file, "utf8");
    for (const pattern of forbidden) {
      assert.doesNotMatch(content, pattern, `forbidden reference ${pattern} in ${file}`);
    }
  }
});
