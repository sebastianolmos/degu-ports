# Architecture

`degu-ports` is an npm workspaces monorepo hosting standalone TypeScript/WebGPU browser ports built on the public `@degu-gfx/core` facade. Each port is served under its own subpath of `https://play.solmos.dev/`.

## Pinned sources and dependencies

### Reference commits (read-only)

| Repository | Purpose | Commit SHA |
| --- | --- | --- |
| `sebastianolmos/space_war` | Original Space War project and sprite sheets | `d33210c8d4358f22b9457c5f27e60221b65a9b8f` |
| `sebastianolmos/degu` | Historical DEGU audit source matching `@degu-gfx/core@0.1.0-rc.1` | `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` |

### Runtime SDK (`apps/space-war`)

| Field | Value |
| --- | --- |
| Package | `@degu-gfx/core` |
| Version | `0.1.0` (exact pin, no range prefix) |
| Source | Public npm registry (`https://www.npmjs.com/package/@degu-gfx/core`) |
| License (package metadata) | `MIT` |
| Resolved registry tarball | `https://registry.npmjs.org/@degu-gfx/core/-/core-0.1.0.tgz` |
| Registry shasum (SHA-1) | `77638a185b1629314d8eee7e375e828a5cd2321a` |
| Lockfile integrity (SHA-512) | `sha512-OXLzYyMdmwwB8tPvcP1OsQRi5LooG4qJLPzRxoztVfogVsa1MiFb8m6kCUf01Cl+16qmhfHSo3MRkmz5OBw0zQ==` |

Tarballs are never committed to Git, and integrity checks are never disabled. No dependency in `package.json` or `package-lock.json` points to the historical GitHub Releases prerelease tarball.

### Historical RC baseline (preserved evidence)

Before migrating to `@degu-gfx/core@0.1.0` on the public npm registry, Space War increments `I1`–`I5` were built and verified against the historical prerelease (retained on GitHub Releases for provenance):

| Field | RC Value (`0.1.0-rc.1`) |
| --- | --- |
| Release URL | `https://github.com/sebastianolmos/degu/releases/download/v0.1.0-rc.1/degu-gfx-core-0.1.0-rc.1.tgz` |
| Verified tarball SHA-256 | `5b4e7068fc461f18ab994572ca2040212897c2a787833b2a8bba117926f4eb75` |
| Lockfile integrity (SHA-512) | `sha512-MwpUrgdRSYM+z65XRhz3kAySPsDvKtQx6SmDPh3X+N0PCR044akDooXdteGA8ESr4bVYcXgnE+CtQQYZMx1BTg==` |
| Baseline commit (`degu-ports`) | `6226c63` (`51/51` automated tests passing, `typecheck` clean) |
| RC `dist/index.html` | `2,432` bytes (`sha256: b00070929b752b5479551c6dfb5729eecdaecb00d1639f9f3f83da3ce4ed2452`) |
| RC `dist/space-war/index.html` | `409` bytes (`sha256: 03bbc4f8db44ecebdb6de3b80718a08e2fb18aa6c57bf4275a455d70fbc56cb2`) |
| RC `dist/space-war/assets/index-DZM0OnqG.js` | `80,652` bytes (`sha256: 4780cce4b9adc9bffc61c35ceae4cd7f38fbfff94c5b93f926db075e3d36998f`) |
| RC `dist/space-war/assets/degu_web-DRYY5zvo.js` | `53,621` bytes (`sha256: e59e4bfafded61ad2c285030799371351cddad06b9a6fd0a7ac617bcd421dabd`) |
| RC `dist/space-war/assets/degu_web_bg-DWuOnQSd.wasm` | `5,896,526` bytes (`sha256: 9ce26e6bbb78f27b0ee0b7bfa11a447828d1a08d2d2009c10c4af820c94de79a`) |
| RC `dist/space-war/assets/index-CIlGoLKA.css` | `6,361` bytes (`sha256: 49d96e73860498a94f35d36e38efd370229358a67d8df431a6662ce7d646e195`) |

### Tooling pins

| Tool | Pinned version |
| --- | --- |
| CI Node.js target | `24` (`.nvmrc`; `engines.node >= 24.0.0`) |
| `typescript` | `5.9.3` |
| `vite` | `7.3.8` |

There is a single `package-lock.json` at the repository root. Workspaces are scoped to `["apps/*"]`. Root `package.json` declares no runtime dependencies; each app declares `@degu-gfx/core` directly. Because all dependencies resolve from the public npm registry, `npm ci` runs on npm 10–12+ without `--allow-remote=root` or `.npmrc` overrides.

## Route and mode contract

| Surface | URL / Path | Behavior |
| --- | --- | --- |
| Monorepo landing | `/` (`dist/index.html`) | Minimal static HTML with relative link `./space-war/`. Never imports game JS or Wasm. |
| Space War standalone | `https://play.solmos.dev/space-war/` (`dist/space-war/`) | Shows title, navigation back to `../`, link to the original repository, language toggle, explicit WebGPU init/retry/dispose controls, gameplay controls (pause, restart, hitboxes, enemy count `N`, optional touch controls), and viewport metrics. |
| Space War embedded | `https://play.solmos.dev/space-war/?embed=1` | Hides top navigation and side panel, fits the `600×900` logical frame inside the iframe viewport, and exposes a fullscreen toggle with graceful fallback feedback. |
| Language selection | `?lang=es` or `?lang=en` | Sets `document.documentElement.lang` and selects Spanish or English UI copy. Unknown or omitted values fall back to `navigator.language` (`es*` -> `es`, otherwise `en`). |
| Trailing slash | `/space-war` -> `301` `/space-war/` | Required so relative asset paths (`./assets/...`, `./sprites/...`) resolve correctly. Query parameters are preserved on redirect. |

`apps/space-war/vite.config.mjs` sets `root` to `apps/space-war`, `base: "./"`, and `optimizeDeps.exclude: ["@degu-gfx/core"]` so `wasm-bindgen`'s relative `.wasm` URL resolution stays intact in dev and production builds. All future runtime asset URLs must be constructed through `resolveAssetUrl()` using `import.meta.env.BASE_URL`.

## Build regeneration strategy

`npm run build` executes `scripts/build.mjs`:

1. Runs Vite build for `@degu-ports/space-war`, writing to `dist/space-war/` with `emptyOutDir: true` scoped strictly to that subdirectory.
2. Ensures `dist/` exists and copies `landing/index.html` and `landing/favicon.svg` to `dist/`.

Unrelated files or sibling app directories inside `dist/` are never deleted.

## Deployment (`play.solmos.dev`)

Production publishing runs through GitHub Actions in `.github/workflows/pages.yml` using GitHub Pages (`Settings → Pages → Build and deployment → Source → GitHub Actions`) with the custom domain `play.solmos.dev` (`CNAME` `play` → `sebastianolmos.github.io`, with `Enforce HTTPS` enabled so WebGPU runs in a secure context).

- **Pull requests and non-`main` runs (`check` job):** Install with `npm ci` on the Node version pinned in `.nvmrc`, then run `npm run typecheck`, `npm run build`, and `npm test` (build runs before tests because `tests/dist.test.mjs` validates `dist/`), followed by a generic static check confirming `dist/index.html` and `dist/<slug>/index.html` exist for every app under `apps/*/`. Pull requests never deploy.
- **Pushes to `main` and manual `workflow_dispatch` on `main` (`deploy` job):** Upload the verified `dist/` tree via `actions/upload-pages-artifact` and publish it to the `github-pages` environment via `actions/deploy-pages` under a serialized `pages` concurrency group (`cancel-in-progress: false`).
- **Custom domain management:** With GitHub Actions as the Pages source, `play.solmos.dev` is managed in repository Pages settings rather than via a committed `CNAME` file in `dist/`.
- **Adding new ports incrementally:** Create `apps/<slug>/` (`base: "./"`, `outDir: "../../dist/<slug>"`), register its workspace build in `scripts/build.mjs`, add a relative `./<slug>/` link in `landing/index.html`, and extend `package.json` (`test`) and `tests/dist.test.mjs` for the new port. Merging to `main` automatically validates and republishes the full `dist/` tree without editing `.github/workflows/pages.yml`.

## Responsibility split

| System | Owns |
| --- | --- |
| Original repositories (`sebastianolmos/space_war`, etc.) | Canonical historical code, assignments, and original source assets (read-only reference). |
| `DEGU` (`@degu-gfx/core`) | Rust/wgpu renderer, WebAssembly bridge, TypeScript public facade, and educational gallery. |
| `degu-ports` (`apps/*`) | Browser port applications, game logic, localized UI, embed/standalone shells, packaging, and integration tests. |
| `solmos.dev` (Hugo portfolio) | Project writeups and on-demand iframe embedding of `play.solmos.dev/<port>/` (never eagerly imports game bundles). |

## Runtime lifecycle (`apps/space-war`)

The Space War browser port implements the full playable loop on top of the web integration shell:

- Responsive `600×900` logical frame (`aspect-ratio: 2 / 3`) framed via `Camera2d` + `setSceneClip` and converted to physical pixels using `devicePixelRatio`.
- Explicit initialization via user action (module import never mounts WebGPU or creates a view) with single-upload registration of the 7 original sprite sheets.
- Fixed `60 Hz` `TimeStepper` simulation, keyboard + optional multi-contact `VirtualGamepad` touch controls, collider overlays, linear-RGB group grayscale endgames, and zero-reload restart.
- Actionable localized error states for `GPU_UNAVAILABLE`, `DEVICE_LOST`, `SURFACE_ERROR`, `TEXTURE_LOAD_FAILED`, `INVALID_TEXTURE`, and fallback errors with retry support.
- `ResizeObserver`, `window.resize`, `visibilitychange`, `blur`, and zero-size suspension/auto-pause.
- Idempotent `dispose()` (including late-mount cancellation if disposed while `createView()` or asset loading is pending) and `pagehide` teardown.

## Documentation and assets

- `apps/space-war/docs/` holds the Space War audit reference, verification matrix, and five-increment roadmap.
- Asset licensing for the seven sprite sheets under `apps/space-war/public/sprites/` (`BG_nebulae_sheet.png`, `enemies_sheet.png`, `gameover_sheet.png`, `planets_sheet.png`, `playerSheet.png`, `stars_sheet.png`, `win_sheet.png`) is **TBD**. Do not invent or assign redistribution permissions here until confirmed by the author.

## Migration from RC tarball to npm registry (completed)

`@degu-ports/space-war` migrated from the `v0.1.0-rc.1` GitHub Releases tarball to exact `@degu-gfx/core` `0.1.0` on the public npm registry:

1. Replaced the tarball URL in `apps/space-war/package.json` with exact `"0.1.0"`.
2. Regenerated the single root `package-lock.json` and verified `version`, `resolved`, and SHA-512 `integrity` against the registry.
3. Updated `tests/package.test.mjs`, `docs/architecture.md`, `README.md`, and `AGENTS.md` to enforce the registry pin and remove the temporary `--allow-remote=root` workaround while preserving the historical RC evidence above.
4. Kept `apps/space-war/src/` unchanged (the public TypeScript facade surface remained identical between `0.1.0-rc.1` and `0.1.0`).
