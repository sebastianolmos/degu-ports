# Active Plan — Space War Increment `I5`

## 1. Metadata and Baseline

| Field | Value |
| --- | --- |
| **Increment ID** | `I5` — Touch controls, phone layout adaptation, embed integration, and full regression |
| **Starting Commit SHA (`degu-ports`)** | `642ccbd260bdc0a041dd7dc43ed007a46d09766c` (`feat(space-war): implement I4 endgames, grayscale transition, and restart`) |
| **Working Tree at Planning** | Clean on `feat/space-war-bootstrap` (`git status --short` empty). Prior `apps/space-war/docs/active.md` carried `## 13. Implementation Closure (Approved)` for `I4` ("Ready to plan `I5` when requested"), committed in `642ccbd2`, so there is no open active-plan conflict. |
| **Previous Increment** | `I4` — Endgames, effects, final corrections, and restart (`642ccbd2`; automated `typecheck`, `build`, `43 / 43` tests, and preview route checks passed, and manual real-WebGPU check approved on 2026-12-28 for `SW-I4-01`..`SW-I4-04`, recorded in [roadmap.md](./roadmap.md) and [verification.md](./verification.md)). |
| **Exact Runtime Dependency** | `@degu-gfx/core@0.1.0-rc.1` (`apps/space-war/package.json` & root `package-lock.json`) |
| **Dependency Release URL** | `https://github.com/sebastianolmos/degu/releases/download/v0.1.0-rc.1/degu-gfx-core-0.1.0-rc.1.tgz` |
| **Dependency Integrity** | Tarball SHA-256 `5b4e7068fc461f18ab994572ca2040212897c2a787833b2a8bba117926f4eb75`; Lockfile SHA-512 `sha512-MwpUrgdRSYM+z65XRhz3kAySPsDvKtQx6SmDPh3X+N0PCR044akDooXdteGA8ESr4bVYcXgnE+CtQQYZMx1BTg==` |
| **Read-Only Reference SHAs** | `sebastianolmos/space_war`: `d33210c8d4358f22b9457c5f27e60221b65a9b8f`; `sebastianolmos/degu`: `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` |
| **Verification IDs** | `SW-I5-01` .. `SW-I5-06` (plus full cross-increment regression across bootstrap and `SW-I1-*` .. `SW-I4-*`) |

---

## 2. Verified Evidence and Symbol Contrast

### 2.1 Repository, Previous Increment, and Installed SDK Checks

- `git rev-parse HEAD` in `degu-ports` is `642ccbd260bdc0a041dd7dc43ed007a46d09766c` on branch `feat/space-war-bootstrap` with a clean working tree (`git status --short` empty).
- Both read-only reference repositories match their pinned SHAs: `d33210c8d4358f22b9457c5f27e60221b65a9b8f` (`space_war`) and `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` (`degu`).
- Installed `node_modules/@degu-gfx/core/package.json` reports `"version": "0.1.0-rc.1"` (`"license": "MIT"`), matching the root `package-lock.json` release URL and SHA-512 integrity verified by `tests/package.test.mjs`.
- Installed `node_modules/@degu-gfx/core/dist/index.d.ts` and `input.d.ts` confirm the full `025` virtual gamepad and multi-contact touch surface is exported publicly and matches `degu` commit `1d209970`:
  - `createView(canvas, clearColor): Promise<VirtualGamepadView>` exposing `setVirtualGamepad(config: VirtualGamepadConfig | null)`, `setVirtualGamepadVisible(visible: boolean)`, and `updateVirtualGamepad(changes: readonly TouchInputEvent[]): VirtualGamepadState`.
  - `createInput(): Promise<TouchInput>` (works without GPU/canvas) exposing `pushTouch(event: TouchInputEvent): boolean`, `readTouches(): TouchFrame`, `resetTouches(): boolean`, `canvasPosition(client: InputPoint, metrics: CanvasMetrics): InputPoint | undefined`, alongside keyboard/focus `push`/`read`/`resetPointer`.
  - Public types: `VirtualGamepadConfig`, `VirtualGamepadPalette`, `VirtualGamepadColor`, `VirtualGamepadState`, `VirtualGamepadView`, `TouchInput`, `TouchInputEvent`, `TouchFrame`, `TouchContact`, `CanvasMetrics`, `InputPoint`.
- DEGU reference behavior checked read-only at `1d209970`: `demos/typescript/src/scenes/concurrent-touches.ts` (`025`), `demos/shared/concurrent-touches.json`, `demos/rust/web/canvas-input.mjs`, `demos/rust/web/lessons/concurrent-touches.mjs`, `demos/rust/web/surface.css` (`canvas[data-gamepad-visible] { touch-action: none; }`), `docs/api/contract.md §9`, and `docs/architecture/web.md §1`.
- Read-only baseline verification on `642ccbd2`: `npm.cmd run typecheck` exited `0`, and `npm.cmd test` passed `43 / 43` tests (`tests/package.test.mjs`, `tests/dist.test.mjs`, `apps/space-war/test/integration.test.mjs`, `apps/space-war/test/i1.test.mjs`, `apps/space-war/test/i2.test.mjs`, `apps/space-war/test/i3.test.mjs`, `apps/space-war/test/i4.test.mjs`).

### 2.2 Original `space_war` Symbols vs. `@degu-gfx/core@0.1.0-rc.1` and DEGU Demos

| Original `space_war` Symbol (`d33210c8`) | Public `@degu-gfx/core@0.1.0-rc.1` API | Closest DEGU Reference (`1d209970`) | Port Alignment Notes |
| --- | --- | --- | --- |
| `Controller` (`is_up/down/left/right_pressed`, `is_space_press`) & `updatePlayer` acceleration/thruster/friction (`player_object.py:18-20, 44-52, 220-254`) | `TouchInput` (`pushTouch`, `readTouches`, `resetTouches`, `canvasPosition`) + `VirtualGamepadView` (`setVirtualGamepad`, `setVirtualGamepadVisible`, `updateVirtualGamepad`) | `025` (`concurrent-touches.ts`), `docs/api/contract.md §9` | **Enhancement (`ENH-03`):** Combine continuous joystick `direction = [dx, dy]` (`ax = dx * PLAYER_ACC`, `ay = dy * PLAYER_ACC`, `dy > 0 -> "fast"`, `dy < 0 -> "slow"`) and `buttonDown` (Fire) with keyboard input. Held keyboard movement overrides joystick; Fire combines via OR (`kbFire \|\| buttonDown`); dead zone returns `[0, 0]` so original `PLAYER_FRICC (0.985)` decelerates naturally. |
| Bottom-left 3-heart HUD at `HEART1_POSX = -0.9`, `HEARTS_POSY = -0.9`, `HEARTS_LENGTH = 0.3` (`player_object.py:30-33, 178-183`) | `VirtualGamepadConfig` on logical top-left `[600, 900]` board (`joystickCenter`, `joystickRadius`, `knobRadius`, `deadZone`, `buttonCenter`, `buttonRadius`, translucent `palette`) | `025` (`concurrent-touches.ts`, `concurrent-touches.json`) | **Approved `DEV-9`:** Hearts sit at top-left logical `(30, 855)`, `(75, 855)`, `(120, 855)`. Place translucent joystick at `[110, 740]` (`r = 72`, bottom edge `812 < 855`) and Fire button at `[490, 740]` (`r = 64`), leaving `43` logical px vertical clearance above the heart centers while remaining fully inside `[600, 900]` and disjoint (`380 > 136`). |
| Desktop-only GLFW keyboard callbacks (`space-war.py:33-75`) | `TouchInput` independent multi-contact channel + `VirtualGamepadView.setVirtualGamepadVisible(bool)` | `025` (`canvas-input.mjs`, `lessons/concurrent-touches.mjs`, `surface.css`, `docs/architecture/web.md §1`) | Self-contained `input-host.ts` captures each `pointerId` independently (touch + desktop primary mouse-as-contact while gamepad is visible), cancels only the affected `pointerId` on `pointercancel`/`lostpointercapture`/`pointerleave`/`pointerout`/out-of-bounds, toggles `canvas[data-gamepad-visible]` -> `touch-action: none` only while shown, and neutralizes only touches on hide while preserving keyboard keys (`SW-I5-02`). |
| CLI `sys.argv[1]` (`N`), fixed `600×900` desktop window, no restart/mobile UI (`space-war.py:16-17, 144`) | Native HTML/CSS responsive shell (`?embed=1`, `?lang=es\|en`) + `createView` error diagnostics (`GPU_UNAVAILABLE`, `DEVICE_LOST`, `SURFACE_ERROR`) | `docs/architecture/web.md §2`, `degu-ports/docs/architecture.md` | **Enhancements (`ENH-04`, `ENH-07`):** Responsive standalone & `?embed=1` layouts for portrait phones (`360×640`, `390×844`) keeping Pause, Restart, Hitboxes, `N` (`N=3`), Touch toggle, and Fullscreen (with graceful fallback feedback) reachable with zero horizontal overflow; 30× mount/unmount lifecycle verification. |

---

## 3. Assumptions

1. **Default visibility of touch controls (`detectDefaultTouchControls`):**
   - `createSpaceWarController` accepts `initialTouchControlsVisible?: boolean` (default `false` in headless/unit tests unless explicitly passed).
   - In `main.ts`, `detectDefaultTouchControls()` returns `true` on touch-first environments (`window.matchMedia?.("(pointer: coarse)")?.matches || (navigator.maxTouchPoints ?? 0) > 0`) and `false` on mouse/keyboard desktops, while the localized **Touch / Táctil** toggle button lets any user (desktop or mobile) show or hide the virtual gamepad at any time — including testing desktop mouse-as-contact (`025`).
2. **DEGU `VirtualGamepad` initial visibility rule:** Per `docs/api/contract.md §9`, the first `setVirtualGamepad(config)` call starts visible. Therefore `init()` calls `mounted.setVirtualGamepad(SPACE_WAR_GAMEPAD_CONFIG)` immediately followed by `mounted.setVirtualGamepadVisible(touchControlsVisible)` before the first draw.
3. **Preserving touch-controls preference across `restart()`:** `restart()` preserves the user's chosen `touchControlsVisible` setting (just like `configuredEnemyCount`), while strictly neutralizing all active touch contacts (`activeInput.resetTouches()`, draining queued cancellations through `activeView.updateVirtualGamepad(...)`, and calling `inputHost.releaseTouches()` from `main.ts` when needed) so a restarted match always requires fresh presses.
4. **Embed mode (`?embed=1`) toolbar placement and stage sizing:**
   - Moving `.embed-toolbar` from an overlapping `position: absolute` overlay into a compact, wrapping top bar above `.stage-wrap` in `.shell--embed` ensures Pause, Restart, Hitboxes, Touch toggle, compact `N` (`input` + `N=3`), and Fullscreen never overlap the top enemy spawn lanes and never clip or overflow on `360×640` / `390×844` viewports.
   - Using `container-type: size` on `.shell--embed .stage-wrap` with `width: min(100cqi, calc(100cqb * 2 / 3))` and `height: min(100cqb, calc(100cqi * 3 / 2))` guarantees exact `2:3` aspect fit in every landscape or portrait iframe without knowing the wrapping toolbar height.
   - Requesting fullscreen on `shell` in embed mode (instead of `stage` alone) keeps Exit Fullscreen, Pause, Restart, Hitboxes, `N`, and Touch toggle accessible while fullscreen.
5. **Preserving keyboard state when toggling touch controls (`SW-I5-02`):** Calling `event.preventDefault()` on `mousedown` for the Touch controls toggle button (matching Pause, Hitboxes, and Restart) prevents canvas blur when clicked on desktop, so held keyboard keys (`D` + `Space`) remain unbroken when hiding/showing the gamepad.
6. **Hardware/original-app verification boundary:** Automated Node tests run without a real WebGPU adapter, physical touchscreen, or Python `glfw` runtime. Real-WebGPU desktop, physical multitouch phone testing (`SW-I5-01`), and live side-by-side comparison with `python space-war.py 3` (`SW-I5-06`) will be explicitly reported as pending developer verification until executed and approved.
7. **Strict TypeScript compliance:** All new and modified TypeScript modules satisfy `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `allowImportingTsExtensions`).

---

## 4. Scope and Exclusions

### In Scope (`I5`)

- **Configurable translucent `VirtualGamepad` (`025`, `DEV-9`, `SW-I5-01`):**
  - `600×900` logical top-left board with elevated joystick at `[110, 740]` (`r = 72`, `knob = 30`, `deadZone = 10`) keeping bottom-left hearts at `y = 855` continuously legible, paired with Fire button at `[490, 740]` (`r = 64`) and translucent linear RGBA palette with active feedback.
  - Self-contained `input-host.ts` multi-contact touch & desktop mouse-as-contact channel (`pointerdown`/`move`/`up`/`cancel`/`lostpointercapture`/`leave`/`out`, `document` `scroll` capture resync, per-`pointerId` pointer capture, independent cancellation, `releaseTouches()`).
  - `canvas[data-gamepad-visible] { touch-action: none; }` applied strictly while the virtual gamepad is visible on a mounted view.
- **Touch + keyboard input fusion and hide/show neutralization (`SW-I5-01`, `SW-I5-02`):**
  - Combine continuous joystick `[dx, dy]` (`ax = dx * PLAYER_ACC`, `ay = dy * PLAYER_ACC`, `dy > 0 -> "fast"`, `dy < 0 -> "slow"`) and Fire button with keyboard input (held keyboard movement overrides joystick; Fire combines via OR; dead zone lets `PLAYER_FRICC` decelerate naturally).
  - Hiding the gamepad removes gamepad drawing, neutralizes touch contacts, releases touch captures, clears `data-gamepad-visible`, ignores prior fingers even after re-showing until lifted and pressed anew, and preserves held keyboard keys (`D` + `Space`).
- **Phone portrait & `?embed=1` layout adaptation (`SW-I5-03`, `SW-I5-04`):**
  - Responsive standalone and `?embed=1` layouts verified for `360×640`, `390×844`, and desktop viewports with zero horizontal overflow, exact `2:3` playfield framing, touch-friendly controls, and accessible Pause, Restart, Hitboxes, `N` (`N=3`), Touch toggle, and Fullscreen (with graceful fallback feedback), 100% localized in `?lang=es|en`.
- **Full cross-increment regression & lifecycle stress (`SW-I5-04`, `SW-I5-05`, `SW-I5-06`):**
  - Automated `30×` mount/unmount lifecycle hygiene test (controller + `input-host.ts`), `GPU_UNAVAILABLE` / `DEVICE_LOST` / `SURFACE_ERROR` error & retry coverage, `dist/` subpath/trailing-slash/MIME verification, complete bilingual key parity, and manual checklist covering desktop WebGPU, physical multitouch phone, and side-by-side comparison against original `python space-war.py`.

### Out of Scope (Excluded from `I5`)

- Audio synthesis, score/leaderboard, powerups, or gameplay changes beyond `reference.md`.
- Any edits to `apps/space-war/public/sprites/*`, `apps/space-war/docs/roadmap.md`, `DEGU`, or `space_war`.
- Committing, pushing, releasing, deploying, or adding CI publishing workflows.

---

## 5. Files to Create or Modify

| File | Action | Purpose (Minimal Change) |
| --- | --- | --- |
| `apps/space-war/src/gamepad.ts` | Create | Define `SPACE_WAR_GAMEPAD_CONFIG` (`600×900`, `DEV-9` elevated joystick `[110, 740]` & Fire `[490, 740]`, translucent palette), `NEUTRAL_GAMEPAD_STATE`, and `detectDefaultTouchControls()`. |
| `apps/space-war/src/player.ts` | Modify | Add optional `analogX?: number` / `analogY?: number` to `PlayerInputSnapshot`; export `combinePlayerInput(heldKeys, gamepad, gamepadVisible)`; apply continuous joystick acceleration, `dy > 0 -> "fast"` / `dy < 0 -> "slow"`, and idle friction in `updatePlayer`. |
| `apps/space-war/src/input-host.ts` | Modify | Extend `InputHostSink` (`pushTouch`, `resetTouches`, `canvasPosition`, `getDrawableSize`), `CanvasInputHostOptions` (`isTouchEnabled`), and `CanvasInputHost` (`releaseTouches`); add per-`pointerId` multi-contact touch & mouse-as-contact capture/cancel routing and `document` `scroll` resync. |
| `apps/space-war/src/view-controller.ts` | Modify | Extend `ManagedView` with `setVirtualGamepad`, `setVirtualGamepadVisible`, `updateVirtualGamepad`; add `touchControlsVisible` to `ControllerState`; wire `SPACE_WAR_GAMEPAD_CONFIG`, `pushTouch`, `resetTouches`, `canvasPosition`, `setTouchControlsVisible`, `toggleTouchControls`, touch-to-input fusion, and teardown cleanup. |
| `apps/space-war/src/i18n.ts` | Modify | Add localized ES/EN touch-controls strings (`touchControlsButton`, `touchControlsLabel`, `touchControlsOn`, `touchControlsOff`); finalize `subtitle` (removing `(I4)` tag) and update `controlsHint`. |
| `apps/space-war/src/main.ts` | Modify | Wire Touch controls toggle button (standalone + embed), `canvas[data-gamepad-visible]` attribute & `releaseTouches()` on hide, compact embed `N`/`N=3` controls, embed `shell` fullscreen target, and `detectDefaultTouchControls()` initialization. |
| `apps/space-war/src/style.css` | Modify | Add `canvas[data-gamepad-visible] { touch-action: none; }`, wrapping non-overlapping `.embed-toolbar` + `container-type: size` exact `2:3` embed stage, touch-friendly targets, and phone portrait (`360×640`, `390×844`) zero-overflow rules. |
| `apps/space-war/index.html` | Modify | Update fallback `<title>` from `"Space War — WebGPU Integration Probe"` to `"Space War — WebGPU Port"`. |
| `apps/space-war/test/integration.test.mjs` | Modify | Add `setVirtualGamepad`, `setVirtualGamepadVisible`, `updateVirtualGamepad` stubs to `createMockView` so all existing probe tests pass untouched. |
| `apps/space-war/test/i1.test.mjs` | Modify | Add `setVirtualGamepad`, `setVirtualGamepadVisible`, `updateVirtualGamepad` stubs to `createFakeView` so all `I1` tests pass untouched. |
| `apps/space-war/test/i2.test.mjs` | Modify | Add `setVirtualGamepad`, `setVirtualGamepadVisible`, `updateVirtualGamepad` stubs to `createFakeView` and `pushTouch`/`resetTouches`/`canvasPosition`/`getDrawableSize` to `bindCanvasInputHost` sink tests so all `I2` tests pass untouched. |
| `apps/space-war/test/i3.test.mjs` | Modify | Add `setVirtualGamepad`, `setVirtualGamepadVisible`, `updateVirtualGamepad` stubs to `createFakeView` and touch sink fields to `bindCanvasInputHost` test so all `I3` tests pass untouched. |
| `apps/space-war/test/i4.test.mjs` | Modify | Add `setVirtualGamepad`, `setVirtualGamepadVisible`, `updateVirtualGamepad` stubs to `createFakeView` so all `I4` tests pass untouched. |
| `apps/space-war/test/i5.test.mjs` | Create | Automated tests covering `SW-I5-01` .. `SW-I5-05` (real DEGU `createInput()` multi-contact touch tests, gamepad config & `DEV-9` clearance, touch/keyboard fusion, hide/show neutralization, `input-host` multi-pointer capture & cancel, responsive CSS/DOM contract, `DEVICE_LOST`/`SURFACE_ERROR`/30× mount/unmount lifecycle stress, and full ES/EN parity). |
| `apps/space-war/docs/verification.md` | Modify (at closure) | Record exact automated results and manual real-WebGPU / physical-touch / original-comparison status for `SW-I5-01` .. `SW-I5-06`. |

---

## 6. Data Structures

### 6.1 `gamepad.ts`

```ts
import type { VirtualGamepadConfig, VirtualGamepadState } from "@degu-gfx/core";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./config.ts";

export const NEUTRAL_GAMEPAD_STATE: VirtualGamepadState = {
  direction: [0, 0],
  buttonDown: false,
};

/**
 * Logical 600x900 top-left virtual gamepad layout (DEGU 025, DEV-9).
 * Bottom-left HUD hearts sit at y = 855 (x = 30, 75, 120); placing the
 * joystick at (110, 740) with radius 72 keeps its bottom edge at y = 812,
 * leaving 43 logical px vertical clearance above the heart row.
 */
export const SPACE_WAR_GAMEPAD_CONFIG: VirtualGamepadConfig = {
  boardSize: [LOGICAL_WIDTH, LOGICAL_HEIGHT],
  joystickCenter: [110, 740],
  joystickRadius: 72,
  knobRadius: 30,
  deadZone: 10,
  buttonCenter: [490, 740],
  buttonRadius: 64,
  palette: {
    base: [0.14, 0.2, 0.3, 0.34],
    knob: [0.75, 0.84, 0.96, 0.56],
    knobActive: [0.25, 0.78, 1.0, 0.82],
    button: [0.2, 0.55, 0.85, 0.42],
    buttonActive: [1.0, 0.58, 0.16, 0.82],
  },
};

export function detectDefaultTouchControls(
  win: { matchMedia?: Window["matchMedia"] } | undefined =
    typeof window !== "undefined" ? window : undefined,
  nav: { maxTouchPoints?: number } | undefined =
    typeof navigator !== "undefined" ? navigator : undefined,
): boolean;
```

### 6.2 `player.ts` (Additive Analog Fields & Input Fusion)

```ts
export interface PlayerInputSnapshot {
  readonly up: boolean;
  readonly down: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly fire: boolean;
  readonly analogX?: number;
  readonly analogY?: number;
}

export function combinePlayerInput(
  heldKeys: readonly string[],
  gamepad: VirtualGamepadState,
  gamepadVisible: boolean,
): PlayerInputSnapshot;
```

### 6.3 `input-host.ts` (Extended Multi-Contact Sink & Host)

```ts
export interface InputHostSink {
  pushInput(event: InputEvent): boolean;
  pushTouch?(event: TouchInputEvent): boolean;
  resetPointer(): boolean;
  resetTouches?(): boolean;
  canvasPosition?(client: InputPoint, metrics: CanvasMetrics): InputPoint | undefined;
  getDrawableSize?(): readonly [number, number];
  resize(width: number, height: number): void;
  pauseForInterruption(reason: AutoPauseReason): void;
  resetClock(): void;
}

export interface CanvasInputHostOptions {
  // Existing fields preserved, plus:
  readonly isTouchEnabled?: () => boolean;
}

export interface CanvasInputHost {
  syncSize(): void;
  syncFocus(): void;
  focusCanvas(): void;
  releaseTouches(): boolean;
  dispose(): void;
}
```
*(Keeping the new sink methods optional preserves backwards compatibility for existing `i2.test.mjs`/`i3.test.mjs` host tests while `main.ts` and `i5.test.mjs` wire all of them.)*

### 6.4 `view-controller.ts` (Full `VirtualGamepadView` Contract)

```ts
export interface ManagedView {
  resize(width: number, height: number): void;
  draw(): void;
  drawableSize(): readonly [number, number];
  setSceneClip(rect: PixelRect | null): void;
  registerSpriteImage(bytes: Uint8Array): SpriteImageId;
  releaseSpriteImage(image: SpriteImageId): void;
  setSpriteGroups(groups: readonly SpriteGroup2d[]): void;
  setColliderOverlays2d(worldToClip: Transform2d, overlays: readonly ColliderOverlay2d[]): void;
  setVirtualGamepad(config: VirtualGamepadConfig | null): void;
  setVirtualGamepadVisible(visible: boolean): void;
  updateVirtualGamepad(changes: readonly TouchInputEvent[]): VirtualGamepadState;
  dispose(): void;
}

export interface ControllerState {
  // Existing I4 fields preserved, plus:
  readonly touchControlsVisible: boolean;
}

export interface SpaceWarControllerOptions {
  // Existing I4 fields preserved, plus:
  readonly initialTouchControlsVisible?: boolean;
}

export interface SpaceWarController {
  // Existing I4 methods preserved, plus:
  pushTouch(event: TouchInputEvent): boolean;
  resetTouches(): boolean;
  canvasPosition(client: InputPoint, metrics: CanvasMetrics): InputPoint | undefined;
  setTouchControlsVisible(visible: boolean): void;
  toggleTouchControls(): void;
}
```

---

## 7. Public `@degu-gfx/core` API Operations and Lifecycle Order

1. **Mount (`init()`):**
   - Creates `view` (`VirtualGamepadView`), `camera`, `timeStepper` (`"fixed"`), `input` (`TouchInput`), and registers the 7 single-upload sprite sheets.
   - Configures the virtual gamepad once per view:
     1. `mounted.setVirtualGamepad(SPACE_WAR_GAMEPAD_CONFIG);`
     2. `mounted.setVirtualGamepadVisible(touchControlsVisible);`
   - Calls `applySizeAndDraw(...)`, rendering the initial frame (sprites + colliders + virtual gamepad when visible).
2. **Multi-Contact Pointer Handling (`input-host.ts`):**
   - When `isTouchEnabled?.()` is `true`, both `pointerType === "touch"` and primary `pointerType === "mouse"` (`button === 0`) are treated as touch contacts (matching DEGU `025` `canvas-input.mjs`):
     - `pointerdown`: syncs size/metrics (`origin`, `cssSize`, `drawableSize` from `sink.getDrawableSize()`), converts `[clientX, clientY]` via `sink.canvasPosition(...)`, checks point lies inside `[0, drawableWidth) × [0, drawableHeight)`, focuses canvas, calls `canvas.setPointerCapture(pointerId)` (catching `NotFoundError`), tracks `pointerId` in local `Set`, and forwards `sink.pushTouch({ type: "start", id: pointerId, position })`.
     - `pointermove`: if `pointerId` is tracked, syncs metrics and converts coordinates; if outside drawable bounds, calls `finishTouch(pointerId, "cancel")` (affecting only that `pointerId`); otherwise forwards `sink.pushTouch({ type: "move", id: pointerId, position })`.
     - `pointerup`: calls `finishTouch(pointerId, "end")` (releases capture for `pointerId` only and sends `{ type: "end", id: pointerId }`).
     - `pointercancel`, `lostpointercapture`, `pointerleave`, `pointerout`: calls `finishTouch(pointerId, "cancel", name !== "lostpointercapture")` for that `pointerId` only.
   - `document` `scroll` (`capture: true`), `window` `resize`, `ResizeObserver`, and `matchMedia` DPR change call `syncSize()`; any geometry/origin/DPR change releases touch captures and calls `sink.resetPointer()` (which resets both pointer and active touch contacts in DEGU `TouchInput`).
   - `releaseTouches()` releases only tracked pointer captures and calls `sink.resetTouches()` without disturbing keyboard focus or held keys.
3. **Touch-to-Gameplay Sync (`view-controller.ts`):**
   - Helper `syncGamepadAndInput(nextHeldKeys?)` drains `activeInput.readTouches().changes`, passes them to `activeView.updateVirtualGamepad(changes)` to obtain the live `VirtualGamepadState`, and computes `currentInput = combinePlayerInput(heldKeys, currentGamepad, state.touchControlsVisible)`.
   - Invoked immediately on `pushInput`, `pushTouch`, `resetPointer`, `resetTouches`, `setTouchControlsVisible`, `restart`, and at the start of `onAnimationFrame` before fixed-step updates.
4. **Show/Hide Virtual Gamepad (`setTouchControlsVisible(visible)`):**
   - Updates `state.touchControlsVisible` and emits state.
   - If mounted:
     - Calls `activeView.setVirtualGamepadVisible(visible)`.
     - When hiding (`!visible`), calls `activeInput.resetTouches()` (clearing only touches in DEGU `TouchInput`, leaving `heldKeys` intact!).
     - Calls `syncGamepadAndInput()` so `currentGamepad` is immediately neutral while keyboard input stays active.
     - If `status === "ready"`, calls `drawSceneWithCamera(...)` so the visual gamepad toggles immediately (even when paused).
   - `main.ts` synchronizes `canvas.toggleAttribute("data-gamepad-visible", state.touchControlsVisible && mounted)` and calls `inputHost.releaseTouches()` whenever transitioning from visible to hidden.
5. **Restart (`restart()`):**
   - Preserves `touchControlsVisible`, calls `clearHeldInput()`, `activeInput.resetPointer()`, `activeInput.resetTouches()`, and drains cancellations via `activeView.updateVirtualGamepad(activeInput.readTouches().changes)` so DEGU's gamepad starts at rest requiring fresh touches while keeping the 7 GPU sprite sheets untouched.
6. **Teardown (`dispose()`):**
   - Calls `view.setVirtualGamepad(null)`, `view.setColliderOverlays2d(IDENTITY_TRANSFORM, [])`, `view.setSpriteGroups([])`, `releaseSpriteAtlas(view, images)`, and `dispose()` on `input`, `timeStepper`, and `view` (idempotently).

---

## 8. Implementation Order

1. **Gamepad config & default touch detection (`gamepad.ts`):** Create `SPACE_WAR_GAMEPAD_CONFIG`, `NEUTRAL_GAMEPAD_STATE`, and `detectDefaultTouchControls()`.
2. **Analog + keyboard input fusion (`player.ts`):** Extend `PlayerInputSnapshot`, export `combinePlayerInput`, and update `updatePlayer` for continuous `[ax, ay]` movement, thruster switching (`dy > 0` / `dy < 0`), and idle friction without altering keyboard behavior.
3. **Multi-contact pointer/touch host adapter (`input-host.ts`):** Add per-`pointerId` touch & desktop mouse-as-contact capture/cancel routing, `scroll` capture resync, and `releaseTouches()`.
4. **Controller `VirtualGamepad` integration (`view-controller.ts`):** Extend `ManagedView` and `SpaceWarController`, configure `SPACE_WAR_GAMEPAD_CONFIG`, wire `pushTouch`/`resetTouches`/`canvasPosition`/`setTouchControlsVisible`/`toggleTouchControls`, and clean up on `restart()` and `dispose()`.
5. **Localized UI, embed compaction, and phone portrait layout (`i18n.ts`, `main.ts`, `style.css`, `index.html`):** Add Touch toggle (standalone & embed), `data-gamepad-visible` -> `touch-action: none`, compact non-overlapping embed toolbar with `N`/`N=3`, `container-type: size` exact `2:3` embed framing, embed `shell` fullscreen, and portrait phone zero-overflow styling.
6. **Existing test mock alignment & `I5` test suite (`integration.test.mjs`, `i1.test.mjs`..`i4.test.mjs`, `i5.test.mjs`):** Add the 3 `VirtualGamepadView` methods to existing mock views, write comprehensive `SW-I5-01`..`SW-I5-05` tests (including real DEGU `createInput()` multi-contact tests and 30× lifecycle stress), run `typecheck`/`build`/`test`/preview checks, and update `verification.md`.

---

## 9. Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| **Virtual joystick obscures bottom-left HUD hearts (`DEV-9`)** | Players cannot read remaining lives on mobile. | Position joystick at `[110, 740]` (`r = 72`, bottom edge `812`) with translucent palette (`alpha 0.34–0.56`), keeping all 3 hearts at `y = 855` (`43` logical px below) unobstructed; assert bounds, disjointness, and clearance in `SW-I5-01`. |
| **Hiding gamepad drops held keyboard keys or fails to ignore lingering fingers (`SW-I5-02`)** | Desktop/hybrid players lose `D`+`Space` movement or old touches leak back on re-show. | Use `activeInput.resetTouches()` (never `cancel`/`focus(false)`) and `mousedown` `preventDefault()` on the Touch toggle button; call `inputHost.releaseTouches()` on hide; verify with real `@degu-gfx/core` `createInput()` in `SW-I5-02`. |
| **Browser scroll/zoom hijacks touch drags on mobile** | Dragging joystick scrolls the page instead of steering the ship. | Toggle `data-gamepad-visible` on `canvas` strictly when the gamepad is mounted & visible, paired with `canvas[data-gamepad-visible] { touch-action: none; }` (exact DEGU `025` rule); restore normal scrolling when hidden. |
| **Multi-touch cancellation leaks across fingers (`SW-I5-01`)** | Lifting or cancelling Fire stops joystick movement (or vice versa). | Track each `pointerId` independently in a `Set`, call `releasePointerCapture(pointerId)` and `pushTouch({ type: "end" \| "cancel", id: pointerId })` per ID only, and verify concurrent 2-finger sequences with real DEGU `createInput()`. |
| **Embed toolbar overlaps enemies or overflows on `360×640` phones (`SW-I5-03`)** | Controls clip off-screen or cover Enemy 0/1/2 spawns. | Move `.embed-toolbar` into a compact wrapping flex bar above `.stage-wrap` and size `.shell--embed .stage` with `container-type: size` (`100cqi`/`100cqb`) so `2:3` framing and all controls fit with zero overflow. |
| **Stale listeners or leaked GPU resources across repeated mount/unmount (`SW-I5-05`)** | Memory/event leak after retries or SPA/iframe lifecycles. | Bind all `input-host.ts` listeners to one `AbortController` + `ResizeObserver.disconnect()`; call `setVirtualGamepad(null)`, `setColliderOverlays2d(..., [])`, `setSpriteGroups([])`, and `releaseSpriteAtlas` on teardown; verify with a `30×` mount/unmount stress test. |
| **Existing `I1`–`I4` fake views lack `VirtualGamepadView` methods** | Calling `setVirtualGamepad` / `setVirtualGamepadVisible` / `updateVirtualGamepad` breaks earlier unit tests. | Add the 3 methods to existing test mocks in `integration.test.mjs` and `i1..i4.test.mjs` without altering any existing assertion. |

---

## 10. Test Cases by Verification ID

### New `I5` Tests (`apps/space-war/test/i5.test.mjs`)

- **`SW-I5-01` (Concurrent multitouch joystick + Fire, independent cancellation, dead zone, and `DEV-9` heart clearance):**
  - Validate `SPACE_WAR_GAMEPAD_CONFIG` satisfies every DEGU `025` constraint (finite float32, positive board `[600, 900]`, `0 < knobRadius < joystickRadius`, `0 <= deadZone < joystickRadius`, RGBA in `[0, 1]`, both zones inside board, disjoint zones) AND `DEV-9` vertical clearance (`joystickCenter[1] + joystickRadius <= 820 < 855`).
  - Using the **real** `@degu-gfx/core` `createInput()` (`TouchInput`) wired to a faithful `VirtualGamepad` mock view inside `createSpaceWarController`:
    - Finger 1 starts inside joystick and drags up-right (outside dead zone) while Finger 2 starts inside Fire -> assert simultaneous continuous ship movement (`vx > 0`, `vy > 0`, `"fast"` animation) and continuous player bullet firing.
    - Verify dead zone produces exact `[0, 0]` direction (ship decelerates via `PLAYER_FRICC`), and outer drag clamps direction length `<= 1`.
    - Release/cancel Finger 2 while keeping Finger 1 active -> Fire stops immediately while joystick steering continues uninterrupted.
    - Re-press Fire with Finger 3, then cancel Finger 1 while keeping Finger 3 -> joystick neutralizes while Fire stays active.
  - Test `bindCanvasInputHost` with concurrent multi-pointer events (`pointerType: "touch"` with two `pointerId`s, plus desktop `pointerType: "mouse"` primary contact when touch controls are enabled): verify independent `setPointerCapture`/`releasePointerCapture`, `NotFoundError` capture safety, out-of-bounds/leave/cancel affects only the target `pointerId`, and `scroll` resyncs origin & resets mapping.
- **`SW-I5-02` (Show/hide neutralization, keyboard preservation, and fresh-start requirement):**
  - Using real `@degu-gfx/core` `createInput()`: hold keyboard `KeyD` + `Space` AND hold virtual joystick (finger 1) + Fire (finger 2).
  - Call `controller.setTouchControlsVisible(false)` and `inputHost.releaseTouches()`:
    - Assert `setVirtualGamepadVisible(false)` called, `resetTouches()` called, touch pointer captures released, touch state neutralized, and keyboard `KeyD` + `Space` remain held and keep moving right + shooting!
  - Move lingering finger 1 while hidden -> ignored.
  - Call `controller.setTouchControlsVisible(true)` and move lingering finger 1 again -> still ignored (requires fresh start).
  - Start fresh finger 3 inside joystick (with keyboard released) -> joystick responds immediately.
  - Verify `combinePlayerInput`: keyboard movement overrides joystick when held; Fire combines via OR (`kbFire || buttonDown`); `dy < 0` switches `"fast" -> "slow"`.
- **`SW-I5-03` (Narrow/phone portrait layout & responsive contract):**
  - Verify `detectDefaultTouchControls` across coarse-pointer / `maxTouchPoints > 0` (returns `true`) vs desktop fine-pointer / `maxTouchPoints === 0` (returns `false`).
  - Static contract check on `apps/space-war/src/style.css` and `apps/space-war/src/main.ts`:
    - `canvas[data-gamepad-visible]` applies `touch-action: none`.
    - `.shell--embed .stage-wrap` uses `container-type: size` and `2:3` `cqi`/`cqb` framing; `.embed-toolbar` wraps cleanly (`flex-wrap: wrap`) with `Touch`, `Hitboxes`, `Pause`, `Restart`, `N` (`N=3`), and `Fullscreen` controls.
    - Narrow mobile media rules (`<= 820px` / `<= 480px`) exist without fixed widths exceeding `360px` and with touch-friendly button sizing.
- **`SW-I5-04` (Embed integration, bilingual ES/EN parity, and `dist/` subpath contract):**
  - Verify complete ES/EN key parity and non-empty distinct translations for all new `I5` keys (`touchControlsButton`, `touchControlsLabel`, `touchControlsOn`, `touchControlsOff`, updated `subtitle` without `(I4)` tag, updated `controlsHint`).
  - Re-verify `tests/dist.test.mjs` preview server checks (`/space-war` -> `301 /space-war/`, `/space-war?embed=1&lang=es` -> `301 /space-war/?embed=1&lang=es`, relative `./assets/` & `./sprites/`, `application/wasm` & `image/png` MIME types).
- **`SW-I5-05` (Error diagnostics & `30×` mount/unmount lifecycle stress):**
  - Verify `GPU_UNAVAILABLE`, `DEVICE_LOST` (both during `init()` and mid-frame `draw()`), and `SURFACE_ERROR` (during `resize()` / `draw()`) transition cleanly to `status === "error"` with exact `error.code`, clean up active resources without uncaught rejections, and recover cleanly on `init()` retry.
  - Run `30` consecutive `init()` -> frame tick -> `pushTouch()` -> `dispose()` cycles on `createSpaceWarController`: assert `registerSpriteImage === 210` (`7 × 30`), `releaseSpriteImage === 210`, `setVirtualGamepad(null) === 30`, `view.dispose() === 30`, `timeStepper.dispose() === 30`, `input.dispose() === 30`, and `cameraFrame.dispose === cameraFrame.created`.
  - Run `30` consecutive `bindCanvasInputHost()` -> events -> `dispose()` cycles on a mock DOM target tracking `addEventListener`/`removeEventListener` and `ResizeObserver.observe`/`disconnect`: assert net leaked listeners `=== 0` and net active observers `=== 0`.

### Previous-Increment Regression Checks

Verify bootstrap and `I1`–`I4` guarantees remain unbroken alongside `I5`:

1. **Package & boundary isolation (`tests/package.test.mjs`):** Exact `@degu-gfx/core@0.1.0-rc.1` pin and lockfile integrity; zero sibling repo / internal `dist/` / `file:` / raw Wasm imports across all `apps/space-war/src/*.ts` files (including new `gamepad.ts`).
2. **Production bundle & subpath contract (`tests/dist.test.mjs`):** `dist/index.html` links `./space-war/` without game JS/Wasm; `dist/space-war/` has relative `./assets/...`, 1 `.wasm`, 0 `.tgz`, 0 private paths, all 7 untouched PNGs byte-identical; preview server enforces `/space-war` -> `301 /space-war/` preserving query params, serves `application/wasm` & `image/png`, and blocks traversal.
3. **Probe shell & `I1` contracts (`integration.test.mjs`, `i1.test.mjs`):** `parsePageOptions`/`buildModeSearch`, `resolveAssetUrl`, 100% ES/EN key parity, `computePhysicalSize`, explicit `init()`, error/retry recovery (`GPU_UNAVAILABLE`, `TEXTURE_LOAD_FAILED`, `INVALID_TEXTURE`), mid-fetch abort, idempotent `dispose()`, black clear `[0, 0, 0, 1]`, `Camera2d([600, 900])` + `setSceneClip` + 1:1 `frame.dispose()`, 7 single-upload sheets & 295 `PixelRect` bounds, and 3-layer `1 : 2 : 4` parallax recycling.
4. **`I2` contracts (`i2.test.mjs`):** Fixed 60 Hz equivalence across 60/120/144 Hz + `250 ms` -> `6`-step clamp (`SW-I2-01`), player physics/bounds/`DEV-4`/`DEV-8` (`SW-I2-02`), held-`Space` shooting (`SW-I2-03`), 3 blue hearts HUD (`SW-I2-04`), manual pause & `COR-02` `P`-release fix (`SW-I2-05`, `SW-I2-06`), visibility/blur/`pagehide`/zero-size auto-pause (`SW-I2-07`), and `Esc` keyboard exit (`SW-I2-08`).
5. **`I3` contracts (`i3.test.mjs`):** `N = 3, 5, 6, 7, 11, 12, 13` wave spawning & `COR-01`/`DEV-7` guard (`SW-I3-01`..`04`), Enemy 2 `DEV-1` zero-division guard (`SW-I3-05`), Enemy 0/1/2 patterns (`SW-I3-06`..`08`), aspect-corrected collisions/explosions/hurt i-frames/layer order (`SW-I3-09`), `Tab` + DOM `DEV-6` active-only hitboxes & `Esc` -> `Tab` freedom (`SW-I3-10`), and `N` validation (`SW-I3-11`).
6. **`I4` contracts (`i4.test.mjs`):** Defeat 10-frame explosion -> enemy flee -> 1 s linear-RGB grayscale + colored growing `YOU DIED` (`SW-I4-01`), Victory `"fast"` upward exit + 22-frame `You Win!` (`SW-I4-02`), `DEV-2` pause in endgames & `DEV-3` Defeat-over-Victory lock (`SW-I4-03`), and `ENH-01` zero-reload Restart across 5 cycles with `0` GPU sheet re-uploads (`SW-I4-04`).

---

## 11. Verification Commands

Run from the repository root (`degu-ports`) on Windows PowerShell:

```powershell
# 1. Static type check across workspaces
npm.cmd run typecheck

# 2. Production build (updates dist/index.html and dist/space-war/ only)
npm.cmd run build

# 3. Full automated test suite (package, dist, integration probe, I1, I2, I3, I4, and new I5 tests)
npm.cmd test

# 4. Serve built dist/ locally for manual real-WebGPU, mobile, embed, and side-by-side verification
npm.cmd run preview
```

---

## 12. Real-WebGPU Manual Visual & Physical-Device Checklist

Open `http://127.0.0.1:4173/space-war/` (and `?embed=1`, `?lang=es`, `?lang=en`) in a WebGPU-enabled desktop browser and on a physical multitouch WebGPU phone/tablet after running `npm.cmd run build` and `npm.cmd run preview`:

| # | Check | Action | Expected Result |
| --- | --- | --- | --- |
| 1 | **Virtual gamepad & `DEV-9` heart clearance (`SW-I5-01`)** | Toggle **Touch / Táctil** on (or open on a phone where it starts enabled). Inspect bottom-left hearts vs joystick. Drag joystick with thumb 1 while holding Fire with thumb 2; lift thumb 2 while dragging thumb 1; lift thumb 1 while holding thumb 2. (Also test mouse-as-contact on desktop.) | Translucent joystick sits cleanly above the 3 bottom-left hearts (`y = 740` vs hearts at `y = 855`) so all 3 hearts remain continuously legible; simultaneous smooth analog steering + continuous fire works; active knob/button highlight tracks each finger; lifting/cancelling one finger never disrupts the other; page never scrolls while dragging on the canvas. |
| 2 | **Hide/show neutralization & keyboard preservation (`SW-I5-02`)** | Hold `D` + `Space` on keyboard while also holding touch controls; click/tap **Touch / Táctil** off; move existing finger; toggle **Touch / Táctil** back on; start a fresh press. | Hiding immediately removes the gamepad overlay, cancels touch controls, restores normal page touch-scrolling, and keeps `D` + `Space` moving right and shooting uninterrupted; lingering finger is ignored after re-showing until lifted and pressed anew. |
| 3 | **Phone portrait & `?embed=1` layout (`SW-I5-03`, `SW-I5-04`)** | Inspect standalone and `?embed=1` at `360×640` and `390×844` (portrait phone & narrow desktop window) in both `?lang=es` and `?lang=en`; test Fullscreen toggle (and unsupported fallback if available) and trailing-slash redirect `/space-war?embed=1&lang=es`. | Zero horizontal overflow; `2:3` playfield fits cleanly with no aspect distortion; Pause, Restart, Hitboxes, `N` (`N=3`), Touch toggle, and Fullscreen are reachable with comfortable tap targets and zero overlap over enemies; all labels match `?lang=es\|en` cleanly (no `(I4)` text). |
| 4 | **WebGPU unavailable & recovery (`SW-I5-05`)** | Open in a context with WebGPU disabled (or unsupported browser), then retry in a WebGPU-enabled window; trigger repeated Dispose -> Initialize WebGPU cycles. | Actionable localized ES/EN `GPU_UNAVAILABLE` diagnostics and Retry button appear cleanly; repeated mount/unmount cycles keep rendering crisply with zero console errors or duplicated network fetches. |
| 5 | **Full `I1`–`I4` regression & original side-by-side (`SW-I5-06`)** | Run original `cd code && python space-war.py 3` (plus `N = 6`, `7`) alongside `dist/space-war/` in WebGPU browser. Compare parallax `1:2:4`, ship inertia & `Space` cadence, `A` + `P` pause/resume (`COR-02`), `N = 6` wave count (`COR-01`), Enemy 0/1/2 patterns, `Tab` hitboxes (`DEV-6`), `Esc` exit, 1 s grayscale + colored `YOU DIED`, `You Win!`, pause in endgames (`DEV-2`), and Restart (`ENH-01`). | Visual layering, scroll speeds, physics feel, combat patterns, hitboxes, and endgames match within [verification.md §3](./verification.md#3-justified-tolerances), with all 3 core corrections (`COR-01`..`03`) and approved deviations (`DEV-1`..`09`) behaving cleanly. |

---

## 13. Implementation Closure (Approved)

- **State:** `I5` completed and approved (implemented from `642ccbd260bdc0a041dd7dc43ed007a46d09766c` with `@degu-gfx/core@0.1.0-rc.1`). All five roadmap increments (`I1`–`I5`) are complete. No commits or deploys were made.
- **Files created/updated:**
  - Created: `apps/space-war/src/gamepad.ts`, `apps/space-war/test/i5.test.mjs`.
  - Modified: `apps/space-war/src/player.ts`, `apps/space-war/src/input-host.ts`, `apps/space-war/src/view-controller.ts`, `apps/space-war/src/i18n.ts`, `apps/space-war/src/main.ts`, `apps/space-war/src/style.css`, `apps/space-war/index.html`, mock views in `apps/space-war/test/{integration,i1,i2,i3,i4}.test.mjs`, and docs `apps/space-war/docs/{verification,roadmap,active}.md`.
- **Automated results (headless Node — no real WebGPU or Wasm `fetch("file://...")`):**
  - `npm.cmd run typecheck`: exit `0`.
  - `npm.cmd run build`: exit `0` (`dist/index.html` + `dist/space-war/`: `degu_web_bg-DWuOnQSd.wasm`, `index-BvQnb-FZ.css`, `degu_web-DRYY5zvo.js`, `index-Boq3ta63.js`).
  - `npm.cmd test`: `50 / 50` passed (`0` fail, `0` skipped) covering `SW-I5-01`..`SW-I5-05` and full regression across bootstrap and `I1`–`I4`.
  - Preview probe (`scripts/preview.mjs` against `dist/`): `/` `200 text/html`, `/space-war` `301 /space-war/`, `/space-war?embed=1&lang=es` `301 /space-war/?embed=1&lang=es`, `/space-war/` `200 text/html`, and all 7 `/space-war/sprites/*.png` `200 image/png`.
  - Note on test environment: Node.js `undici` rejects `fetch()` on `file://` `.wasm` URLs, so `i5.test.mjs` exercises `createSpaceWarController` and `bindCanvasInputHost` with contract-faithful JS mirrors of DEGU `TouchInput` and `VirtualGamepad` (`025`). Real Wasm `TouchInput` + `VirtualGamepad` rendering was verified manually in the browser.
- **Manual verification:** Approved by developer on 2026-12-28 (`SW-I5-01`..`SW-I5-06`, including physical multitouch, responsive/embed/fullscreen, WebGPU-disabled recovery, and side-by-side original comparison).

