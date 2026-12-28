# Space War — Implementation Roadmap

This roadmap partitions the `apps/space-war` browser port into **exactly five playable or visually verifiable increments** (`I1`–`I5`). Each increment is scoped for one explicit approval and verification cycle under the repository increment protocol in [AGENTS.md](../../../AGENTS.md).

Related documents:

- Original audit, parameters, and DEGU gap analysis: [reference.md](./reference.md)
- Verification matrix and determinism protocol: [verification.md](./verification.md)
- Monorepo architecture and route contract: [architecture.md](../../../docs/architecture.md)

---

## 1. Five-Increment Overview

| Inc | Title | Dependencies | Core Corrections Included | Verification IDs |
| --- | --- | --- | --- | --- |
| **I1** | Camera, atlases, layout, and animated background | Existing web probe (`apps/space-war/src/`) | Single-upload atlases (`DEV-5`), black playfield clear | `SW-I1-01` .. `SW-I1-04` |
| **I2** | Player, keyboard, fixed 60 Hz timing, shooting, HUD, and pause | `I1` | Fixed 60 Hz simulation (`COR-03`), release-`P` movement fix (`COR-02`) | `SW-I2-01` .. `SW-I2-08` |
| **I3** | Waves, enemy projectiles, collisions, damage, and hitboxes | `I2` | Wave-count fix at remaining 6 (`COR-01`), Enemy 2 zero-division guard (`DEV-1`) | `SW-I3-01` .. `SW-I3-11` |
| **I4** | Endgames, effects, final corrections, and restart | `I3` | Linear-RGB group grayscale without shader recompile (`DEV-5`), endgame priority/pause (`DEV-2`, `DEV-3`) | `SW-I4-01` .. `SW-I4-04` |
| **I5** | Touch controls, phone layout adaptation, embed integration, and full regression | `I4` | — (touch, mobile UX, embed, full regression) | `SW-I5-01` .. `SW-I5-06` |

---

## 2. Increment Specifications

### I1 — Camera, Atlases, Layout, and Animated Background

- **Status:** Completed and approved (`8ed580b9`). Automated checks passed (`typecheck`, `build`, `20 / 20` tests, `/space-war/` preview route & 7 PNG MIME checks) and manual real-WebGPU visual review approved by developer (2026-12-28) for `SW-I1-01`..`SW-I1-04`. See [active.md](./active.md) and [verification.md](./verification.md).
- **Dependencies:** Existing `apps/space-war` WebGPU probe (`config.ts`, `viewport.ts`, `view-controller.ts`, `i18n.ts`, `main.ts`) and untouched sprite sheets in `apps/space-war/public/sprites/`.
- **Scope:**
  - Replace the probe clear color with pure black `[0, 0, 0, 1]` and frame the `600×900` logical world uniformly with `Camera2d([600, 900])` + `setSceneClip`.
  - Load all 7 PNG sprite sheets asynchronously through `resolveAssetUrl()` with abort-on-dispose and actionable localized load-error/retry recovery; register each sheet **once** (`7` `registerSpriteImage` calls) and encode the complete `PixelRect` atlas table from [reference.md §4.3](./reference.md#43-complete-atlas-slicing-table-createframes).
  - Implement a reusable `RandomSource` interface, `Transform2d` composition helpers, and remainder-preserving (`>=`, matching DEGU `021`, `DEV-8`) atlas frame-animation playback (`nearest` filtering, `blend` alpha).
  - Build and animate the 3 vertical procedural parallax background layers (`Nebulae` 3 with `uniformScale`, `Stars` 12 rows of 3–6 twinkling stars at `2..8 fps`, `Planets` 5) at the exact `1 : 2 : 4` speed ratio (`15 : 30 : 60 px/s`) with gapless recycling and an explicit `requestAnimationFrame` loop managed cleanly on resize/zero-size/dispose.
- **Exclusions:** No player ship, no keyboard gameplay controls, no fixed-60 Hz `TimeStepper` gameplay normalization yet (simple preview delta or I1 animation tick only), no enemies, no collisions, no HUD, no endgames, no touch gamepad.
- **Verification IDs:** `SW-I1-01`, `SW-I1-02`, `SW-I1-03`, `SW-I1-04`.
- **Required DEGU APIs & Reference Demos:**
  - Public `@degu-gfx/core`: `createView`, `createCamera2d`, `setSceneClip`, `registerSpriteImage`, `releaseSpriteImage`, `setSprites`, `DeguError`.
  - DEGU TS demos: `011` (`orthographic-view.ts`), `015` (`sprites-and-alpha.ts`), `021` (`atlas-playback.ts`), `022` (`scrolling-layers.ts`).
- **Observable Check:** Clicking Initialize WebGPU displays the framed `600×900` black spacefield with smoothly scrolling nebulae, twinkling multicolored star rows, and planets moving at three distinct speeds across wide, narrow, and HiDPI resizes without sprite seams or gaps.
- **Closure Condition:** `npm run typecheck`, `npm run build`, and `npm test` pass with new unit tests for atlas `PixelRect` bounds, parallax recycling/ratios, and async load abort/failure handling; `dist/space-war/` verified via preview server; real-WebGPU visual check of `SW-I1-01`..`03` logged (or explicitly marked pending developer run).

---

### I2 — Player, Keyboard, Fixed 60 Hz Timing, Shooting, HUD, and Pause

- **Status:** Completed and approved (base `8ed580b9`). Automated checks passed (`typecheck`, `build`, `26 / 26` tests, `/space-war/` preview route & 7 PNG MIME checks) and manual real-WebGPU visual review approved by developer (2026-12-28) for `SW-I2-01`..`SW-I2-08`. See [active.md](./active.md) and [verification.md](./verification.md).
- **Dependencies:** `I1` (framed `600×900` camera, atlas registry, background layers, render loop).
- **Scope:**
  - **Timing normalization (`COR-03`):** Integrate DEGU `createTimeStepper()` in `"fixed"` mode (`1/60 s` step, `100 ms` max elapsed cap, `reset()` on interruption/resize-from-zero/visibility return) so all simulation physics, timers, and animations run at identical 60 Hz cadence across 60/120/144 Hz displays.
  - Implement a self-contained browser input host adapter feeding DEGU `createInput()` (`focus`/`blur`, `keydown`/`keyup`, `visibilitychange`, `pagehide`/`pageshow`, `ResizeObserver`, DPR changes).
  - Add the player ship at `(0, -0.5)` with `WASD` acceleration (`0.01/tick`), symmetric opposite-key cancellation on both axes (`A+D -> 0`, `W+S -> 0`, `DEV-4`), speed cap (`0.7`), friction (`0.985/tick` when idle), bounds clamping (`x ∈ [-0.95, 0.95]`, `y ∈ [-0.95, 0.92]`), and `"slow"`/`"fast"` animations at exact `12 fps` (`DEV-8`).
  - Add held-`Space` shooting (`0.4 s` reload, immediate first shot, `+0.06` Y offset, `1.5` speed, despawn at `y > 1.2`) and the 3 blue hearts HUD at bottom-left (`x = -0.90, -0.75, -0.60; y = -0.90`) rendered above all actors.
  - Add manual Pause (`P` key + localized Pause/Resume DOM button), **fixing the release-`P` left-movement bug (`COR-02`)**, automatic pause on visibility loss/blur/zero-size (zero background simulation advance), and `Esc` keyboard exit from canvas focus.
- **Exclusions:** No enemies, no enemy bullets, no collisions/damage/heart loss, no `Tab` hitboxes, no Game Over / Victory screens, no Restart yet, no virtual gamepad.
- **Verification IDs:** `SW-I2-01`, `SW-I2-02`, `SW-I2-03`, `SW-I2-04`, `SW-I2-05`, `SW-I2-06`, `SW-I2-07`, `SW-I2-08`.
- **Required DEGU APIs & Reference Demos:**
  - Public `@degu-gfx/core`: `createTimeStepper` (`setMode("fixed")`, `setPaused`, `reset`, `advance`), `createInput` (`push`, `read`, `resetPointer`, `canvasPosition`), `setSprites`.
  - DEGU TS demos & host reference: `010` (`input-recovery.ts`), `013` (`independent-clocks.ts`), `022` (`scrolling-layers.ts`), `demos/rust/web/canvas-host.mjs` & `canvas-input.mjs` (reference only, never imported).
- **Observable Check:** Player flies smoothly with space-like inertia inside the `600×900` frame, fires steady blue bolts while holding `Space`, keeps moving left after pressing/releasing `P`, freezes cleanly on `P` or tab switch with zero catch-up jump, exits canvas keyboard focus on `Esc`, and always sees 3 blue hearts in the lower-left corner.
- **Closure Condition:** `typecheck`, `build`, `test` pass with headless deterministic tests for 60/120/144 Hz equivalence (`SW-I2-01`), physics/bounds/cooldown (`SW-I2-02..03`), `P`-release fix (`SW-I2-06`), auto-pause & blur recovery (`SW-I2-07`), and `Esc` focus exit (`SW-I2-08`); `dist/` verified; real-WebGPU check logged or explicitly marked pending.

---

### I3 — Waves, Enemy Projectiles, Collisions, Damage, and Hitboxes

- **Status:** Completed and approved (base `887039d0`). Automated checks passed (`typecheck`, `build`, `37 / 37` tests, `/space-war/` preview routes & 7 PNG MIME checks) and manual real-WebGPU visual review approved by developer (2026-12-28) for `SW-I3-01`..`SW-I3-11`. See [active.md](./active.md) and [verification.md](./verification.md).
- **Dependencies:** `I2` (fixed 60 Hz simulation loop, player ship, player bullets, 3-heart HUD, keyboard input, `Esc` focus exit).
- **Scope:**
  - Implement all 3 enemy archetypes (`Enemy 0` red diagonal volley + shifting safe lane + lone-enemy alternating safe zone, `Enemy 1` orange clockwise rectangle patrol, `Enemy 2` pink accelerating elliptical orbit), enemy entry activation at `y < 0.95`, enemy bullets (`rotation = π`, despawn `y < -1.1`), and 9-frame enemy / 6-frame bullet explosions.
  - **Wave count correction (`COR-01`, `DEV-7`) & zero-division guard (`DEV-1`):** When `remaining === 6` (both initial `N = 6` and mid-run waves leaving `6`), filter eligible wave archetypes to `{Enemy 0 (5), Enemy 1 (6)}` so `ENEMIES_LEFT` never underflows and canonical formation sizes are preserved; guard `enemies.length === 0` in Enemy 2 angular speed so defeating a final Enemy 2 wave never divides by zero.
  - Add localized web enemy-count (`N`) configuration input (validated integer `1..99`, default `15`) with quick-access preset for `N = 3` (`DEV-7`).
  - Implement aspect-corrected circle-circle collisions (`Player_Bullets` vs `Enemies`, `Enemy_Bullets` vs `Player`, zero ship-vs-ship damage), player `1.5 s` hurt invulnerability (`"hurt"` blink), rightmost heart removal on hit, and exact back-to-front layer ordering (`Nebulae -> Stars -> Planets -> Enemy_Bullets -> Enemies -> Player -> Player_Bullets -> Hearts`).
  - Add `Tab` hitbox toggle during active focused gameplay (preventing default only when focused and active, without keyboard trap thanks to `Esc`) plus an equivalent localized Hitboxes DOM button, rendering translucent green (`[0, 1, 0, 0.4]`) circles via `setColliderOverlays2d` strictly for active collidable entities (`canCollide === true`, `DEV-6`).
- **Exclusions:** No player death explosion completion -> grayscale `YOU DIED` sequence, no Victory `You Win!` banner or ship exit, no full in-page Restart (new `N` can mount/apply on start or wait for I4 Restart — note: I3 stops cleanly on reaching `health == 0` or `enemiesAmount == 0` with an interim status readout until I4 adds the endgame sequences and Restart), no virtual gamepad.
- **Verification IDs:** `SW-I3-01`, `SW-I3-02`, `SW-I3-03`, `SW-I3-04`, `SW-I3-05`, `SW-I3-06`, `SW-I3-07`, `SW-I3-08`, `SW-I3-09`, `SW-I3-10`, `SW-I3-11`.
- **Required DEGU APIs & Reference Demos:**
  - Public `@degu-gfx/core`: `setSprites`, `setColliderOverlays2d` (`shape: "circle"`, linear RGBA, `<= 256` cap).
  - DEGU TS demos: `021` (`atlas-playback.ts`), `023` (`collision-circles.ts`).
- **Observable Check:** Launching with `N = 3`, `5`, `6`, `7`, or `11` spawns exact enemy totals across all 3 archetypes; enemy patterns, volleys, explosions, heart loss, and 1.5 s red/blue hurt blinking work visually; pressing `Tab` (while active) or clicking Hitboxes overlays crisp green circular hitboxes aligned to ships and bullets.
- **Closure Condition:** `typecheck`, `build`, `test` pass with headless deterministic tests covering `SW-I3-01`..`11` (explicitly asserting `N = 3, 5, 6, 7`, mid-run `remaining == 6`, and final Enemy 2 wave zero-division safety); `dist/` verified; real-WebGPU combat and hitbox check logged or marked pending.

---

### I4 — Endgames, Effects, Final Corrections, and Restart

- **Status:** Completed and approved (base `67d72233`). Automated checks passed (`typecheck`, `build`, `43 / 43` tests, `/space-war/` preview routes & 7 PNG MIME checks) and manual real-WebGPU visual review approved by developer (2026-12-28) for `SW-I4-01`..`SW-I4-04`. See [active.md](./active.md) and [verification.md](./verification.md).
- **Dependencies:** `I3` (complete combat loop, wave depletion, heart loss to 0, hitboxes).
- **Scope:**
  - Switch sprite submission to `setSpriteGroups` (`024`) with Group 0 = world + HUD (`grayscale ∈ [0, 1]`) and Group 1 = endgame banner (`grayscale = 0`).
  - Implement Defeat sequence: on 3rd hit (`health == 0`), play 10-frame player `"explode"` (`9 fps`) -> set `isDead = true` and hide ship; surviving enemies stop fighting and exit downward (`ENEMY_LEAVE_SPEED = 0.15`); smoothly transition Group 0 `grayscale` from `0` to `1` over `1.0 s` while Group 1 renders colored 10-frame `gameover_sheet.png` backdrop and growing `YOU DIED` letters (`0.4 -> 0.7` over `3.0 s`).
  - Implement Victory sequence: once `enemiesAmount == 0` (after last enemy finishes exploding and `not player.isExploding`, `DEV-3`), switch player to `"fast"`, fly ship upward off-screen (`PLAYER_LEAVE_SPEED = 0.1`), and play colored 22-frame `win_sheet.png` (`12 fps`, full `600×900` frame, holding final frame).
  - Enforce approved `DEV-2` (pause freezes grayscale, `YOU DIED`, and `You Win!` together with the world via the shared `TimeStepper`) and `DEV-3` (Defeat is locked once `player.isExploding === true`, preventing 0-heart resurrection).
  - Implement full zero-reload **Restart** (`ENH-01`) accessible via DOM button (and optional shortcut) from active play, paused state, Defeat, and Victory, resetting every gameplay/wave/endgame/clock field in [reference.md §6.2](./reference.md#62-global--stateful-fields-that-must-reset-on-restart) while reusing the 7 already-uploaded GPU sprite sheets.
- **Exclusions:** No virtual touch gamepad, no mobile portrait polish or embed-mode HUD compaction yet.
- **Verification IDs:** `SW-I4-01`, `SW-I4-02`, `SW-I4-03`, `SW-I4-04`.
- **Required DEGU APIs & Reference Demos:**
  - Public `@degu-gfx/core`: `setSpriteGroups` (`SpriteGroup2d` with `grayscale`), `setColliderOverlays2d`, `TimeStepper.reset()`.
  - DEGU TS demos: `024` (`grayscale-transition.ts`), `021` (`atlas-playback.ts`).
- **Observable Check:** Taking 3 hits explodes the ship, sends enemies drifting down, turns the entire spacefield and remaining HUD gray over ~1 s while red `YOU DIED` fades in and grows in full color; destroying all `N` enemies flies the ship out the top under the golden `You Win!` burst; clicking Restart immediately launches a clean new run with full color, 3 hearts, and fresh waves without reloading the page.
- **Closure Condition:** `typecheck`, `build`, `test` pass with headless deterministic tests covering Defeat, Victory, `DEV-2`/`DEV-3` edge cases, and multi-cycle Restart state/resource invariants (`SW-I4-01`..`04`); `dist/` verified; real-WebGPU visual check of grayscale + colored banner + Victory + Restart logged or marked pending.

---

### I5 — Touch Controls, Phone Layout Adaptation, Embed Integration, and Full Regression

- **Status:** Completed and approved (base `642ccbd2`). Automated checks passed (`typecheck`, `build`, `50 / 50` tests, `/space-war/` preview route & 7 PNG MIME checks) and manual real-WebGPU, physical multitouch, responsive/embed/fullscreen, WebGPU-disabled, and side-by-side original comparison review approved by developer (2026-12-28) for `SW-I5-01`..`SW-I5-06`. See [active.md](./active.md) and [verification.md](./verification.md).
- **Dependencies:** `I4` (complete playable game with Defeat, Victory, and Restart).
- **Scope:**
  - Add optional toggleable/hideable `VirtualGamepad` (`025`) configured on the `600×900` logical board with an elevated translucent joystick (`y ≈ 730–760`, `DEV-9`) so the 3 bottom-left hearts (`y ≈ 855`) remain continuously legible, paired with the Fire button and wired to DEGU's independent multi-contact `TouchInput` channel (`pushTouch`, `readTouches`, `resetTouches`, per-`pointerId` capture, independent cancellation, desktop mouse-as-contact option matching DEGU 025, `data-gamepad-visible` -> `touch-action: none` only while shown).
  - Combine continuous joystick `[dx, dy]` (`ax = dx * PLAYER_ACC`, `ay = dy * PLAYER_ACC`, `dy > 0 -> "fast"`, `dy < 0 -> "slow"`) and Fire button with keyboard input (keyboard overrides movement while held, Fire combines via OR; hiding gamepad neutralizes active touches while keeping keyboard working).
  - Adapt standalone and `?embed=1` layouts for narrow/phone portrait screens so Pause, Restart, Hitboxes, `N` (`N=3`), Touch-controls toggle, and Fullscreen (with graceful fallback feedback) remain reachable without clipping or horizontal overflow, fully localized in `?lang=es|en`.
  - Run full cross-increment regression: `dist/` subpath & trailing-slash checks, `GPU_UNAVAILABLE` / `DEVICE_LOST` / `SURFACE_ERROR`, 30× mount/unmount lifecycle hygiene, 60/120/144 Hz verification, physical multitouch test, and side-by-side manual verification against the original (`python space-war.py 3`).
- **Exclusions:** No audio synthesis (not present in original), no score/leaderboard/powerups, no modifications to DEGU or sibling repositories, no deployment/publishing workflows.
- **Verification IDs:** `SW-I5-01`, `SW-I5-02`, `SW-I5-03`, `SW-I5-04`, `SW-I5-05`, `SW-I5-06` (plus regression sweep across `SW-I1-*`..`SW-I4-*`).
- **Required DEGU APIs & Reference Demos:**
  - Public `@degu-gfx/core`: `TouchInput` (`pushTouch`, `readTouches`, `resetTouches`), `setVirtualGamepad`, `setVirtualGamepadVisible`, `updateVirtualGamepad`, full `VirtualGamepadView` surface.
  - DEGU TS demos & host reference: `025` (`concurrent-touches.ts`), `demos/rust/web/canvas-input.mjs` & `lessons/concurrent-touches.mjs` (reference only, never imported).
- **Observable Check:** On a touchscreen phone (or portrait mobile viewport) in standalone or `?embed=1`, a player can move with the left thumb joystick while firing continuously with the right thumb, toggle touch controls off without breaking keyboard play, reach Pause/Restart/Hitboxes/`N=3` cleanly, toggle Fullscreen, and see clean localized recovery if WebGPU is unavailable.
- **Closure Condition:** `typecheck`, `build`, `test` pass with full automated suite including touch/gamepad routing, visibility/neutralization, 30× mount/unmount lifecycle, bilingual catalog completeness, and `dist/` preview checks; real-WebGPU desktop, real multitouch device, and manual original comparison results recorded in [verification.md](./verification.md).
