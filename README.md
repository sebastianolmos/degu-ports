# degu-ports

Playable browser ports of `solmos.dev` graphics projects, built with TypeScript, WebGPU, and [DEGU](https://github.com/sebastianolmos/degu).

The educational gallery remains in the DEGU repository, the Hugo portfolio remains in `solmos.dev`, and original project repositories stay untouched.

## Current status

- `apps/space-war` (`@degu-ports/space-war`): playable TypeScript/WebGPU browser port of Space War (increments `I1`–`I5` complete).
- Target public URL: `https://play.solmos.dev/space-war/` (supports `?embed=1` and `?lang=es|en`).
- Original sprite sheets under `apps/space-war/public/sprites/` are preserved verbatim.
- `apps/space-war/docs/`: Space War audit [reference](apps/space-war/docs/reference.md), [verification matrix](apps/space-war/docs/verification.md), and five-increment [roadmap](apps/space-war/docs/roadmap.md).

## Requirements

- Node.js `24` for CI (`.nvmrc` is set to `24`; `engines.node` requires `>=24.0.0`).
- On Windows PowerShell, use `npm.cmd` if execution policy blocks `npm.ps1`.
- While `@degu-gfx/core` is installed from a direct GitHub release tarball URL, npm 12+ requires opting in per command:

```bash
npm ci --allow-remote=root
```

On npm 10/11 (including standard Node 24 bundles), `npm ci` runs without that flag. Do not commit `.tgz` archives or disable integrity checks.

## Commands

Run all commands from the repository root:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite dev server for `apps/space-war` on `127.0.0.1` |
| `npm run typecheck` | Run strict TypeScript checks across workspaces |
| `npm test` | Run package contract, integration, production artifact, and preview tests |
| `npm run build` | Rebuild `dist/space-war/` and `dist/index.html` without deleting unrelated files in `dist/` |
| `npm run preview` | Serve the complete `dist/` tree on `127.0.0.1` with trailing-slash redirects |

## Build layout and safe regeneration

`npm run build` outputs:

- `dist/index.html` — minimal landing page linking relatively to `./space-war/` (does not import the game).
- `dist/space-war/` — Vite production build with `base: "./"`, its JS/CSS bundles, one `.wasm` module from `@degu-gfx/core`, and `sprites/*.png`.

Only `dist/space-war/` is emptied during its own Vite build (`emptyOutDir: true` scoped to that subfolder), and `dist/index.html` is overwritten in place. Unrelated files or sibling port folders already present in `dist/` are preserved.

## Repository layout

- `apps/space-war/` — standalone TypeScript/WebGPU Space War port (`@degu-ports/space-war`).
- `apps/space-war/docs/` — Space War audit [reference](apps/space-war/docs/reference.md), [verification matrix](apps/space-war/docs/verification.md), and [roadmap](apps/space-war/docs/roadmap.md).
- `apps/space-war/public/sprites/` — seven original sprite sheets (do not rename, regenerate, or overwrite).
- `landing/index.html` — source template for the minimal root landing page.
- `scripts/build.mjs` — per-app build orchestrator that preserves unrelated `dist/` entries.
- `scripts/preview.mjs` — static preview server enforcing trailing slashes and proper MIME types.
- `tests/` — root-level package integrity and production output tests.
- `docs/architecture.md` — pinned versions, hashes, routes, responsibilities, and migration plan.

## Asset licensing

Asset licensing and redistribution terms for `apps/space-war/public/sprites/` are pending confirmation (TBD). Do not assume or add open-source license permissions for those images until documented by the author.
