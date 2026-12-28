# Active Plan — Space War Increment `I4`

## 1. Metadata and Baseline

| Field | Value |
| --- | --- |
| **Increment ID** | `I4` — Endgames, effects, final corrections, and restart |
| **Starting Commit SHA (`degu-ports`)** | `67d722330aeeaa2f669b454ec3b97ee98f4ea1b5` (`feat(space-war): implement I3 waves, enemy projectiles, collisions, damage, and hitboxes`) |
| **Working Tree at Planning** | Clean on `feat/space-war-bootstrap` (`git status --short` empty). Prior `apps/space-war/docs/active.md` carried `## 13. Implementation Closure (Approved)` for `I3` ("Ready to plan `I4` when requested"), committed in `67d72233`, so there is no open active-plan conflict. |
| **Previous Increment** | `I3` — Waves, enemy projectiles, collisions, damage, and hitboxes (`67d72233`; automated `typecheck`, `build`, `37 / 37` tests, and preview route checks passed, and manual real-WebGPU check approved on 2026-12-28 for `SW-I3-01`..`SW-I3-11`, recorded in [roadmap.md](./roadmap.md) and [verification.md](./verification.md)). |
| **Exact Runtime Dependency** | `@degu-gfx/core@0.1.0-rc.1` (`apps/space-war/package.json` & root `package-lock.json`) |
| **Dependency Release URL** | `https://github.com/sebastianolmos/degu/releases/download/v0.1.0-rc.1/degu-gfx-core-0.1.0-rc.1.tgz` |
| **Dependency Integrity** | Tarball SHA-256 `5b4e7068fc461f18ab994572ca2040212897c2a787833b2a8bba117926f4eb75`; Lockfile SHA-512 `sha512-MwpUrgdRSYM+z65XRhz3kAySPsDvKtQx6SmDPh3X+N0PCR044akDooXdteGA8ESr4bVYcXgnE+CtQQYZMx1BTg==` |
| **Read-Only Reference SHAs** | `sebastianolmos/space_war`: `d33210c8d4358f22b9457c5f27e60221b65a9b8f`; `sebastianolmos/degu`: `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` |
| **Verification IDs** | `SW-I4-01` .. `SW-I4-04` (plus bootstrap, `I1`, `I2`, and `I3` regression) |

---

## 2. Verified Evidence and Symbol Contrast

### 2.1 Repository, Previous Increment, and Installed SDK Checks

- `git rev-parse HEAD` in `degu-ports` is `67d722330aeeaa2f669b454ec3b97ee98f4ea1b5` on branch `feat/space-war-bootstrap` with a clean working tree (`git status --short` empty).
- Both read-only reference clones match the pinned SHAs: `d33210c8d4358f22b9457c5f27e60221b65a9b8f` (`space_war`) and `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` (`degu`).
- Installed `node_modules/@degu-gfx/core/package.json` reports `"version": "0.1.0-rc.1"` (`"license": "MIT"`), matching the root `package-lock.json` release URL and SHA-512 integrity enforced by `tests/package.test.mjs`.
- Installed `node_modules/@degu-gfx/core/dist/index.d.ts` confirms `SpriteCanvasView` (extended by `VirtualGamepadView`, returned by `createView`) exposes `setSpriteGroups(groups: readonly SpriteGroup2d[]): void` where `SpriteGroup2d = { readonly draws: readonly Sprite2d[]; readonly grayscale: number }`, matching `degu` commit `1d209970` (`packages/core/src/index.ts`, `docs/api/textures.md`, and `demos/typescript/src/scenes/grayscale-transition.ts`). Passing `[]` clears all sprites and releases image references before `releaseSpriteImage`.
- All four endgame atlas clips are already encoded, single-uploaded (`7` sheets total), and bounds-verified in `apps/space-war/src/atlas.ts` (`SW-I1-02`):
  - `ATLAS_CLIPS.playerExplode` (`playerSheet.png`, 10 frames of `128×128`, `9 fps`, `loop: false`).
  - `ATLAS_CLIPS.gameOverBackdrop` (`gameover_sheet.png`, 10 frames of `256×76` col 0, `9 fps`, `loop: false`).
  - `ATLAS_CLIPS.gameOverLetters` (`gameover_sheet.png`, 10 frames of `256×76` col 1, `9 fps`, `loop: false`).
  - `ATLAS_CLIPS.winAppear` (`win_sheet.png`, 22 frames of `128×192`, `12 fps`, `loop: false`).
- Read-only baseline verification on `67d72233`: `npm.cmd run typecheck` exited `0`, and `npm.cmd test` passed `37 / 37` tests (`tests/package.test.mjs`, `tests/dist.test.mjs`, `apps/space-war/test/integration.test.mjs`, `apps/space-war/test/i1.test.mjs`, `apps/space-war/test/i2.test.mjs`, `apps/space-war/test/i3.test.mjs`).

### 2.2 Original `space_war` Symbols vs. `@degu-gfx/core@0.1.0-rc.1` and DEGU Demos

| Original `space_war` Symbol (`d33210c8`) | Public `@degu-gfx/core@0.1.0-rc.1` API | Closest DEGU TS Demo (`1d209970`) | Port Alignment Notes |
| --- | --- | --- | --- |
| `playerObject.isExploding`, `playerObject.isDead`, `explode_frames` (`10` frames @ `9 fps`), `player.childs[0] = SceneGraphNode("None")` (`player_object.py:62-63, 111, 117, 296-305`) | `Sprite2d` (`ATLAS_CLIPS.playerExplode`, `filter: "nearest"`, `alpha: "blend"`) inside `SpriteGroup2d[0]` | `021` (`atlas-playback.ts`) | On 3rd hit (`health === 0`), remove 3rd heart, set `canCollide = false`, `isExploding = true`, switch to `"explode"` (`10` frames @ `9 fps`, one-shot). Once `animation.isFinished`, set `isDead = true` and omit player sprite (`buildPlayerSprites` returns `[]`). |
| `ENEMY_LEAVE_SPEED (0.15)` downward exit when `player.isExploding` (`enemies.py:19, 397, 430-440`) | `Sprite2d` inside `SpriteGroup2d[0]` (`grayscale` applied once `player.isDead`) | `024` (`grayscale-transition.ts`) | While `player.isExploding || player.isDead`, stop spawning waves, firing, and enemy-vs-bullet hits; finish/remove already-exploding enemies; set surviving enemies `canCollide = false` (`DEV-6`) and drift them downward at `0.15 * (2/3)` NDC/s (`45 px/s`) until `y <= -1.5` while continuing their `"flying"` wing animation. |
| `grayScaleShaderProgram` + `color` (`1 -> 0` at `1.0/s`) + `BACKGROUND_ANIM` + `LETTERS_ANIM` (`scale` `0 -> 0.3` at `0.1/s`) (`gameover.py:18-24, 26-132, 140-186`) | `view.setSpriteGroups([{ draws: worldAndHud, grayscale }, { draws: banner, grayscale: 0 }])` (`DEV-5`, no shader recompile) | `024` (`grayscale-transition.ts`) | Once `player.isDead === true`, ramp Group 0 `grayscale` from `0` to `1` over `1.0 s` (`linear RGB` per `DEV-5` & [verification.md §3](./verification.md#3-justified-tolerances)), while Group 1 (`grayscale: 0`) draws colored 10-frame backdrop (`[2, 2/3]` = `600×300 px`) followed by growing 10-frame `YOU DIED` letters (`[2*(0.4+s), (2/3)*(0.4+s)]` = `240×120 px -> 420×210 px` over `3.0 s`). |
| `PLAYER_LEAVE_SPEED (0.1)` upward exit + `WIN_ANIM` (`22` frames @ `12 fps`, scale `[2, 2]`) (`space-war.py:115, 130-132`, `player_object.py:27, 307-320`, `gameover.py:155-159, 188-189`) | `view.setSpriteGroups([{ draws: worldAndHud, grayscale: 0 }, { draws: [winSprite], grayscale: 0 }])` | `024` (`grayscale-transition.ts`), `021` (`atlas-playback.ts`) | Triggers only after `getTotalRemainingEnemies === 0` (final enemy's 9-frame explosion finished) AND `!player.isExploding && !player.isDead` (`DEV-3`). Switches player to `"fast"`, sets `canCollide = false`, flies ship up at `0.1 * (2/3)` NDC/s (`30 px/s`) until `y >= 1.5`, and plays 22-frame `You Win!` (`12 fps`, full `600×900` frame, holding frame `21`). |
| Pause bypassed `updateGameOverAnim` / `updateWinAnim` (`space-war.py:127-132`, `gameover.py:169-170, 189`) | Shared `TimeStepper` (`setPaused`, `reset`, `advance`) driving all simulation & endgame updates | `013`, `024` (`grayscale-transition.ts`) | **`DEV-2` (`SW-I4-03`):** Pressing `P`, clicking Pause, or auto-pausing (`blur`/`hidden`) works in `"playing"`, `"defeat"`, and `"victory"` and freezes grayscale fade, `YOU DIED` frames/growth, and `You Win!` playback alongside the world. |
| Simultaneous last-enemy explosion + player fatal hit race (`player_object.py:197, 307-310`) | Explicit priority order in `updatePlayer` & controller tick loop | N/A (game logic) | **`DEV-3` (`SW-I4-03`):** Once `player.isExploding === true` (`health === 0`), Defeat is locked in; finishing the last enemy explosion can never switch the player to `"fast"` or trigger Victory. |
| No restart (`space-war.py:179` runs `setup()` once) | `controller.restart()` reusing existing `view` + 7 registered `SpriteImageId`s; resets `TimeStepper` + `TouchInput` (`cancel`, `resetPointer`, `resetTouches`) | `024` (`reset()`) | **`ENH-01` (`SW-I4-04`):** Zero-reload DOM Restart button (standalone panel, `?embed=1` toolbar, and Pause overlay) resets every field in [reference.md §6.2](./reference.md#62-global--stateful-fields-that-must-reset-on-restart), applies latest validated `N`, and performs `0` GPU texture re-uploads. |

---

## 3. Assumptions

1. **All endgame atlas clips are already registered in `I1`:** `playerExplode`, `gameOverBackdrop`, `gameOverLetters`, and `winAppear` are already in `ATLAS_CLIPS`, and all 7 PNG sheets are registered once on `init()`. `I4` keeps GPU registrations strictly at `7` on mount and `0` additional registrations on `restart()`.
2. **Unobstructed WebGPU endgame canvas (removing `I3` interim end overlay):** In `I3`, `main.ts` rendered a dark `.overlay--ended` over the canvas because `YOU DIED` / `You Win!` did not exist yet. In `I4`, `overlay.hidden = true` during `"ready"` whenever `!state.paused` (including `"defeat"` and `"victory"`) so the in-canvas colored `YOU DIED` and `You Win!` banners remain completely unobstructed. Status (`Defeat` / `Victory`) displays in the standalone panel, while the **Restart** button stays directly accessible in the standalone panel actions, the `?embed=1` compact toolbar, and the Pause overlay.
3. **No keyboard-shortcut conflict for Restart (minimal `input-host.ts` impact):** Restart is exposed via `controller.restart()` and the localized DOM Restart button from active play, paused state, Defeat, and Victory. Leaving `input-host.ts` untouched avoids accidental mid-combat resets when typing near `WASD` (`R`) and never conflicts with browser `Ctrl+R`/`Cmd+R` reload; meanwhile `Tab` is already unlocked outside `phase === "playing"`, so keyboard users can `Tab` directly to Restart on Defeat/Victory (or press `Esc` then `Tab` during active play).
4. **Hitboxes state on Restart (`reference.md §6.2`):** `controller.restart()` resets `showHitboxes` to `false` and clears collider overlays (`[]`) so every restarted run begins in the exact canonical fresh state (`SW-I4-04`). Toggling Hitboxes via the DOM button remains safe across all mounted phases, while `Tab` capture remains restricted to active focused gameplay (`status === "ready" && !paused && phase === "playing"`).
5. **Victory trigger timing vs. simultaneous fatal hit (`DEV-3`):** Each fixed step snapshots `enemiesAmountBefore = getTotalRemainingEnemies(activeEnemies)`, runs `Background -> Enemies -> Enemy_Bullets -> Player_Bullets -> Player(enemiesAmountBefore)`, and then resolves phase priority with Defeat checked **first** (`activePlayer.isExploding || activePlayer.isDead`). Thus:
   - If the player takes a 3rd hit before or on the exact same tick the last enemy finishes exploding, `activePlayer.isExploding === true` locks `"defeat"` permanently.
   - Otherwise, once `getTotalRemainingEnemies(activeEnemies) === 0`, `phase` transitions cleanly to `"victory"`, sets `activePlayer.canCollide = false`, switches the player to `"fast"`, and begins `You Win!` immediately.
6. **Exploding enemies during player death:** When `player.isExploding || player.isDead`, any enemy already in its 9-frame explosion continues advancing and is removed when `animation.isFinished` (preventing a frozen explosion frame from drifting down and naturally verifying `DEV-3` if that was the last enemy), while surviving non-exploding enemies set `canCollide = false` and drift downward at `ENEMY_LEAVE_SPEED` (`45 px/s`) until `y <= -1.5`.
7. **Linear-RGB grayscale tolerance (`DEV-5`):** Per [verification.md §3](./verification.md#3-justified-tolerances), DEGU `024` computes `(r+g+b)/3` in linear light before sRGB presentation, whereas the original GLSL shader averaged raw sRGB bytes. All three RGB channels are equal at `grayscale === 1`, alpha is preserved, and Group 1 (`grayscale: 0`) stays full color.
8. **Strict TypeScript compliance:** All new and edited modules satisfy `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `allowImportingTsExtensions`).

---

## 4. Scope and Exclusions

### In Scope (`I4`)

- **Grouped sprite submission (`DEV-5`, `024`):** Migrate `view-controller.ts` from `view.setSprites` to `view.setSpriteGroups([worldAndHudGroup, bannerGroup])`, clearing with `view.setSpriteGroups([])` on teardown.
- **Defeat sequence (`PAR-08`, `SW-I4-01`):** 10-frame player `"explode"` (`9 fps`, one-shot) -> `isDead = true` and hidden ship; surviving enemies stop fighting (`canCollide = false`) and drift down (`ENEMY_LEAVE_SPEED = 0.15` until `y <= -1.5`); Group 0 `grayscale` ramps `0 -> 1` over `1.0 s` while Group 1 (`grayscale: 0`) plays colored 10-frame `gameover_sheet.png` backdrop (`600×300 px`) and growing `YOU DIED` letters (`0.4 -> 0.7`, `240×120 -> 420×210 px` over `3.0 s`).
- **Victory sequence (`PAR-09`, `SW-I4-02`):** Triggered only after `getTotalRemainingEnemies === 0` (final enemy's 9-frame explosion finishes) and `!player.isExploding && !player.isDead`; player switches to `"fast"` (`canCollide = false`) and exits top (`PLAYER_LEAVE_SPEED = 0.1`, `30 px/s` until `y >= 1.5`); Group 1 renders colored 22-frame `win_sheet.png` (`12 fps`, full `600×900` frame, holding final frame `21`).
- **Final corrections (`DEV-2`, `DEV-3`, `SW-I4-03`):**
  - `DEV-2`: Pause (`P`, Pause button, blur/hidden auto-pause) works during `"playing"`, `"defeat"`, and `"victory"` and freezes grayscale, `YOU DIED`, and `You Win!` together with the world via the shared `TimeStepper`.
  - `DEV-3`: Defeat is locked as soon as `player.isExploding === true`, preventing 0-heart Victory resurrection when the last enemy finishes exploding first.
- **Zero-reload Restart (`ENH-01`, `SW-I4-04`):** `controller.restart()` and localized DOM Restart button accessible from active play, paused state, Defeat, and Victory (standalone panel, `?embed=1` toolbar, and Pause overlay), resetting all state in [reference.md §6.2](./reference.md#62-global--stateful-fields-that-must-reset-on-restart), applying the latest validated `N`, and reusing the 7 registered GPU sprite sheets.

### Out of Scope (Excluded from `I4`)

- `VirtualGamepad` (`025`), `TouchInput` touch routing (`pushTouch`/`readTouches`), elevated translucent joystick (`DEV-9`) -> `I5`.
- Phone portrait layout redesign, full `?embed=1` mobile HUD compaction, `30×` mount/unmount stress sweep, and physical multitouch / side-by-side Python comparison -> `I5`.
- Any edits to `apps/space-war/public/sprites/*`, `apps/space-war/src/input-host.ts`, `roadmap.md`, `DEGU`, or `space_war`.

---

## 5. Files to Create or Modify

| File | Action | Purpose (Minimal Change) |
| --- | --- | --- |
| `apps/space-war/src/endgame.ts` | Create | Encapsulate `EndgameState`, constants (`GAMEOVER_GRAYSCALE_RATE`, letter scale `0.4 -> 0.7`, backdrop `600×300`, win `600×900`), `createEndgameState`, `updateGameOverAnimation`, `updateWinAnimation`, `buildGameOverSprites`, and `buildWinSprites`. |
| `apps/space-war/src/player.ts` | Modify | Export `PLAYER_LEAVE_SPEED = 0.1`, `PLAYER_LEAVE_MAX_Y = 1.5`; extend `PlayerAnimKey` with `"explode"`; add `isDead: boolean` to `PlayerState`; handle 10-frame `"explode"` -> `isDead`, `DEV-3` Defeat-before-Victory priority, Victory `"fast"` upward exit (`enemiesAmount = 1` default preserving `I2`/`I3` calls), and hide player sprite once `isDead`. |
| `apps/space-war/src/enemies.ts` | Modify | Export `ENEMY_LEAVE_SPEED = 0.15`, `ENEMY_LEAVE_MIN_Y = -1.5`; when `player.isExploding \|\| player.isDead`, finish/prune already-exploding enemies and drift surviving enemies downward (`canCollide = false`, `45 px/s`) until `y <= -1.5` without spawning or shooting. |
| `apps/space-war/src/view-controller.ts` | Modify | Switch `ManagedView` from `setSprites` to `setSpriteGroups`; integrate `EndgameState` and two-group submission (`worldAndHud` + `banner`); keep rAF & Pause active across `"playing"`, `"defeat"`, and `"victory"` (`DEV-2`); enforce `DEV-3` priority; add zero-reload `restart()` reusing the 7 registered GPU sheets and clearing input/clock/colliders. |
| `apps/space-war/src/i18n.ts` | Modify | Add `restartButton` (`"Restart"` / `"Reiniciar"`); update `subtitle`, `enemyCountNextRun`, `statusDefeat`, and `statusVictory` (removing `I3` interim wording and unused interim-overlay keys). |
| `apps/space-war/src/main.ts` | Modify | Add localized Restart button to standalone panel, `?embed=1` toolbar, and Pause overlay (`mousedown` `preventDefault()`); enable Pause across all mounted phases (`DEV-2`); remove blocking `renderEndedOverlay` so WebGPU `YOU DIED` / `You Win!` banners render unobstructed. |
| `apps/space-war/src/style.css` | Modify | Replace unused `.overlay--ended` with minimal `.overlay__actions` flex styling for the Pause overlay buttons. |
| `apps/space-war/test/integration.test.mjs` | Modify | Add `setSpriteGroups() {}` to `createMockView` so all existing probe tests pass untouched. |
| `apps/space-war/test/i1.test.mjs` | Modify | Add `setSpriteGroups(groups)` (flattening into `spriteCalls`) to `createFakeView` so all `I1` assertions pass untouched. |
| `apps/space-war/test/i2.test.mjs` | Modify | Add `setSpriteGroups(groups)` (flattening into `spriteCalls`) to `createFakeView` so all `I2` assertions pass untouched. |
| `apps/space-war/test/i3.test.mjs` | Modify | Add `setSpriteGroups(groups)` (flattening into `spriteCalls`) to `createFakeView` so all `I3` assertions pass untouched. |
| `apps/space-war/test/i4.test.mjs` | Create | Headless deterministic unit and controller tests covering `SW-I4-01` .. `SW-I4-04`. |
| `apps/space-war/docs/verification.md` | Modify (at closure) | Record exact automated results and pending/completed manual real-WebGPU evidence for `SW-I4-01` .. `SW-I4-04`. |

---

## 6. Data Structures

### 6.1 `endgame.ts`

```ts
import type { Sprite2d, Transform2d } from "@degu-gfx/core";
import type { AnimationState } from "./animation.ts";
import type { SpriteImageMap } from "./atlas.ts";

export const GAMEOVER_GRAYSCALE_RATE = 1;       // 0 -> 1 over 1.0 s
export const GAMEOVER_LETTERS_SCALE_BASE = 0.4; // initial 240x120 px
export const GAMEOVER_LETTERS_SCALE_MAX = 0.3;  // +0.3 -> 0.7 final (420x210 px)
export const GAMEOVER_LETTERS_SCALE_RATE = 0.1; // 0 -> 0.3 over 3.0 s
export const GAMEOVER_BACKDROP_SCALE_X = 2;     // 600 px logical width
export const GAMEOVER_BACKDROP_SCALE_Y = 1;     // * ASPECT_SCALE_Y -> 300 px logical height
export const WIN_SCALE_X = 2;                   // 600 px logical width
export const WIN_SCALE_Y = 2;                   // 900 px logical height

export interface EndgameState {
  grayscale: number;                // [0, 1] for SpriteGroup2d[0]
  lettersScaleOffset: number;       // [0, 0.3] added to GAMEOVER_LETTERS_SCALE_BASE
  gameOverBackdrop: AnimationState; // 10 frames @ 9 fps, one-shot
  gameOverLetters: AnimationState;  // 10 frames @ 9 fps, one-shot
  winAppear: AnimationState;        // 22 frames @ 12 fps, one-shot
}
```

### 6.2 `player.ts` (Additive Fields for `I4`)

```ts
export const PLAYER_LEAVE_SPEED = 0.1; // 30 logical px/s upward
export const PLAYER_LEAVE_MAX_Y = 1.5;

export type PlayerAnimKey = "slow" | "fast" | "hurt" | "explode";

export interface PlayerState {
  // Existing I2/I3 fields preserved:
  x: number;
  y: number;
  vx: number;
  vy: number;
  animKey: PlayerAnimKey;
  animation: AnimationState;
  reloadTimer: number;
  hearts: number;
  nextBulletId: number;
  bullets: PlayerBullet[];
  health: number;
  isHurted: boolean;
  hurtTimer: number;
  isExploding: boolean;
  canCollide: boolean;
  // Added in I4:
  isDead: boolean; // initial false; set true once 10-frame "explode" finishes
}
```

Updated signature (backwards-compatible default `enemiesAmount = 1`):
```ts
export function updatePlayer(
  player: PlayerState,
  input: PlayerInputSnapshot,
  deltaSeconds: number,
  enemyBullets: readonly EnemyBulletHitTarget[] = [],
  enemiesAmount = 1,
): void;
```

Helper exported for controller Victory transition:
```ts
export function enterPlayerVictoryState(player: PlayerState): void;
```
(Sets `player.canCollide = false` and switches `player.animKey` to `"fast"` if not already `"fast"`.)

### 6.3 `enemies.ts` (Additive Constants for `I4`)

```ts
export const ENEMY_LEAVE_SPEED = 0.15; // 45 logical px/s downward
export const ENEMY_LEAVE_MIN_Y = -1.5;
```

### 6.4 `view-controller.ts`

`ManagedView` replaces `setSprites` with `setSpriteGroups`:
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
  dispose(): void;
}
```

`SpaceWarController` adds:
```ts
restart(): boolean;
```

`ControllerState` retains its exact `I3` shape (`status`, `phase`, `paused`, `pauseReason`, `showHitboxes`, `configuredEnemyCount`, `remainingEnemies`, `playerHealth`, `physicalSize`, `drawableSize`, `error`) so all existing consumers stay stable.

---

## 7. Public `@degu-gfx/core` API Operations and Lifecycle Order

1. **Mount (`init()`):**
   - Unchanged resource creation (`createView`, `createCamera2d([600, 900])`, `createTimeStepper()` in `"fixed"` mode, `createInput()`, 7 single-upload `registerSpriteAtlas` calls).
   - Creates `activeBackground`, `activeEnemies`, `activePlayer`, and `activeEndgame = createEndgameState()`.
2. **Input Handling (`pushInput(event)`):**
   - Forward to `activeInput.push(event)` and drain `activeInput.read()`.
   - `KeyP` (`down && !repeat`): calls `togglePause()` across **all** mounted phases (`"playing"`, `"defeat"`, `"victory"`, `DEV-2`).
   - `Tab` (`down && !repeat`): calls `toggleHitboxes()` strictly when `status === "ready" && !paused && phase === "playing"` (preserving `SW-I3-10` & keyboard accessibility on endgames).
   - `focus` (`focused === false`): calls `setPaused(true, "blur")` across **all** mounted phases (`DEV-2`).
3. **Fixed-Step Simulation Order (`onAnimationFrame`, `steps.count` iterations of `dt = 1/60`):**
   Runs whenever `status === "ready" && !paused` across `"playing"`, `"defeat"`, and `"victory"`:
   1. Snapshot `const enemiesAmountBefore = getTotalRemainingEnemies(activeEnemies);`
   2. `updateBackground(activeBackground, dt, random);`
   3. `updateEnemies(activeEnemies, activePlayer, dt, random);` (normal waves while `!isExploding && !isDead`; fleeing downward + finishing active enemy explosions while `isExploding || isDead`).
   4. `updateEnemyBullets(activeEnemies, dt);`
   5. `updatePlayerBullets(activePlayer, dt);`
   6. `updatePlayer(activePlayer, currentInput, dt, activeEnemies.bullets, nextPhase === "victory" ? 0 : enemiesAmountBefore);`
   7. Endgame priority & effect advance (`DEV-2`, `DEV-3`):
      - If `activePlayer.isExploding || activePlayer.isDead`:
        - `nextPhase = "defeat";` (locked permanently until `restart()`)
        - If `activePlayer.isDead`: `updateGameOverAnimation(activeEndgame, dt);`
      - Else if `nextPhase === "victory"`:
        - `updateWinAnimation(activeEndgame, dt);`
      - Else if `getTotalRemainingEnemies(activeEnemies) === 0`:
        - `nextPhase = "victory";`
        - `enterPlayerVictoryState(activePlayer);`
        - (Frame `0` of `winAppear` displays immediately on this draw; subsequent ticks advance `winAppear` and upward exit.)
4. **Grouped Sprite & Collider Submission (`drawSceneWithCamera`):**
   Inside `try { ... } finally { frame.dispose(); }`:
   1. `view.setSceneClip(frame.clipRect);`
   2. Build Group 0 (`worldAndHud`) in exact back-to-front order:
      `Nebulae -> Stars -> Planets -> Enemy_Bullets -> Enemies -> Player -> Player_Bullets -> Hearts`.
   3. Build Group 1 (`banner`):
      - `player.isDead` -> `buildGameOverSprites(endgame, images, frame.worldToClip)` (`[backdrop, letters]`)
      - Else `phase === "victory"` -> `buildWinSprites(endgame, images, frame.worldToClip)` (`[winSprite]`)
      - Else -> `[]`
   4. `view.setSpriteGroups([{ draws: worldAndHud, grayscale: player.isDead ? endgame.grayscale : 0 }, { draws: banner, grayscale: 0 }]);`
   5. `view.setColliderOverlays2d(frame.worldToClip, showHitboxes ? buildColliderOverlays2d(player, enemies) : []);`
   6. `view.draw();`
5. **Zero-Reload Restart (`restart()`):**
   - Guards `isMounted()`.
   - `stopLoop()`, `activeTimeStepper.setPaused(false)`, `activeTimeStepper.reset()`, `previousTimestampMs = null`.
   - `clearHeldInput()`, `activeInput.resetPointer()`, `activeInput.resetTouches()`.
   - Re-initializes `activeBackground`, `activeEnemies` (with latest `configuredEnemyCount`), `activePlayer`, and `activeEndgame`.
   - Reuses `activeImages` (`0` GPU upload/release calls).
   - Resets `phase = "playing"`, `paused = false`, `pauseReason = null`, `showHitboxes = false`.
   - Calls `applySizeAndDraw(...)` with `state.physicalSize` to draw the fresh full-color frame and schedule the loop.
6. **Teardown (`dispose()`):**
   - Calls `view.setColliderOverlays2d(IDENTITY_TRANSFORM, [])` and `view.setSpriteGroups([])` before `releaseSpriteAtlas(view, images)` and `dispose()` on `input`, `timeStepper`, and `view`.

---

## 8. Implementation Order

1. **Endgame animations & sprite builders (`endgame.ts`):** Create `EndgameState`, constants, `updateGameOverAnimation`, `updateWinAnimation`, `buildGameOverSprites`, and `buildWinSprites`.
2. **Player death explosion, `DEV-3` lock, and Victory upward exit (`player.ts`):** Add `"explode"`, `isDead`, `PLAYER_LEAVE_SPEED`/`PLAYER_LEAVE_MAX_Y`, `enterPlayerVictoryState`, update `updatePlayer` and `buildPlayerSprites`.
3. **Enemy downward flee on player death (`enemies.ts`):** Add `ENEMY_LEAVE_SPEED`/`ENEMY_LEAVE_MIN_Y` and implement downward drift + finishing active enemy explosions when `player.isExploding || player.isDead`.
4. **Controller grouped sprites, `DEV-2`/`DEV-3` loop, and `restart()` (`view-controller.ts`):** Migrate `ManagedView` to `setSpriteGroups`, wire `EndgameState`, enable rAF & Pause across all mounted phases, enforce Defeat-over-Victory lock, and implement zero-reload `restart()`.
5. **Localized UI & Restart controls (`i18n.ts`, `main.ts`, `style.css`):** Add Restart button (standalone, embed toolbar, Pause overlay), enable Pause in endgames, remove blocking `.overlay--ended`, and update ES/EN strings.
6. **Existing test mock alignment & `I4` test suite (`integration.test.mjs`, `i1.test.mjs`, `i2.test.mjs`, `i3.test.mjs`, `i4.test.mjs`):** Add `setSpriteGroups` to existing fake views, write full headless deterministic tests for `SW-I4-01`..`SW-I4-04`, run `typecheck`/`build`/`test`/preview checks, and update `verification.md`.

---

## 9. Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| **`setSpriteGroups` `grayscale` float rounding out of `[0, 1]`** | DEGU throws `INVALID_SPRITE_GROUP` if `grayscale` is nonfinite, `< 0`, or `> 1`. | Clamp strictly with `Math.min(1, Math.max(0, ...))` inside `updateGameOverAnimation` and guard Group 1 to literal `0`; assert bounds `[0, 1]` on every tick in `SW-I4-01`. |
| **Simultaneous last-enemy kill + player 3rd hit (`DEV-3`)** | Shorter 9-frame enemy explosion (`45` ticks) finishes before 10-frame player explosion (`67` ticks), resurrecting a 0-heart player into Victory. | Check `player.isExploding \|\| player.isDead` **before** `enemiesAmount === 0` in both `updatePlayer` and `view-controller.ts`; test both same-tick and overlapping-explosion races explicitly in `SW-I4-03`. |
| **Pause fails to freeze endgames (`DEV-2`)** | Grayscale, `YOU DIED`, or `You Win!` keep advancing when paused. | Drive all endgame updates exclusively inside the `activeTimeStepper.advance()` fixed-step loop and allow `setPaused`/`KeyP`/blur/hidden across all mounted phases; test pausing mid-Defeat and mid-Victory in `SW-I4-03`. |
| **DOM overlay obscures WebGPU `YOU DIED` / `You Win!`** | Residual `I3` `.overlay--ended` covers the colored GPU banners. | Remove `renderEndedOverlay` and keep `overlay.hidden = true` whenever `status === "ready" && !paused`; place Restart in the standalone panel, embed toolbar, and Pause overlay. |
| **Clicking Restart blurs canvas and auto-pauses the new run** | `blur` fires on `mousedown` and pauses the freshly restarted match. | Call `event.preventDefault()` on Restart `mousedown` (matching Pause & Hitboxes) and call `inputHost.focusCanvas()` after `controller.restart()` when `ready`. |
| **Leaked state or GPU re-uploads on repeated Restart (`SW-I4-04`)** | Stale `enemy0SavedIndex`, `enemy2CanInteract`, `grayscale`, `lettersScaleOffset`, held keys, or duplicate `registerSpriteImage` calls break subsequent runs. | Recreate `BackgroundState`, `EnemySystemState`, `PlayerState`, and `EndgameState` cleanly, clear `TouchInput` (`cancel`, `resetPointer`, `resetTouches`) + `TimeStepper.reset()`, reuse `activeImages`, and assert exact invariants across 5 consecutive restarts (including changing `N`) in `SW-I4-04`. |
| **Existing `I1`–`I3` fake views lack `setSpriteGroups`** | Switching `view-controller.ts` to `setSpriteGroups` breaks existing unit tests. | Add `setSpriteGroups(groups)` (flattening `groups.flatMap((g) => g.draws)` into `spriteCalls`) to all 4 existing test files without weakening a single existing assertion. |

---

## 10. Test Cases by Verification ID

### New `I4` Tests (`apps/space-war/test/i4.test.mjs`)

- **`SW-I4-01` (Defeat sequence — player explosion, enemy downward exit, 1 s grayscale, colored `YOU DIED`):**
  - Drive a mounted controller with surviving enemies until the player takes their 3rd hit (`health === 0`).
  - Assert 3rd heart is removed (`hearts === 0`), `player.canCollide === false`, `player.isExploding === true`, `player.isDead === false`, `phase === "defeat"`, Group 0 `grayscale === 0`, and Group 1 banner is `[]` during the 10-frame player explosion (`9 fps`, ~`67` ticks).
  - Assert surviving enemies stop firing (`0` new enemy bullets), set `canCollide = false` (zero overlays when hitboxes enabled), and drift downward at exact `ENEMY_LEAVE_SPEED * ASPECT_SCALE_Y` (`45 px/s`) stopping at `y <= -1.5`.
  - Advance past 10-frame explosion completion (`>= 67` ticks): assert `player.isDead === true`, player sprite disappears from Group 0, and `updateGameOverAnimation` begins.
  - Advance `>= 4.5 s` (`>= 270` ticks) after `isDead`:
    - Assert Group 0 `grayscale` ramps monotonically from `0` to `1` over `1.0 s` (`60` ticks, within `±1` tick) and stays clamped at `1`.
    - Assert Group 1 ALWAYS has `grayscale === 0` and contains `[backdrop, letters]` with `images.gameover`, `filter: "nearest"`, `alpha: "blend"`.
    - Assert backdrop plays 10 frames (`9 fps`, holds frame 9) at `600×300` logical px (`[2, 2/3]` NDC).
    - Assert `YOU DIED` letters play 10 frames (`9 fps`, holds frame 9) while growing linearly from `0.4` (`240×120` px) to `0.7` (`420×210` px) over `3.0 s` (`180` ticks, within `±1` tick) and clamping at `0.7`.
    - Assert `0` shader/texture re-registrations occur (GPU image count stays `7`).
- **`SW-I4-02` (Victory sequence — explosion completion gate, `"fast"` upward exit, 22-frame `You Win!`):**
  - Launch with `N = 3`, hit all `3` enemies, and verify that while the final enemy is still playing its 9-frame explosion (`ticks 1..44`), `phase` stays `"playing"` and Group 1 banner stays `[]`.
  - Once the final enemy's 9-frame explosion completes (`remainingEnemies === 0`), assert `phase === "victory"`, `player.canCollide === false`, `player.animKey === "fast"`, Group 0 `grayscale === 0`, and Group 1 (`grayscale: 0`) renders `ATLAS_CLIPS.winAppear` (`images.win`) filling `600×900` logical px (`[2, 2]` NDC).
  - Advance `>= 3.0 s` (`180` ticks) and verify:
    - Player moves upward at exact `PLAYER_LEAVE_SPEED * ASPECT_SCALE_Y` (`30 px/s`) and stops once `y >= 1.5` (tested to completion).
    - `You Win!` advances through all `22` frames (`0..21`) at `12 fps` (`~110` ticks, within `±1` tick) and holds frame `21` thereafter.
- **`SW-I4-03` (`DEV-2` pause freezes endgames & `DEV-3` Defeat-over-Victory priority lock):**
  - **(a) `DEV-3` simultaneous explosion race:** Put the last enemy into its 9-frame explosion (`45` ticks) and deliver the player's 3rd fatal hit (`10`-frame explosion, `67` ticks) both on the exact same tick and `1` tick later. Advance past tick `45` (when `remainingEnemies` drops to `0`) through tick `140`: assert `phase` stays `"defeat"`, player never switches to `"fast"` or moves upward, `You Win!` never appears, and after tick `67` `player.isDead === true` transitions cleanly to grayscale + `YOU DIED`.
  - **(b) `DEV-2` pause mid-Defeat & mid-Victory:**
    - Mid-Defeat grayscale (`grayscale ≈ 0.5`, `lettersScaleOffset` mid-growth): press `P` (via `KeyP` input), advance `3.0 s` wall-clock -> assert `0` steps executed, `grayscale`, backdrop frame, letters frame, and `lettersScaleOffset` change by exactly `0`; press `P` again -> resumes cleanly to `grayscale === 1` and `scale === 0.7` with zero catch-up jump.
    - Mid-Victory (`You Win!` mid-playback, player mid-ascent): press `P` (and also test `blur` auto-pause), advance `3.0 s` -> assert `0` change in `winAppear` frame index or player `y`; resume -> finishes `You Win!` cleanly.
- **`SW-I4-04` (`ENH-01` zero-reload Restart across all states & 5× repeat with changing `N`):**
  - Trigger `controller.restart()` from all four states:
    1. Active mid-wave combat while hurt (`health = 2`, `isHurted = true`, active bullets, non-zero `enemy0SavedIndex` / `enemy2CanInteract`, hitboxes enabled),
    2. Paused state (`paused = true`, `pauseReason = "manual"`),
    3. Mid-Defeat grayscale & `YOU DIED` (`isDead = true`, `grayscale > 0`, `lettersScaleOffset > 0`),
    4. Post-Victory (`phase = "victory"`, `winAppear.isFinished = true`, player off-screen).
  - Repeat `5` consecutive restarts changing `N` (`15 -> 3 -> 6 -> 7 -> 5`), asserting after every restart:
    - `status === "ready"`, `phase === "playing"`, `paused === false`, `pauseReason === null`, `showHitboxes === false`.
    - `playerHealth === 3`, 3 hearts rendered, player at `(0, -0.5)` with `"slow"` animation, `0` bullets.
    - Group 0 `grayscale === 0`, Group 1 banner `[]`, collider overlays `[]`.
    - `remainingEnemies === N`, fresh waves respecting `COR-01`/`DEV-7`, `enemy0SavedIndex === 0`, `enemy2CanInteract === false`.
    - `TimeStepper` reset (zero catch-up ticks on first post-restart frame), held keys & touches cleared (`resetTouches` / `resetPointer` / `cancel` invoked).
    - Total `registerSpriteImage` calls remains strictly `7` and `releaseSpriteImage` remains `0` across all 5 restarts (zero GPU re-upload or leak).
  - Also verify `controller.restart()` returns `false` safely when `idle` or `disposed`, and verify ES/EN key parity for `restartButton` and updated `I4` strings (`integration.test.mjs`).

### Previous-Increment Regression Checks

Verify bootstrap, `I1`, `I2`, and `I3` guarantees remain unbroken:

1. **Package & boundary isolation (`tests/package.test.mjs`):** Exact `@degu-gfx/core@0.1.0-rc.1` pin and lockfile integrity; zero sibling repo / internal `dist/` / `file:` / raw Wasm imports across all `apps/space-war/src/*.ts` files (including new `endgame.ts`).
2. **Production bundle & subpath contract (`tests/dist.test.mjs`):** `dist/index.html` links `./space-war/` without game JS/Wasm; `dist/space-war/` has relative `./assets/...`, 1 `.wasm`, 0 `.tgz`, 0 private paths, all 7 untouched PNGs byte-identical; preview server enforces `/space-war` -> `301 /space-war/` preserving query params, serves `application/wasm` & `image/png`, and blocks traversal.
3. **Probe shell & `I1` contracts (`integration.test.mjs`, `i1.test.mjs`):** `parsePageOptions` / `buildModeSearch`, `resolveAssetUrl`, 100% ES/EN key parity, `computePhysicalSize`, explicit `init()`, error/retry recovery (`GPU_UNAVAILABLE`, `TEXTURE_LOAD_FAILED`, `INVALID_TEXTURE`), mid-fetch abort, idempotent `dispose()`, black clear `[0, 0, 0, 1]`, `Camera2d([600, 900])` + `setSceneClip` + 1:1 `frame.dispose()`, 7 single-upload sheets & 295 `PixelRect` bounds, and 3-layer `1 : 2 : 4` parallax recycling.
4. **`I2` contracts (`i2.test.mjs`):** Fixed 60 Hz equivalence across 60/120/144 Hz + `250 ms` -> `6`-step clamp (`SW-I2-01`), player physics/bounds/`DEV-4`/`DEV-8` (`SW-I2-02`), held-`Space` shooting (`SW-I2-03`), 3 blue hearts HUD (`SW-I2-04`), manual pause & `COR-02` `P`-release fix (`SW-I2-05`, `SW-I2-06`), visibility/blur/`pagehide`/zero-size auto-pause (`SW-I2-07`), and `Esc` keyboard exit (`SW-I2-08`).
5. **`I3` contracts (`i3.test.mjs`):** `N = 3, 5, 6, 7, 11, 12, 13` wave spawning & `COR-01`/`DEV-7` guard (`SW-I3-01`..`04`), Enemy 2 `DEV-1` zero-division guard (`SW-I3-05`), Enemy 0/1/2 patterns (`SW-I3-06`..`08`), aspect-corrected collisions/explosions/hurt i-frames/layer order (`SW-I3-09`), `Tab` + DOM `DEV-6` active-only hitboxes & `Esc` -> `Tab` freedom (`SW-I3-10`), and `N` validation (`SW-I3-11`).

---

## 11. Verification Commands

Run from the repository root (`degu-ports`) on Windows PowerShell:

```powershell
# 1. Static type check across workspaces
npm.cmd run typecheck

# 2. Production build (updates dist/index.html and dist/space-war/ only)
npm.cmd run build

# 3. Full automated test suite (package, dist, integration probe, I1, I2, I3, and new I4 tests)
npm.cmd test

# 4. Serve built dist/ locally for manual real-WebGPU verification under /space-war/
npm.cmd run preview
```

---

## 12. Real-WebGPU Manual Visual Checklist and Expected Results

Open `http://127.0.0.1:4173/space-war/` (and `?embed=1&lang=es`) in a WebGPU-enabled browser after running `npm.cmd run build` and `npm.cmd run preview`:

| # | Check | Action | Expected Result |
| --- | --- | --- | --- |
| 1 | **Previous-increment regression (`I1`–`I3`)** | Open `/` -> `./space-war/`; toggle `ES` / `EN`; initialize WebGPU; fly (`WASD`), shoot (`Space`), test `A` + `P` pause/resume, toggle `Tab` hitboxes, press `Esc` then `Tab`, verify `N` validation. | Black `600×900` frame, `1 : 2 : 4` parallax, 7 PNG fetches total in DevTools Network, smooth 60 Hz feel, `COR-02` intact, crisp green active-only hitboxes, `Esc` exits focus cleanly, and all ES/EN labels match (no "interim" text). |
| 2 | **Defeat sequence (`SW-I4-01`, `DEV-5`)** | Let enemy bullets hit the ship 3 times while enemies remain alive on screen. | 3rd heart disappears; ship plays 10-frame pixel explosion (`9 fps`) and vanishes; surviving enemies stop shooting and drift downward off the bottom edge; entire spacefield smoothly desaturates from color to grayscale over ~`1 s` with zero stutter; centered dark band fades in and red `YOU DIED` fades in and grows (`0.4 -> 0.7` over ~`3 s`) in **full vibrant color** unobstructed by any DOM modal. |
| 3 | **Victory sequence (`SW-I4-02`)** | Select `N = 3`, start/restart, destroy all 3 orange enemies, and wait `>= 3 s`. | Victory triggers only after the 3rd enemy's 9-frame explosion completes; player switches to `"fast"` thruster and drifts straight out the top edge; full-frame golden `You Win!` plays smoothly (`22` frames @ `12 fps`) and holds its final frame unobstructed over the full-color spacefield. |
| 4 | **Pause during endgames (`SW-I4-03`, `DEV-2`)** | Press `P` (or click Pause) midway through Defeat grayscale/`YOU DIED` growth and again midway through Victory `You Win!`; wait `2–3 s`; press `P` or Resume. | Background, fleeing/exiting ship, grayscale fade, `YOU DIED` growth, and `You Win!` playback all freeze completely while paused and continue seamlessly from the exact paused frame on resume. |
| 5 | **Zero-reload Restart (`SW-I4-04`, `ENH-01`)** | Click **Restart** (standalone panel, `?embed=1` toolbar, and Pause overlay) from active hurt combat, paused state, Defeat, and Victory, changing `N` (`3`, `6`, `7`, `15`) across 5 consecutive runs; watch DevTools Network tab. | Each restart immediately launches a fresh full-color run with 3 hearts, ship at `(0, -0.5)`, updated `N` waves, cleared hitboxes/grayscale/banners, zero page reload, and **zero** duplicate PNG fetches or console errors. |

---

## 13. Implementation Closure (Approved)

- **State:** `I4` completed and approved (implemented from `67d722330aeeaa2f669b454ec3b97ee98f4ea1b5` with `@degu-gfx/core@0.1.0-rc.1`). `I5` has not started.
- **Automated checks passed (simulated/headless Node — no real WebGPU):**
  - `npm.cmd run typecheck`: exit `0`.
  - `npm.cmd run build`: exit `0` (`dist/index.html` + `dist/space-war/`: `degu_web_bg-DWuOnQSd.wasm`, `index-EO2u0Us6.css`, `degu_web-DRYY5zvo.js`, `index-BSkXKHOZ.js`).
  - `npm.cmd test`: `43 / 43` passed (`0` fail, `0` skipped) covering `SW-I4-01`..`SW-I4-04` (`apps/space-war/test/i4.test.mjs`) and all bootstrap/`I1`/`I2`/`I3` regressions (`tests/package.test.mjs`, `tests/dist.test.mjs`, `integration.test.mjs`, `i1.test.mjs`, `i2.test.mjs`, `i3.test.mjs`).
  - Preview server route probe (`scripts/preview.mjs` against `dist/`): `/space-war` `301 /space-war/`, `/space-war?embed=1&lang=es` `301 /space-war/?embed=1&lang=es`, `/space-war/` `200 text/html; charset=utf-8` (relative `./assets/`), all 7 `/space-war/sprites/*.png` `200 image/png`.
- **Key implementation notes:**
  - `view-controller.ts` submits two sprite groups via `setSpriteGroups`: Group 0 (`worldAndHud`, `grayscale ∈ [0, 1]`) and Group 1 (`banner`, `grayscale: 0`), clearing with `setSpriteGroups([])` on `dispose()`.
  - `player.ts` replaces `resetAnimation` with clip-aware `AnimationState` creation in `setPlayerAnimation` so `"explode"` uses its exact `10` frames @ `9 fps` one-shot spec.
  - `enemies.ts` lets already-exploding enemies finish/prune while surviving enemies drop `canCollide = false` and drift downward at `ENEMY_LEAVE_SPEED = 0.15` (`45 px/s`) until `y <= -1.5`.
  - `main.ts` removes the `I3` blocking `.overlay--ended` so colored WebGPU `YOU DIED` / `You Win!` banners display unobstructed, enables Pause across all mounted phases (`DEV-2`), and adds localized **Restart / Reiniciar** to the standalone panel, `?embed=1` toolbar, and Pause overlay.
- **Manual real-WebGPU verification:** Approved by developer on 2026-12-28 (`SW-I4-01`..`SW-I4-04`, including `I1`–`I3` regression). Ready to plan `I5` when requested.

