# Active Plan — Space War Increment `I2`

## 1. Metadata and Baseline

| Field | Value |
| --- | --- |
| **Increment ID** | `I2` — Player, keyboard, fixed 60 Hz timing, shooting, HUD, and pause |
| **Starting Commit SHA (`degu-ports`)** | `8ed580b9f4742db9bbf7dd46d5e6fc91432b6c2a` (`feat(space-war): implement I1 camera, atlases, and animated background`) |
| **Working Tree at Planning** | Uncommitted `I1` closure updates in `apps/space-war/docs/roadmap.md` and `apps/space-war/docs/verification.md` (left untouched); prior `apps/space-war/docs/active.md` carried `## 13. Implementation Closure (Approved)` for `I1` ("Ready to plan `I2` when requested"), so there is no open active-plan conflict. |
| **Previous Increment** | `I1` — Camera, atlases, layout, and animated background (`8ed580b9`; automated `20 / 20` tests + manual real-WebGPU check approved on 2026-12-28 for `SW-I1-01`..`SW-I1-04`, recorded in [roadmap.md](./roadmap.md) and [verification.md](./verification.md)). |
| **Exact Runtime Dependency** | `@degu-gfx/core@0.1.0-rc.1` (`apps/space-war/package.json` & root `package-lock.json`) |
| **Dependency Release URL** | `https://github.com/sebastianolmos/degu/releases/download/v0.1.0-rc.1/degu-gfx-core-0.1.0-rc.1.tgz` |
| **Dependency Integrity** | Tarball SHA-256 `5b4e7068fc461f18ab994572ca2040212897c2a787833b2a8bba117926f4eb75`; Lockfile SHA-512 `sha512-MwpUrgdRSYM+z65XRhz3kAySPsDvKtQx6SmDPh3X+N0PCR044akDooXdteGA8ESr4bVYcXgnE+CtQQYZMx1BTg==` |
| **Read-Only Reference SHAs** | `sebastianolmos/space_war`: `d33210c8d4358f22b9457c5f27e60221b65a9b8f`; `sebastianolmos/degu`: `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` |
| **Verification IDs** | `SW-I2-01` .. `SW-I2-08` (plus bootstrap and `I1` regression) |

---

## 2. Verified Evidence and Symbol Contrast

### 2.1 Repository, Previous Increment, and Installed SDK Checks

- `git rev-parse HEAD` in `degu-ports` is `8ed580b9f4742db9bbf7dd46d5e6fc91432b6c2a`. `git status --short` shows only the uncommitted `I1` closure edits to `apps/space-war/docs/{active,roadmap,verification}.md`; no source or test edits exist.
- Both read-only reference clones match the exact pinned SHAs (`d33210c8d4358f22b9457c5f27e60221b65a9b8f` for `space_war`, `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` for `degu`).
- Installed `node_modules/@degu-gfx/core/package.json` reports `"version": "0.1.0-rc.1"` (`"license": "MIT"`), matching the root `package-lock.json` resolved URL and SHA-512 integrity verified by `tests/package.test.mjs`.
- Previous increment baseline verified read-only: `npm.cmd run typecheck` passes (exit `0`) and `npm.cmd test` passes (`20 / 20` tests across `apps/space-war/test/i1.test.mjs`, `apps/space-war/test/integration.test.mjs`, `tests/dist.test.mjs`, and `tests/package.test.mjs`).
- Runtime check in Node (`import('@degu-gfx/core')`) confirmed that both `createTimeStepper()` and `createInput()` are `async` Wasm-backed factories (each returning a disposable handle) and reject in Node with `DeguError("GPU_UNAVAILABLE")` (`fetch failed` on `wasm-bindgen`'s `file://` URL), identical to `createCamera2d()` in `I1`. Therefore, `createSpaceWarController` must accept injectable `createTimeStepper` and `createInput` factories (defaulting to `@degu-gfx/core` in the browser) so headless `node --test` suites can test with deterministic doubles matching DEGU's exact Rust semantics (`crates/degu-gfx/src/time.rs` and `docs/api/contract.md §9`).

### 2.2 Original `space_war` Symbols vs. `@degu-gfx/core@0.1.0-rc.1` and DEGU Demos

| Original `space_war` Symbol (`d33210c8`) | Public `@degu-gfx/core@0.1.0-rc.1` API | Closest DEGU TS Demo / Host Reference (`1d209970`) | Port Alignment Notes |
| --- | --- | --- | --- |
| `FPS = 60`, `time_counter >= 1/FPS` accumulated variable-delta loop (`space-war.py:15, 182-200`) | `createTimeStepper()` -> `TimeStepper` (`setMode("fixed")`, `setPaused`, `reset`, `advance`, `dispose`); `FIXED_SECONDS = 1/60`, `MAX_ELAPSED_SECONDS = 0.1` (at most 6 steps) | `013` (`independent-clocks.ts`), `022` (`scrolling-layers.ts`) | **`COR-03` (`SW-I2-01`):** Replace `I1`'s raw delta clamp with `TimeStepper` in `"fixed"` mode. Run `steps.count` updates of exact `steps.seconds` (`1/60 s`) per rAF; call `reset()` and rebaseline host `previousTimestampMs = null` on pause/resume, visibility/blur interruption, and zero-size suspend/resume. |
| `Controller`, `on_key` (`KEY_W/A/S/D/SPACE/P`, copy-paste bug `KEY_P` release -> `is_left_pressed = False`, `space-war.py:20, 33-70`; `player_object.py:42-50`) | `createInput()` -> `TouchInput` (`push`, `read`, `resetPointer`, `canvasPosition`, `dispose`); `InputEvent` (`focus`, `key`, `cancel`), `InputFrame` (`focused`, `heldKeys`, `changes`) | `010` (`input-recovery.ts`), `022` (`scrolling-layers.ts`), `demos/rust/web/canvas-host.mjs`, `demos/rust/web/canvas-input.mjs` (read-only reference, never imported) | **`COR-02` (`SW-I2-06`):** Read directional/fire state from DEGU `InputFrame.heldKeys` (`KeyW`, `KeyA`, `KeyS`, `KeyD`, `Space`) and manual pause toggle exclusively from non-repeat `KeyP` press in `InputFrame.changes`. Releasing `KeyP` never modifies `KeyA`. Self-contained `input-host.ts` binds `focus`/`blur`, `keydown`/`keyup`, `visibilitychange`, `pagehide`/`pageshow`, `ResizeObserver`, and `matchMedia` DPR changes. |
| `playerObject`, `setupPlayer`, `updatePlayer` movement, bounds, friction (`go.lerp`), animations (`player_object.py:18-27, 53-64, 106-153, 219-273`, `game_object.py:65-67`) | `Sprite2d` (`image: images.player`, `region: ATLAS_CLIPS.playerSlow / playerFast`, `filter: "nearest"`, `alpha: "blend"`) + `ndcTransformToClip` | `021` (`atlas-playback.ts`), `022` (`scrolling-layers.ts`) | Spawn at `(0, -0.5)` (`(0, -225)` logical px), `"slow"` anim, `PLAYER_SIZE = 0.5` (`150×150` px). `PLAYER_ACC = 0.01/tick`, **`DEV-4` symmetric opposite-key cancellation** (`A+D -> 0`, `W+S -> 0`), vector speed cap `0.7`, `PLAYER_FRICC = 0.985/tick` when all 4 movement keys are released, bounds `x ∈ [-0.95, 0.95]` & `y ∈ [-0.95, 0.92]` (keep previous axis pos + zero that velocity), sticky `"slow"`/`"fast"` anims at exact `12 fps` (`DEV-8`). |
| `playerObject.shoot`, `setupPlayerBullets`, `updatePlayerBullets` (`player_object.py:22, 25, 59-64, 67-95, 155-166, 238-242, 323-347`) | `Sprite2d` (`image: images.player`, `region: ATLAS_CLIPS.playerBullet.frames[0]`) | `021`, `022` | `reloadTimer` starts at `1.4` (`0.4 + 1`) for immediate first shot. Exact `if (reloadTimer > 0.4 && fire)` -> spawn at `(player.x, player.y + 0.06)`, `reloadTimer = 0`; `else reloadTimer += dt`. Bullets travel upward at `1.5 × (2/3) = 1.0` NDC/s (`450 px/s`) and despawn at `y > 1.2`. Update bullets before player (matching `space-war.py:122-123`). |
| `setupHearts` (`player_object.py:30-33, 169-189`, `space-war.py:109`) | Ordered `Sprite2d[]` via `view.setSprites(draws)` (`image: images.player`, `region: ATLAS_CLIPS.heart.frames[0]`) | `022` (`scrolling-layers.ts`) | 3 static blue hearts, `HEART_SIZE = 1` (`300×300` px quad), at `(-0.90, -0.90)`, `(-0.75, -0.90)`, `(-0.60, -0.90)` -> logical `(-270, -405)`, `(-225, -405)`, `(-180, -405)`. Rendered strictly last: `Nebulae -> Stars -> Planets -> Player -> Player_Bullets -> Hearts`. |
| Pause & web lifecycle (`space-war.py:36-38, 116-126`; web focus/WCAG 2.1.2) | `TimeStepper.setPaused`, `TimeStepper.reset`, `TouchInput.push({ type: "focus", focused: false })` | `010`, `013`, `canvas-host.mjs`, `canvas-input.mjs` | Manual Pause (`KeyP` + localized Pause/Resume DOM button in standalone panel & embed toolbar), automatic pause + held-key clear on `visibilitychange` hidden, canvas/window `blur`, persisted `pagehide`, and zero-size suspend (`SW-I2-07`), plus `Escape` keyboard focus exit to page controls (`SW-I2-08`). |

---

## 3. Assumptions

1. **All 7 sprite sheets are already loaded and registered in `I1`:** `ATLAS_CLIPS.playerSlow`, `ATLAS_CLIPS.playerFast`, `ATLAS_CLIPS.playerBullet`, and `ATLAS_CLIPS.heart` are already encoded and bounds-tested in `apps/space-war/src/atlas.ts` — no new atlas assets or `registerSpriteImage` calls are needed.
2. **Pause semantics for blur/visibility vs. zero-size suspension:**
   - On `visibilitychange` (hidden), canvas/window `blur`, or persisted `pagehide`, the host pushes `{ type: "focus", focused: false }` to DEGU `TouchInput` (clearing `heldKeys`), calls `controller.setPaused(true, "hidden" | "blur")`, resets `TimeStepper`, and stops rAF. Returning to the tab or window keeps the game cleanly paused (showing the paused state/overlay with `0` background steps, `0` stuck keys, and `0` catch-up jump) until the user resumes via the Resume button or focusing the canvas + pressing `P`.
   - On zero-size resize (`0×H` or `W×0`), the controller transitions to `status: "suspended"` (preserving `SW-I1-01` and `integration.test.mjs`), pushes `{ type: "cancel" }` to clear held keys, resets `TimeStepper`, stops rAF (`0` steps while zero-sized), and rebaselines `previousTimestampMs = null` when resized back to non-zero dimensions (staying paused if previously paused, otherwise resuming smoothly with `0` catch-up ticks).
3. **Mouse click on Pause/Resume button:** Calling `event.preventDefault()` on `pointerdown`/`mousedown` of the Pause/Resume DOM button prevents a spurious canvas `blur` from toggling pause state before `click` runs. Clicking Resume explicitly focuses the canvas (`canvas.focus({ preventScroll: true })`) and unpauses so keyboard play resumes immediately.
4. **No premature `I3`–`I5` abstractions:** Keep `player.ts` and `input-host.ts` scoped strictly to `I2` (no enemy/collision fields, no `Tab` interception, no touch/virtual-gamepad plumbing yet). `Tab` remains untouched in `I2` so keyboard focus navigation works freely.
5. **Strict TypeScript compliance:** All new and updated files comply with `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `allowImportingTsExtensions`).

---

## 4. Scope and Exclusions

### In Scope (`I2`)

- **Fixed 60 Hz simulation clock (`COR-03`, `SW-I2-01`):** Integrate DEGU `createTimeStepper()` in `"fixed"` mode (`1/60 s` step, `100 ms` max elapsed cap, `reset()` on interruption/pause/resume/zero-size) to step background, player, bullets, and all animations identically across 60/120/144 Hz refresh rates.
- **Self-contained browser input host adapter (`SW-I2-06`, `SW-I2-07`, `SW-I2-08`):** Bind `focus`/`blur`, `keydown`/`keyup`, `visibilitychange`, `pagehide`/`pageshow`, `ResizeObserver`, and `matchMedia` DPR changes into DEGU `createInput()`, with `Escape` keyboard exit from canvas focus and `preventDefault()` on gameplay keys (`WASD`, `Space`, `P`) while focused.
- **Player ship & physics (`SW-I2-02`):** Spawn at `(0, -0.5)` (`"slow"`), `WASD` acceleration (`0.01/tick`), symmetric opposite-key cancellation (`A+D -> 0`, `W+S -> 0`, `DEV-4`), speed cap (`0.7`), idle friction (`0.985/tick`), bounds clamping (`x ∈ [-0.95, 0.95]`, `y ∈ [-0.95, 0.92]` with axis velocity zeroing), and sticky `"slow"`/`"fast"` animations at exact `12 fps` (`DEV-8`).
- **Player shooting & bullets (`SW-I2-03`):** Held-`Space` firing (`0.4 s` reload, immediate first shot via initial `1.4` timer, `+0.06` Y spawn offset, `1.5` vertical speed = `450 px/s`, despawn at `y > 1.2`).
- **3-heart HUD & draw order (`SW-I2-04`):** Render 3 blue hearts at `x = -0.90, -0.75, -0.60; y = -0.90` (`(-270, -405)`, `(-225, -405)`, `(-180, -405)`) strictly above all layers (`Nebulae -> Stars -> Planets -> Player -> Player_Bullets -> Hearts`).
- **Manual and automatic pause (`COR-02`, `SW-I2-05`, `SW-I2-06`, `SW-I2-07`):** Toggle pause via `P` key (without clearing left movement on `P` release) or localized ES/EN Pause/Resume DOM button; auto-pause on visibility loss/blur/persisted `pagehide`/zero-size with zero background simulation advance and zero catch-up jump.

### Out of Scope (Excluded from `I2`)

- Enemies, wave spawning (`COR-01`, `DEV-1`), enemy bullets, collisions, damage/heart removal, player hurt/explosion animations, `N` selector, `Tab` hitboxes (`setColliderOverlays2d`, `DEV-6`) -> `I3`.
- Defeat/Victory sequences, `setSpriteGroups` grayscale (`024`), `DEV-2`/`DEV-3`, Restart (`ENH-01`) -> `I4`.
- `VirtualGamepad` (`025`), `TouchInput` touch-contact routing (`pushTouch`/`readTouches`/`resetTouches`), mobile portrait redesign -> `I5`.
- Any edits to `apps/space-war/public/sprites/*`, `roadmap.md`, `DEGU`, or `space_war`.

---

## 5. Files to Create or Modify

| File | Action | Purpose (Minimal Change) |
| --- | --- | --- |
| `apps/space-war/src/transform.ts` | Modify | Add shared `ASPECT_SCALE_Y` (`600 / 900`) and `buildSquareNdcTransform(x, y, scale)` so `background.ts` and `player.ts` share it without cross-coupling. |
| `apps/space-war/src/background.ts` | Modify | Re-export `ASPECT_SCALE_Y` and `buildSquareNdcTransform` from `transform.ts` (preserving all existing `I1` imports/exports). |
| `apps/space-war/src/player.ts` | Create | Player ship state, `PlayerInputSnapshot`, fixed-tick movement/bounds/friction/thruster/shooting simulation, player bullet update, and `buildPlayerSprites` / `buildPlayerBulletSprites` / `buildHeartSprites` builders. |
| `apps/space-war/src/input-host.ts` | Create | Self-contained browser input/lifecycle host adapter feeding DEGU `TouchInput` (`focus`/`blur`, `keydown`/`keyup`, `visibilitychange`, `pagehide`/`pageshow`, `ResizeObserver`, DPR `matchMedia`, `Esc` focus exit, gameplay key `preventDefault`, single `AbortController` cleanup). |
| `apps/space-war/src/view-controller.ts` | Modify | Integrate `createTimeStepper()` (`"fixed"` mode) and `createInput()` (both injectable for tests), wire fixed-step loop (`Background -> PlayerBullets -> Player`), ordered draws (`Nebulae -> Stars -> Planets -> Player -> Player_Bullets -> Hearts`), manual/auto pause (`COR-02`, `SW-I2-05..07`), and full resource disposal (`input.dispose()`, `timeStepper.dispose()`). |
| `apps/space-war/src/i18n.ts` | Modify | Add ES/EN localized copy for Pause/Resume button, Paused status/overlay (manual & auto-pause hints), and keyboard controls hint (`WASD`, `Space`, `P`, `Esc`); update `subtitle` for `I2`. |
| `apps/space-war/src/main.ts` | Modify | Make canvas focusable (`tabIndex = 0`), focus on init/resume/click, add localized Pause/Resume button (standalone panel + embed toolbar) and translucent Pause overlay, wire `bindCanvasInputHost` with `Esc` focus transfer to page controls, and pass `createTimeStepper` + `createInput` to controller. |
| `apps/space-war/src/style.css` | Modify | Add minimal `.stage canvas:focus-visible` ring and translucent `.overlay--paused` style so the frozen spacefield remains visible while paused. |
| `apps/space-war/test/integration.test.mjs` | Modify | Supply deterministic `createTimeStepper` / `createInput` test doubles to existing probe controller tests while keeping every existing assertion intact. |
| `apps/space-war/test/i1.test.mjs` | Modify | Supply deterministic `createTimeStepper` / `createInput` test doubles to `SW-I1-01` and `SW-I1-02` controller tests while keeping every `I1` assertion intact. |
| `apps/space-war/test/i2.test.mjs` | Create | Headless deterministic unit/integration tests covering `SW-I2-01` .. `SW-I2-08`. |
| `apps/space-war/docs/verification.md` | Modify (at closure) | Record exact automated results and pending/completed manual real-WebGPU evidence for `SW-I2-01` .. `SW-I2-08`. |

---

## 6. Data Structures

### 6.1 `player.ts`

```ts
import type { AnimationState } from "./animation.ts";

export type PlayerAnimKey = "slow" | "fast";

export interface PlayerInputSnapshot {
  readonly up: boolean;
  readonly down: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly fire: boolean;
}

export interface PlayerBullet {
  readonly id: number;
  x: number; // NDC
  y: number; // NDC
  vy: number; // NDC/s before ASPECT_SCALE_Y (1.5)
}

export interface PlayerState {
  x: number; // NDC, initial 0
  y: number; // NDC, initial -0.5
  vx: number; // NDC/s, initial 0
  vy: number; // NDC/s, initial 0
  animKey: PlayerAnimKey; // initial "slow"
  animation: AnimationState; // 2 frames @ 12 fps, loop: true
  reloadTimer: number; // initial BULLET_RELOAD_TIME + 1 = 1.4
  hearts: number; // initial 3
  nextBulletId: number;
  bullets: PlayerBullet[];
}
```

Key exported constants (exact original parity):
- `PLAYER_ACC = 0.01`, `PLAYER_MAX_SPEED = 0.7`, `PLAYER_FRICC = 0.985`, `PLAYER_SIZE = 0.5`
- `PLAYER_START_X = 0`, `PLAYER_START_Y = -0.5`
- `PLAYER_MIN_X = -0.95`, `PLAYER_MAX_X = 0.95`, `PLAYER_MIN_Y = -0.95`, `PLAYER_MAX_Y = 0.92`
- `BULLET_SPEED = 1.5`, `BULLET_SIZE = 0.5`, `BULLET_OFFSET_Y = 0.06`, `BULLET_RELOAD_TIME = 0.4`, `BULLET_DESPAWN_Y = 1.2`
- `HEART_COUNT_INITIAL = 3`, `HEART_SIZE = 1`, `HEART1_POS_X = -0.9`, `HEARTS_POS_Y = -0.9`, `HEARTS_SPACING_X = 0.15`

### 6.2 `input-host.ts`

```ts
import type { InputEvent } from "@degu-gfx/core";

export type AutoPauseReason = "hidden" | "blur";

export interface InputHostSink {
  pushInput(event: InputEvent): boolean;
  resetPointer(): boolean;
  resize(width: number, height: number): void;
  pauseForInterruption(reason: AutoPauseReason): void;
  resetClock(): void;
}

export interface CanvasInputHostOptions {
  readonly canvas: HTMLCanvasElement;
  readonly stage: HTMLElement;
  readonly sink: InputHostSink;
  readonly onEscapeFocusExit: () => void;
  readonly onCssSizeChange?: (cssSize: readonly [number, number]) => void;
  readonly onPageHideDispose?: () => void;
  readonly doc?: Document;
  readonly win?: Window;
}

export interface CanvasInputHost {
  syncSize(): void;
  syncFocus(): void;
  focusCanvas(): void;
  dispose(): void;
}
```

### 6.3 `view-controller.ts`

```ts
import type { InputEvent, TimeStepper, TouchInput } from "@degu-gfx/core";

export type PauseReason = "manual" | "blur" | "hidden";

export interface ControllerState {
  readonly status: ViewStatus;
  readonly paused: boolean;
  readonly pauseReason: PauseReason | null;
  readonly physicalSize: readonly [number, number];
  readonly drawableSize: readonly [number, number];
  readonly error: ViewErrorInfo | null;
}

export type CreateTimeStepperFn = () => Promise<TimeStepper>;
export type CreateInputFn = () => Promise<TouchInput>;
```

`SpaceWarControllerOptions` extends `I1`'s options with optional `{ createTimeStepper?: CreateTimeStepperFn; createInput?: CreateInputFn }`.

`SpaceWarController` keeps `{ getState, init, resize, dispose }` and adds:
- `pushInput(event: InputEvent): boolean`
- `resetPointer(): boolean`
- `setPaused(paused: boolean, reason?: PauseReason): void`
- `togglePause(): void`
- `resetClock(): void`

---

## 7. Public `@degu-gfx/core` API Operations and Lifecycle Order

1. **Mount (`init()`):**
   1. `createView(canvas, [0, 0, 0, 1])`.
   2. In parallel (guarded by per-generation `AbortController`):
      - `createCamera2d([600, 900])`
      - `createTimeStepper()`
      - `createInput()`
      - `loadSpriteSheetBytes(abortController.signal)`
   3. Re-check `generation` and `signal.aborted`. If superseded or disposed, dispose any resolved `input`, `timeStepper`, and `view` with zero GPU uploads/draws.
   4. Configure clock: `timeStepper.setMode("fixed")`, `timeStepper.setPaused(false)`, `timeStepper.reset()`.
   5. Register all 7 sprite sheets once (`registerSpriteAtlas(view, bytesMap)`). On error, roll back registered IDs, dispose `input`, `timeStepper`, and `view`, and emit `status: "error"`.
   6. Initialize `BackgroundState` and `PlayerState` (`(0, -0.5)`, `"slow"`, `3` hearts, `reloadTimer = 1.4`).
   7. Apply current size and render initial frame (`applySizeAndDraw`). Caller (`main.ts`) focuses canvas (`inputHost.focusCanvas()`) once `status === "ready"`.
2. **Input Handling (`pushInput(event)`):**
   1. Forward `event` to `activeInput.push(event)`.
   2. Immediately drain `const frame = activeInput.read()`:
      - Derive `PlayerInputSnapshot` from `frame.heldKeys` (`KeyW`, `KeyA`, `KeyS`, `KeyD`, `Space`).
      - Inspect `frame.changes` in order:
        - `{ type: "key", code: "KeyP", down: true, repeat: false }` -> toggle manual pause (never affects `KeyA` on press or release, `COR-02`).
        - `{ type: "focus", focused: false }` -> DEGU `TouchInput` has already cleared `frame.heldKeys`; auto-pause if currently running (`setPaused(true, "blur")`).
3. **Pause / Resume (`setPaused(paused, reason)`):**
   - **Pausing (`paused === true`):**
     - `activeTimeStepper.setPaused(true)` and `activeTimeStepper.reset()`.
     - Cancel pending rAF and set `previousTimestampMs = null` (`0` background ticks).
     - Emit updated `{ paused: true, pauseReason }`.
   - **Resuming (`paused === false`):**
     - `activeTimeStepper.setPaused(false)` and `activeTimeStepper.reset()`.
     - Set `previousTimestampMs = null` so the first rAF after resume anchors cleanly (`0` catch-up ticks).
     - Emit `{ paused: false, pauseReason: null }` and schedule rAF when `status === "ready"`.
4. **Fixed-Step Render Loop (`onAnimationFrame(timestampMs)`):**
   1. Compute raw `elapsedSeconds`: if `previousTimestampMs === null` or `!Number.isFinite(timestampMs)` -> `0`; else `Math.max(0, (timestampMs - previousTimestampMs) / 1000)`. Update `previousTimestampMs = timestampMs`.
   2. Call `const steps = activeTimeStepper.advance(elapsedSeconds)` (clamped to `0.1 s`, yielding `0..6` fixed steps of `1/60 s`).
   3. For `i = 0 .. steps.count - 1` (using `dt = steps.seconds`):
      - `updateBackground(activeBackground, dt, random)`
      - `updatePlayerBullets(activePlayer, dt)`
      - `updatePlayer(activePlayer, currentInput, dt)`
   4. Frame and draw via `camera.frame(drawable, { center: [0, 0], zoom: 1 })` inside `try { ... } finally { frame.dispose(); }`:
      - `view.setSceneClip(frame.clipRect)`
      - `draws = [...buildBackgroundSprites(...), ...buildPlayerSprites(...), ...buildPlayerBulletSprites(...), ...buildHeartSprites(...)]`
      - `view.setSprites(draws)`
      - `view.draw()`
   5. Schedule next rAF only while `status === "ready" && !paused`.
5. **Zero-Size Suspension & Resume (`resize(w, h)`):**
   - When `w === 0 || h === 0` or `camera.frame(...) === undefined`: stop rAF, call `activeTimeStepper.reset()`, call `activeInput.push({ type: "cancel" })` + drain `read()` (zero stuck keys), emit `status: "suspended"`.
   - When resized back to valid dimensions: call `activeTimeStepper.reset()`, set `previousTimestampMs = null`, draw current scene, emit `status: "ready"`, and schedule rAF iff `!paused`.
6. **Teardown (`dispose()`):**
   1. Increment `generation`, abort pending fetches, cancel pending rAF.
   2. Dispose `activeInput.dispose()`, `activeTimeStepper.dispose()`, `view.setSprites([])`, `releaseSpriteAtlas(view, activeImages)`, `view.dispose()` (all guarded for idempotency).
   3. Emit `status: "disposed", paused: false, pauseReason: null`.

---

## 8. Implementation Order

1. **Shared square-sprite transform helper:** Move `ASPECT_SCALE_Y` and `buildSquareNdcTransform` into `transform.ts` and re-export from `background.ts`.
2. **Player, shooting, and 3-heart HUD module (`player.ts`):** Implement `createPlayerState`, `derivePlayerInput`, `updatePlayerBullets`, `updatePlayer`, and ordered sprite builders (`buildPlayerSprites`, `buildPlayerBulletSprites`, `buildHeartSprites`).
3. **Browser input host adapter (`input-host.ts`):** Implement `bindCanvasInputHost` covering focus/blur, keydown/keyup (`WASD`/`Space`/`P` `preventDefault`, `Esc` focus exit), `visibilitychange`, `pagehide`/`pageshow`, `ResizeObserver`, and `matchMedia` DPR changes.
4. **Controller integration (`view-controller.ts`):** Integrate `TimeStepper("fixed")`, `TouchInput`, fixed-step simulation loop, ordered rendering (`Nebulae -> Stars -> Planets -> Player -> Player_Bullets -> Hearts`), manual/auto pause state machine, and full resource disposal.
5. **Localized UI and styling (`i18n.ts`, `main.ts`, `style.css`):** Make canvas focusable, wire `bindCanvasInputHost`, add Pause/Resume button (standalone + embed) and translucent Pause overlay, focus canvas on init/resume, and localize all new ES/EN strings.
6. **Automated tests & verification:** Update test doubles in `integration.test.mjs` and `i1.test.mjs`, create `apps/space-war/test/i2.test.mjs` covering `SW-I2-01` .. `SW-I2-08`, run `typecheck`, `build`, `test`, inspect `dist/` via preview server, and update `apps/space-war/docs/verification.md`.

---

## 9. Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| **Clicking Pause button blurs canvas before `click`** | `blur` auto-pauses the game, then `click` calls `togglePause()` and immediately unpauses it. | Call `event.preventDefault()` on `mousedown` of the Pause/Resume button so mouse clicks do not spuriously blur the canvas before `click`; clicking Resume explicitly calls `inputHost.focusCanvas()` and `setPaused(false)`. Cover in `SW-I2-05` / `SW-I2-07` tests. |
| **Stuck keys after blur, tab switch, or zero-size suspend** | Ship keeps drifting or firing after keys are released outside canvas. | Feed `focus: false` (on blur/hidden/persisted `pagehide`) and `cancel` (on zero-size suspend) into DEGU `TouchInput`, immediately draining `read()` so `PlayerInputSnapshot` zeroes all booleans. Verify in `SW-I2-07`. |
| **Catch-up burst after unpause, tab return, or long frame** | Simulation jumps multiple ticks or teleports ship when resuming from pause or a hidden tab. | Call `timeStepper.reset()` and set `previousTimestampMs = null` on every pause/resume, visibility/pageshow, and suspend/resume transition; rely on DEGU `TimeStepper`'s `100 ms` clamp (max 6 steps) for runtime frame spikes. Verify in `SW-I2-01`, `SW-I2-05`, `SW-I2-07`. |
| **`TimeStepper` / `TouchInput` Wasm resource leaks** | Partial init failure or repeated `init`/`dispose` cycles leak Wasm objects. | Dispose `input` and `timeStepper` in every error, late-mount-cancellation, and `dispose()` path; assert 1:1 `dispose()` counts in controller tests. |
| **Breaking `I1` zero-size resume regression test** | `SW-I1-01` expects `resize(0, 600)` -> `suspended` -> `resize(600, 900)` -> `ready` with rAF rescheduled. | Keep zero-size transition strictly in `status: "suspended"` (with `timeStepper.reset()` and `cancel` clearing keys) without setting `manualPaused`, so restoring non-zero size resumes smoothly if not paused while keeping `0` ticks during zero size. |
| **Keyboard trap / `Space` page scrolling** | Holding `Space` scrolls the page, or canvas traps keyboard-only users. | Call `event.preventDefault()` only for `KeyW`/`KeyA`/`KeyS`/`KeyD`/`Space`/`KeyP` while canvas is focused; never intercept `Tab` in `I2`; bind `Escape` to move focus out of canvas to page controls (`SW-I2-08`). |
| **Node `file://` Wasm fetch failure in `node --test`** | Calling live `createTimeStepper()` / `createInput()` fails in Node tests. | Inject `createTimeStepper` and `createInput` into `SpaceWarControllerOptions` (defaulting to `@degu-gfx/core` in browser) and write faithful doubles mirroring DEGU `crates/degu-gfx/src/time.rs` and `docs/api/contract.md §9`. |

---

## 10. Test Cases by Verification ID

### New `I2` Tests (`apps/space-war/test/i2.test.mjs`)

- **`SW-I2-01` (Fixed 60 Hz equivalence across 60/120/144 Hz and 100 ms spike clamp):**
  - Run three identical `5.0 s` timelines holding `KeyW` + `Space` through `createSpaceWarController` (with DEGU-faithful `TimeStepper` double in `"fixed"` mode) driven at `60 Hz` (`300 × 16.6667 ms`), `120 Hz` (`600 × 8.3333 ms`), and `144 Hz` (`720 × 6.9444 ms`).
  - Assert all three execute exactly `300` fixed steps of `1/60 s`, yielding identical player `(x, y)`, `(vx, vy)`, bullet positions/count, and animation frame index (`<= 1e-5` diff).
  - Feed a single `250 ms` frame spike and assert exactly `6` fixed steps (`100 ms` cap) execute.
- **`SW-I2-02` (Player physics, bounds clamping, `DEV-4` cancellation, `DEV-8` 12 fps anims):**
  - Assert initial pose `(0, -0.5)` (`(0, -225)` logical px), velocity `(0, 0)`, `"slow"` anim, size `0.5` (`150×150` px).
  - Hold `W` for `70` ticks: assert velocity reaches `0.7` (`210 px/s`) and animation switches to `"fast"`; verify diagonal (`W+D`) velocity magnitude clamps strictly to `0.7`.
  - Release all keys: assert velocity decays by `0.985` per tick while `"fast"` stays sticky; press `S` and assert transition back to `"slow"`.
  - Drive into all 4 bounds (`x = -0.95, 0.95`, `y = -0.95, 0.92`): assert position stays inside bounds and blocked axis velocity zeroes while the orthogonal axis remains free.
  - Hold `W+S` and `A+D` simultaneously: assert zero acceleration on both axes (`DEV-4`).
  - Verify `"slow"` and `"fast"` animations advance every exact `5` fixed ticks (`12 fps`, `DEV-8`).
- **`SW-I2-03` (Held-`Space` shooting, cooldown, bullet speed, despawn):**
  - Hold `Space` continuously for `90` fixed ticks (`1.5 s`): assert shot #1 spawns on tick `1` at `(player.x, player.y + 0.06)`, subsequent shots follow the exact `0.4 s` reload rule (every `26` ticks under `if/else`, ticks `1, 27, 53, 79`), bullets move upward by `(1.5 * 2/3) / 60` NDC/tick (`450 px/s`), and despawn once `y > 1.2`.
- **`SW-I2-04` (3 blue hearts HUD geometry and strict draw order):**
  - Build full frame sprite list with player and bullets positioned near `(-0.90..-0.60, -0.90)`.
  - Assert exactly 3 heart draws using `ATLAS_CLIPS.heart.frames[0]`, transformed to world centers `(-270, -405)`, `(-225, -405)`, `(-180, -405)` with `300×300` world extent, and strictly ordered at the end of the list: `Nebulae -> Stars -> Planets -> Player -> Player_Bullets -> Hearts`.
- **`SW-I2-05` (Manual pause/resume via `P` and DOM button):**
  - Advance gameplay, trigger `KeyP` press (or `togglePause()`), advance wall clock by `3000 ms`, assert `0` simulation steps, `0` background/player/bullet/animation deltas, and rAF stopped.
  - Trigger `KeyP` press (or `setPaused(false)`): assert first frame anchors with `0` catch-up ticks and simulation resumes cleanly from exact paused coordinates.
- **`SW-I2-06` (`COR-02` — releasing `P` preserves left movement):**
  - Hold `KeyA` (moving left), press `KeyP` (pauses), release `KeyP` while `KeyA` stays held, press and release `KeyP` again (resumes while `KeyA` stays held), then advance frames.
  - Assert `KeyA` remains in `heldKeys` across `KeyP` release and the ship continues accelerating/moving left immediately after resuming.
- **`SW-I2-07` (Auto-pause and focus recovery on visibility loss, blur, `pagehide`, zero-size):**
  - Using `bindCanvasInputHost` with mock DOM/window/document targets:
    - Hold `KeyW` + `Space`, fire `visibilitychange` (`document.hidden = true`), wait `5000 ms`, fire `visibilitychange` (`document.hidden = false`): assert `0` background steps, `heldKeys` empty, `paused === true` (`pauseReason === "hidden"`), and `0` catch-up jump on return/resume.
    - Hold `KeyW` + `Space`, fire `blur`, release keys outside canvas: assert `heldKeys` empty, `paused === true` (`pauseReason === "blur"`), and `0` stuck movement/firing after resuming.
    - Fire persisted `pagehide` (`persisted: true`): assert auto-pause and clock reset; fire non-persisted `pagehide`: assert teardown callback runs.
    - Trigger zero-size resize (`0×600`): assert `status === "suspended"`, held keys cancelled, `0` steps while zero-sized, and clean resume with `0` catch-up jump on non-zero resize.
- **`SW-I2-08` (`Esc` keyboard exit without trap + localized UI parity):**
  - Focus canvas, dispatch `keydown` for `KeyW` and `Space` (verify `preventDefault()` called), dispatch `keydown` for `Tab` (verify `preventDefault()` NOT called), dispatch `keydown` for `Escape` (verify `onEscapeFocusExit` transfers focus to the page control, blurs canvas, clears held keys, and pauses).
  - Verify `i18n.ts` ES and EN catalogs remain 100% key-complete and non-empty (already enforced by `integration.test.mjs`).

### Previous-Increment Regression Checks

Confirm all bootstrap and `I1` guarantees remain unbroken:

1. **Package & isolation invariants (`tests/package.test.mjs`):** Exact `@degu-gfx/core@0.1.0-rc.1` URL and lockfile integrity; zero sibling repo / internal `dist/` / `file:` / raw Wasm imports across all `apps/space-war/src/*.ts` files (including new `player.ts` and `input-host.ts`).
2. **Production bundle & subpath contract (`tests/dist.test.mjs`):** `dist/index.html` links `./space-war/` without game JS/Wasm; `dist/space-war/` has relative `./assets/...`, 1 `.wasm`, 0 `.tgz`, 0 private paths, all 7 untouched PNGs byte-identical; preview server enforces `/space-war` -> `301 /space-war/` preserving query params, serves `application/wasm` & `image/png`, and blocks traversal.
3. **Probe shell & `I1` visual contracts (`apps/space-war/test/integration.test.mjs` & `i1.test.mjs`):** `parsePageOptions` / `buildModeSearch`, `resolveAssetUrl`, ES/EN key completeness, `computePhysicalSize`, explicit user-triggered `init()`, `GPU_UNAVAILABLE` / `TEXTURE_LOAD_FAILED` / `INVALID_TEXTURE` recovery, mid-fetch abort-on-dispose, idempotent `dispose()`, black clear `[0, 0, 0, 1]`, `Camera2d([600, 900])` + `setSceneClip` + 1:1 `frame.dispose()`, 7 single-upload atlases & 295 `PixelRect` bounds, and 3-layer `1 : 2 : 4` parallax recycling.

---

## 11. Verification Commands

Run from the repository root (`degu-ports`) on Windows PowerShell:

```powershell
# 1. Static type check across workspaces
npm.cmd run typecheck

# 2. Production build (updates dist/index.html and dist/space-war/ only)
npm.cmd run build

# 3. Full automated test suite (package, dist, integration probe, I1, and new I2 tests)
npm.cmd test

# 4. Serve built dist/ locally for manual real-WebGPU verification under /space-war/
npm.cmd run preview
```

---

## 12. Real-WebGPU Manual Visual Checklist and Expected Results

Open `http://127.0.0.1:4173/space-war/` (and `?embed=1&lang=es`) in a WebGPU-enabled browser after running `npm.cmd run build` and `npm.cmd run preview`:

| # | Check | Action | Expected Result |
| --- | --- | --- | --- |
| 1 | **Previous-increment shell & `I1` regression** | Open `/` -> `./space-war/`; toggle `ES` / `EN`; click Initialize WebGPU; resize wide/narrow/DPR; inspect DevTools Network (`7` PNGs). | Explicit init works; black `600×900` frame clips cleanly; all 3 parallax layers scroll smoothly at `1 : 2 : 4`; all new pause/controls copy switches cleanly between ES and EN. |
| 2 | **Player spawn, inertia, bounds, and thruster anims (`SW-I2-02`)** | Fly with `WASD`, accelerate to top speed, release all keys to drift, tap `S` then `W`, hold `A+D` and `W+S`, push into all 4 screen edges. | Ship spawns at lower center `(0, -0.5)` in `"slow"` animation; smooth space-like acceleration and gentle drift when idle; `"fast"` activates on `W` and stays until `S`; opposite keys cancel cleanly on both axes; ship stops smoothly at all 4 edges without clipping outside the frame. |
| 3 | **Held-`Space` shooting & bullet lifecycle (`SW-I2-03`)** | Tap and hold `Space` continuously while moving; confirm page does not scroll. | First blue bolt fires immediately from the ship nose; steady ~0.4 s volley continues while held; bolts fly straight up smoothly and disappear cleanly past the top edge; `Space` never scrolls the page. |
| 4 | **3 blue hearts HUD & layering (`SW-I2-04`)** | Fly the ship and fire bolts across the bottom-left corner over the hearts. | Exactly 3 crisp pixel-art blue hearts sit in the lower-left corner strictly on top of nebulae, stars, planets, ship, and player bolts. |
| 5 | **Fixed 60 Hz smoothness (`SW-I2-01`)** | Test on a 60 Hz and (if available) 120/144 Hz display or throttled tab. | Ship acceleration, drift decay, bullet cadence, thruster flicker, and parallax speed feel consistent without refresh-rate speedup or slowdown. |
| 6 | **Manual pause & release-`P` fix (`SW-I2-05`, `SW-I2-06`)** | Hold `A` (moving left), press & release `P` while keeping `A` held, wait `3 s`, press & release `P` again; also test Pause/Resume DOM button in standalone and `?embed=1`. | Scene, stars, ship, and bolts freeze completely while paused (translucent pause overlay visible); releasing `P` never cancels `A`, so ship resumes flying left immediately with zero catch-up jump; Pause/Resume button works cleanly without losing left/right/fire control. |
| 7 | **Visibility loss, blur, and zero-size recovery (`SW-I2-07`)** | While holding `W` + `Space`, switch to another tab for `5 s` and return; repeat by clicking outside the canvas and releasing keys outside. | Game auto-pauses immediately; returning shows the paused state with zero background progress, zero catch-up jump, and zero stuck keys upon clicking Resume. |
| 8 | **`Esc` keyboard focus exit (`SW-I2-08`)** | Play with keyboard, press `Esc`, then press `Tab` repeatedly; activate Resume with `Enter`. | `Esc` exits canvas focus to page controls and auto-pauses; `Tab` moves freely across page buttons/links with no keyboard trap; pressing `Enter` on Resume returns focus to the canvas and resumes play. |

---

## 13. Implementation Closure (Approved)

- **State:** `I2` completed and approved (implemented from `8ed580b9f4742db9bbf7dd46d5e6fc91432b6c2a` with `@degu-gfx/core@0.1.0-rc.1`). `I3` has not started.
- **Automated checks passed (simulated/headless Node — no real WebGPU):**
  - `npm.cmd run typecheck`: exit `0`.
  - `npm.cmd run build`: exit `0` (`dist/index.html` + `dist/space-war/` updated: `degu_web_bg-DWuOnQSd.wasm`, `index-BsD7jnRI.css`, `degu_web-DRYY5zvo.js`, `index-C7hwwB8V.js`).
  - `npm.cmd test`: `26 / 26` passed (`0` fail, `0` skipped) covering `SW-I2-01`..`SW-I2-08` and all `I1` / bootstrap regressions (`tests/package.test.mjs`, `tests/dist.test.mjs`, `apps/space-war/test/integration.test.mjs`, `apps/space-war/test/i1.test.mjs`).
  - Preview server route probe (`scripts/preview.mjs` against `dist/`): `/space-war` `301 /space-war/`, `/space-war?embed=1&lang=es` `301 /space-war/?embed=1&lang=es`, `/space-war/` `200 text/html; charset=utf-8`, all 7 `/space-war/sprites/*.png` `200 image/png`.
- **Minor implementation detail:** `view-controller.ts` upgrades `pauseReason` from `"blur"` to `"hidden"` when both fire while pausing, while preserving `"hidden"` when returning to a visible tab before clicking Resume. `input-host.ts` forwards all non-`Escape` key events to DEGU `TouchInput` (matching `canvas-input.mjs`) and calls `preventDefault()` only for `WASD`/`Space`/`P` (never `Tab`).
- **Manual real-WebGPU verification:** Approved by developer on 2026-12-28 (`SW-I2-01`..`SW-I2-08`). Ready to plan `I3` when requested.
