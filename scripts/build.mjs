import { copyFile, mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptsDir, "..");
const distDir = resolve(repoRoot, "dist");
const landingSource = resolve(repoRoot, "landing/index.html");
const landingTarget = resolve(distDir, "index.html");
const faviconSource = resolve(repoRoot, "landing/favicon.svg");
const faviconTarget = resolve(distDir, "favicon.svg");

function runNpmBuild(workspace) {
  return new Promise((resolvePromise, rejectPromise) => {
    const isWindows = process.platform === "win32";
    const command = isWindows ? (process.env.ComSpec ?? "cmd.exe") : "npm";
    const args = isWindows
      ? ["/d", "/s", "/c", "npm.cmd", "run", "build", `--workspace=${workspace}`]
      : ["run", "build", `--workspace=${workspace}`];
    const child = spawn(command, args, {
      cwd: repoRoot,
      stdio: "inherit",
      shell: false,
    });
    child.on("error", rejectPromise);
    child.on("exit", (code) => {
      if (code === 0) resolvePromise();
      else rejectPromise(new Error(`Build failed for ${workspace} with exit code ${code ?? "null"}.`));
    });
  });
}

// Build each app into its own dist/<slug>/ directory without deleting unrelated files in dist/.
await runNpmBuild("@degu-ports/space-war");
await mkdir(distDir, { recursive: true });
await copyFile(landingSource, landingTarget);
await copyFile(faviconSource, faviconTarget);
console.log("Updated dist/index.html, dist/favicon.svg, and dist/space-war/ without clearing unrelated files in dist/.");
