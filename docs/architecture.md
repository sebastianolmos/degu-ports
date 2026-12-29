# Architecture

`degu-ports` is an npm workspaces monorepo hosting standalone TypeScript/WebGPU browser ports built on the public `@degu-gfx/core` facade. Each port is served under its own subpath of `https://play.solmos.dev/`.

## Pinned sources and dependencies

### Reference commits (read-only)

| Repository | Purpose | Commit SHA |
| --- | --- | --- |
| `sebastianolmos/space_war` | Original Space War project and sprite sheets | `d33210c8d4358f22b9457c5f27e60221b65a9b8f` |
| `sebastianolmos/degu` | DEGU source matching `@degu-gfx/core@0.1.0-rc.1` | `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` |

### Runtime SDK (`apps/space-war`)

| Field | Value |
| --- | --- |
| Package | `@degu-gfx/core` |
| Version | `0.1.0-rc.1` |
| License (package metadata) | `MIT` |
| Release URL | `https://github.com/sebastianolmos/degu/releases/download/v0.1.0-rc.1/degu-gfx-core-0.1.0-rc.1.tgz` |
| Verified SHA-256 | `5b4e7068fc461f18ab994572ca2040212897c2a787833b2a8bba117926f4eb75` |
| Lockfile integrity (SHA-512) | `sha512-MwpUrgdRSYM+z65XRhz3kAySPsDvKtQx6SmDPh3X+N0PCR044akDooXdteGA8ESr4bVYcXgnE+CtQQYZMx1BTg==` |

The tarball is never committed to Git. Verification checks the downloaded archive bytes with SHA-256 before trusting the lockfile entry's SHA-512 integrity.

### Tooling pins

| Tool | Pinned version |
| --- | --- |
| CI Node.js target | `24` (`.nvmrc`; `engines.node >= 24.0.0`) |
| `typescript` | `5.9.3` |
| `vite` | `7.3.8` |

There is a single `package-lock.json` at the repository root. Workspaces are scoped to `["apps/*"]`. Root `package.json` declares no runtime dependencies; each app declares `@degu-gfx/core` directly.

### npm 12 remote URL note

npm 12 defaults `allow-remote` to `none`. Installing the release URL on npm 12+ requires opting in explicitly via `npm ci --allow-remote=root` (allowing only URLs declared directly in project `package.json` files). No `.npmrc` overrides or disabled integrity checks are committed.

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
2. Ensures `dist/` exists and copies `landing/index.html` to `dist/index.html`.

Unrelated files or sibling app directories inside `dist/` are never deleted.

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

## Future migration to npm registry

When `@degu-gfx/core` is published to npm:

1. Replace the tarball URL in `apps/space-war/package.json` with the exact published version (e.g. `"0.1.0"` — no range prefix unless explicitly decided).
2. Regenerate the root `package-lock.json` via `npm install` and verify the resolved registry URL and integrity hash.
3. Update `tests/package.test.mjs` and this document to reference the exact npm version and remove the temporary `--allow-remote=root` note once no remote URL dependencies remain.
4. Keep `apps/space-war/src/` unchanged unless public `@degu-gfx/core` API changes require updates.
