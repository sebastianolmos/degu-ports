# Working on degu-ports

This repository hosts standalone browser ports of `solmos.dev` projects built with TypeScript, WebGPU, and the public `@degu-gfx/core` facade.

## Hard boundaries

- Work strictly inside this repository. Do not modify sibling repositories, original projects, or DEGU.
- Do not commit, push, release, deploy, or add CI publishing workflows unless explicitly authorized.
- Never import sibling source trees, internal package `dist/` paths, gallery files, `file:` dependencies, Rust crates, submodules, extra engines, or alternate Wasm modules.
- Do not commit `.tgz` archives or record private absolute paths in tracked files.
- Keep original sprite sheets in `apps/space-war/public/sprites/` untouched (no renaming, regeneration, or overwriting).
- Write code, comments, and tracked docs in English. Game-visible UI text must support both Spanish and English (`?lang=es|en`). Reply in the user's language in chat.
- Do not disable integrity checks or request credentials in chat.

## Commands

Use `npm.cmd` on Windows PowerShell if `npm.ps1` is blocked.

- Install: `npm ci` (on npm 12+ while `@degu-gfx/core` uses a release URL: `npm ci --allow-remote=root`)
- Dev: `npm run dev`
- Typecheck: `npm run typecheck`
- Test: `npm test`
- Build: `npm run build` (updates `dist/index.html` and `dist/space-war/` without clearing unrelated `dist/` entries)
- Preview: `npm run preview` (serves `dist/` with trailing-slash redirects)

## What to read

| Task | Read first |
| --- | --- |
| Analyze architecture, pins, or routes | `docs/architecture.md`, `package.json`, `apps/space-war/package.json` |
| Plan an increment for a port | `docs/architecture.md`, [`apps/space-war/docs/reference.md`](apps/space-war/docs/reference.md), [`apps/space-war/docs/verification.md`](apps/space-war/docs/verification.md), and [`apps/space-war/docs/roadmap.md`](apps/space-war/docs/roadmap.md) |
| Implement an approved increment | Relevant `apps/space-war/src/` modules, `apps/space-war/vite.config.mjs`, and public `@degu-gfx/core` types |
| Verify changes | `tests/package.test.mjs`, `tests/dist.test.mjs`, `apps/space-war/test/integration.test.mjs` |

## Increment protocol

Work one explicitly approved increment at a time:

1. Inspect `git status`, `docs/architecture.md`, and the target files before editing.
2. Execute only the approved scope; avoid premature shared abstractions or placeholder apps.
3. Run `typecheck`, `build`, and `test`, and verify artifacts from `dist/` under `/space-war/`.
4. Report exact automated results, what was tested with real WebGPU versus what remains pending, and stop for review before starting the next increment.
