import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";

const repoRoot = resolve(import.meta.dirname, "..");
const appDir = resolve(repoRoot, "apps/space-war");
const expectedVersion = "0.1.0";
const expectedResolvedUrl =
  "https://registry.npmjs.org/@degu-gfx/core/-/core-0.1.0.tgz";
const expectedIntegrity =
  "sha512-OXLzYyMdmwwB8tPvcP1OsQRi5LooG4qJLPzRxoztVfogVsa1MiFb8m6kCUf01Cl+16qmhfHSo3MRkmz5OBw0zQ==";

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
  assert.equal(appPkg.dependencies?.["@degu-gfx/core"], expectedVersion);
  assert.match(
    appPkg.dependencies?.["@degu-gfx/core"] ?? "",
    /^\d+\.\d+\.\d+$/,
    "runtime dependency @degu-gfx/core must be an exact published version",
  );
});

test("single root lockfile locks @degu-gfx/core to npm registry version and integrity", async () => {
  const lockfile = await readJson(resolve(repoRoot, "package-lock.json"));
  const workspaceEntry = lockfile.packages?.["apps/space-war"];
  assert.equal(workspaceEntry?.dependencies?.["@degu-gfx/core"], expectedVersion);

  const pkgEntry = lockfile.packages?.["node_modules/@degu-gfx/core"];
  assert.ok(pkgEntry, "node_modules/@degu-gfx/core entry missing in root package-lock.json");
  assert.equal(pkgEntry.version, expectedVersion);
  assert.equal(pkgEntry.resolved, expectedResolvedUrl);
  assert.equal(pkgEntry.integrity, expectedIntegrity);

  for (const [pkgPath, entry] of Object.entries(lockfile.packages ?? {})) {
    const resolved = entry?.resolved;
    if (typeof resolved === "string") {
      assert.doesNotMatch(
        resolved,
        /github\.com\/sebastianolmos\/degu\/releases\/download|0\.1\.0-rc\.1/i,
        `stale RC tarball reference in lockfile entry ${pkgPath}: ${resolved}`,
      );
    }
  }

  const installedPkg = await readJson(resolve(repoRoot, "node_modules/@degu-gfx/core/package.json"));
  assert.equal(installedPkg.name, "@degu-gfx/core");
  assert.equal(installedPkg.version, expectedVersion);
  assert.equal(installedPkg.license, "MIT");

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
