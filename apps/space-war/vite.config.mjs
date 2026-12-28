import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const appRoot = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(appRoot, "../../dist/space-war");

export default defineConfig({
  root: appRoot,
  base: "./",
  optimizeDeps: {
    // Keep the wasm-bindgen target-web glue unbundled so its relative .wasm URL stays intact in dev.
    exclude: ["@degu-gfx/core"],
  },
  build: {
    outDir,
    emptyOutDir: true,
    target: "es2022",
  },
});
