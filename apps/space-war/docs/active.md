# Active Plan — Space War Increment `I3`

## 1. Metadata and Baseline

| Field | Value |
| --- | --- |
| **Increment ID** | `I3` — Waves, enemy projectiles, collisions, damage, and hitboxes |
| **Starting Commit SHA (`degu-ports`)** | `887039d035831834b676e725ebba131a772fd3b3` (`feat(space-war): implement I2 player, fixed 60 Hz clock, shooting, HUD, and pause`) |
| **Working Tree at Planning** | Clean on `feat/space-war-bootstrap` (`git status --short` empty). Prior `apps/space-war/docs/active.md` carried `## 13. Implementation Closure (Approved)` for `I2` ("Ready to plan `I3` when requested"), committed in `887039d0`, so there is no open active-plan conflict. |
| **Previous Increment** | `I2` — Player, keyboard, fixed 60 Hz timing, shooting, HUD, and pause (`887039d0`; automated `typecheck` + `26 / 26` tests passed and manual real-WebGPU check approved on 2026-12-28 for `SW-I2-01`..`SW-I2-08`, recorded in [roadmap.md](./roadmap.md) and [verification.md](./verification.md)). |
| **Exact Runtime Dependency** | `@degu-gfx/core@0.1.0-rc.1` (`apps/space-war/package.json` & root `package-lock.json`) |
| **Dependency Release URL** | `https://github.com/sebastianolmos/degu/releases/download/v0.1.0-rc.1/degu-gfx-core-0.1.0-rc.1.tgz` |
| **Dependency Integrity** | Tarball SHA-256 `5b4e7068fc461f18ab994572ca2040212897c2a787833b2a8bba117926f4eb75`; Lockfile SHA-512 `sha512-MwpUrgdRSYM+z65XRhz3kAySPsDvKtQx6SmDPh3X+N0PCR044akDooXdteGA8ESr4bVYcXgnE+CtQQYZMx1BTg==` |
| **Read-Only Reference SHAs** | `sebastianolmos/space_war`: `d33210c8d4358f22b9457c5f27e60221b65a9b8f`; `sebastianolmos/degu`: `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` |
| **Verification IDs** | `SW-I3-01` .. `SW-I3-11` (plus bootstrap, `I1`, and `I2` regression) |

---

## 2. Verified Evidence and Symbol Contrast

### 2.1 Repository, Previous Increment, and Installed SDK Checks

- `git rev-parse HEAD` in `degu-ports` is `887039d035831834b676e725ebba131a772fd3b3` with a clean working tree.
- Both read-only reference clones match the exact pinned SHAs: `d33210c8d4358f22b9457c5f27e60221b65a9b8f` (`space_war`) and `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` (`degu`).
- Installed `node_modules/@degu-gfx/core/package.json` reports `"version": "0.1.0-rc.1"` (`"license": "MIT"`), matching the root `package-lock.json` resolved release URL and SHA-512 integrity enforced by `tests/package.test.mjs`.
- Installed `node_modules/@degu-gfx/core/dist/index.d.ts` confirms `VirtualGamepadView` (returned by `createView`) extends `ColliderOverlayView` and exposes `setColliderOverlays2d(worldToClip: Transform2d, overlays: readonly ColliderOverlay2d[]): void` with `{ shape: "circle", center: readonly [number, number], radius: number, color: ColliderOverlayColor }`, matching `degu` commit `1d209970` (`docs/api/contract.md §11` and `demos/typescript/src/scenes/collision-circles.ts`).
- Visual inspection of `apps/space-war/public/sprites/enemies_sheet.png` and `playerSheet.png` confirms all three enemy archetypes (`0` red, `1` orange, `2` pink) face upward in the atlas (requiring `180°` / `π` rotation to face downward toward the player) and `ATLAS_CLIPS.playerHurt` (`(256, 256)` and `(384, 256)`, 128×128) holds the blue/red blink frames. All 12 enemy/bullet clips (`enemy0`/`enemy1`/`enemy2` × `flying`/`explode`/`bullet`/`bulletExplode`) and `playerHurt` are already encoded and bounds-tested in `apps/space-war/src/atlas.ts`.
- Read-only baseline verification on `887039d0`: `npm.cmd run typecheck` exited `0`, and `npm.cmd test` passed `26 / 26` tests (`tests/package.test.mjs`, `tests/dist.test.mjs`, `apps/space-war/test/integration.test.mjs`, `apps/space-war/test/i1.test.mjs`, `apps/space-war/test/i2.test.mjs`).

### 2.2 Original `space_war` Symbols vs. `@degu-gfx/core@0.1.0-rc.1` and DEGU Demos

| Original `space_war` Symbol (`d33210c8`) | Public `@degu-gfx/core@0.1.0-rc.1` API | Closest DEGU TS Demo (`1d209970`) | Port Alignment Notes |
| --- | --- | --- | --- |
| `setupEnemies`, `updateEnemies`, `ENEMIES_LEFT`, `CURRENT_ENEMY`, `ENEMY0/1/2_AMOUNT` (`5`/`6`/`7`) (`enemies.py:15-61, 180-203, 396-429`) | Ordered `Sprite2d[]` via `view.setSprites(draws)` (`image: images.enemies`, `filter: "nearest"`, `alpha: "blend"`) | `021` (`atlas-playback.ts`) | **`COR-01` / `DEV-7` (`SW-I3-01`..`04`):** When `remaining <= 5`, spawn `remaining` Enemy 1s (`remaining = 0`). When `remaining === 6`, filter eligible archetypes to `{Enemy 0 (5), Enemy 1 (6)}` so Enemy 2 (`7`) is never chosen and `remaining >= 0` holds universally. When `remaining >= 7`, choose from `{0, 1, 2}`. |
| `addEnemies0`, `updateEnemies0`, `BULLET0_SAVE_ZONE_TIME (2)`, `BULLET0_SAVED_INDEX`, `BULLET0_SAVED_INCREASE`, `BULLET0_GO_FORWARD` (`enemies.py:21-35, 245-288, 443-560`) | `Sprite2d` (`ATLAS_CLIPS.enemy0.flying` 4f @ 12 fps, `explode` 9f @ 12 fps, `180°` transform) | `021` (`atlas-playback.ts`) | `5` red ships at `x = -1 + 1/amount - 0.05 + i*(2/amount)`, descend `1.3 -> 0.8` at `0.2` (`60 px/s`), active below `y < 0.95` (descent shot `0.65 s`, prob `0.5`); active diagonal sway (`±0.06` X, `±0.04` Y NDC/s = `18 px/s`) reversing every `2 s`; active volley every `0.65 s` from all except `savedIndex` (`BULLET0_SPEED = 0.8`, `240 px/s`); lone last enemy alternates `0 ↔ 1` every `2 s`. |
| `addEnemies1`, `updateEnemies1`, `ENEMY1_POSY (0.7)`, `ENEMY1_RELOAD_TIME (1)`, `ENEMY1_SHOOT_PROBABILITY (0.5)` (`enemies.py:37-46, 291-335, 563-671`) | `Sprite2d` (`ATLAS_CLIPS.enemy1.flying` 4f @ 12 fps, `explode` 9f @ 12 fps, `180°` transform) | `021` (`atlas-playback.ts`) | `6` (or `N <= 5`) orange ships at `x = -1 + 0.07 + i*(2/amount)`, descend `1.3 -> 0.7` at `0.2` (`60 px/s`), patrol clockwise rectangle (`Right -> Down -> Left -> Up`) with fixed side lengths `2/6` X (`100 px`) × `0.6*(2/6)` Y (`90 px`) at `30 px/s` (waypoint check `distSq <= 0.001` in NDC), fire every `1.0 s` iff `rng.nextFloat() <= 0.5` (`BULLET1_SPEED = 0.9`, `270 px/s`). |
| `addEnemies2`, `updateEnemies2`, `enemy2_center`, `enemy2_radio (0.35)`, `enemy2_canInteract`, `ENEMY2_ANGULAR_SPEED (0.2)` (`enemies.py:48-61, 337-387, 674-736`) | `Sprite2d` (`ATLAS_CLIPS.enemy2.flying` 4f @ 12 fps, `explode` 9f @ 12 fps, `180°` transform) | `021` (`atlas-playback.ts`) | **`DEV-1` (`SW-I3-05`, `SW-I3-08`):** Guard `enemies.length === 0` before computing `angularSpeed = (0.2 * 7) / enemies.length` (`1.4 / k` rad/s). Center descends `(0, 1.5) -> (0, 0.7)` at `0.2` (`60 px/s`); ships orbit clockwise (`+0.875 cos(θ)`, `-0.2333 sin(θ)`); active once `enemy2CanInteract || y < 0.95`; fire every `0.7 s` iff `rng.nextFloat() <= 0.3` (`BULLET2_SPEED = 0.8`, `240 px/s`). |
| `enemyObject.shoot`, `setupEnemyBullets`, `updateEnemyBullets` (`enemies.py:94-126, 208-242, 739-765`) | `Sprite2d` (`ATLAS_CLIPS.enemy{0,1,2}.bullet` 1f & `bulletExplode` 6f @ 12 fps, `180°` transform) | `021` (`atlas-playback.ts`) | Spawn at `(enemy.x, enemy.y)`, travel downward at `-speed * ASPECT_SCALE_Y` NDC/s, despawn at `y < -1.1`, or stop and play 6-frame explosion (`12 fps`, one-shot) on player hit. |
| `CollisionShape.collidingWith` (`collisions.py:20-39`), `player_object.py:209-216, 280-305`, `enemies.py:499-507` | Pure TS circle-circle math + `ATLAS_CLIPS.playerHurt` (`12 fps`) + `buildHeartSprites` | `023` (`collision-circles.ts`), `021` | Aspect-corrected circle test `(dx_w)² + (dy_w)² <= (r1_w + r2_w)²` in logical `600×900` world units (`24` player, `9` player bullet, `24` enemy, `6` enemy bullet); zero ship-vs-ship damage; player hit explodes bullet, decrements `health`/`hearts` (removing rightmost heart), starts `1.5 s` `"hurt"` invulnerability blink when `health > 0`, and transitions to `health === 0` (`canCollide = false`) on 3rd hit. |
| `KEY_TAB`, `collisionShapeView`, `SimpleTransformShaderProgram`, `createCircleHitbox`, `drawCollisionShapes` (`space-war.py:73-75, 134-139`, `collisions.py:48-122`, `game_object.py:210-232`) | `view.setColliderOverlays2d(frame.worldToClip, overlays)` (`ColliderOverlay2d` `shape: "circle"`, linear RGBA `[0, 1, 0, 0.4]`, `<= 256` cap) + `TouchInput` (`code: "Tab"`) | `023` (`collision-circles.ts`) | **`DEV-6` (`SW-I3-10`):** Submit 64-sided translucent green `[0, 1, 0, 0.4]` circles in logical world coordinates strictly for active colliders (`canCollide === true`, omitting background, hearts, descending off-screen enemies, exploding actors/bullets, and dead/0-health player), capped at `256`. `Tab` prevents default and toggles hitboxes **only** during active focused gameplay (`status === "ready" && !paused && phase === "playing"`), paired with an equivalent localized DOM button and `Esc` exit so `Tab` never traps keyboard users. |
| `enemy_amount = int(sys.argv[1])` (`space-war.py:144`) | Localized HTML `<input type="number">` + quick `N = 3` button | N/A (web UI) | **`DEV-7` (`SW-I3-11`):** Validate integer `N ∈ [1, 99]`, default `15`, provide quick `N = 3` preset, reject invalid inputs (`0`, `-4`, `100`, `abc`, empty) with localized feedback without disrupting active gameplay. |
| `Universe.childs` & `update()` order (`space-war.py:102-109, 114-139`) | `view.setSprites(draws)` -> `view.setColliderOverlays2d(worldToClip, overlays)` -> `view.draw()` | `021`, `023` | Step order: `Background -> Enemies -> Enemy_Bullets -> Player_Bullets -> Player`. Render order: `Nebulae -> Stars -> Planets -> Enemy_Bullets -> Enemies -> Player -> Player_Bullets -> Hearts`, followed by collider overlays on top. |

---

## 3. Assumptions

1. **All required atlas frames are already uploaded in `I1`:** `ATLAS_CLIPS.enemy0`, `enemy1`, `enemy2`, and `playerHurt` are already defined and bounds-verified in `apps/space-war/src/atlas.ts`. `I3` performs zero additional `registerSpriteImage` calls (stays strictly at `7`).
2. **Interim `I3` end-state handling (no premature `I4` scope):** Per [roadmap.md](./roadmap.md), `I3` excludes the `I4` Defeat explosion/grayscale/`YOU DIED` sequence, Victory `You Win!` banner/ship exit, and zero-reload Restart. When `player.health === 0` or `getTotalRemainingEnemies(enemies) === 0` (after the final enemy's 9-frame explosion completes), `I3` transitions `phase` to `"defeat"` or `"victory"`, sets `player.canCollide = false` on defeat, stops the simulation loop cleanly (`0` further ticks), draws the final frame (showing 0 hearts / cleared playfield and accurate `DEV-6` hitboxes), and displays a localized interim status readout. Starting a fresh run with a new `N` in `I3` uses `Dispose view` -> `Initialize WebGPU` until `I4` adds zero-reload Restart.
3. **Activation threshold (`y < 0.95`) aligns collision and `DEV-6` hitboxes:** In `enemies.py`, descending enemies are neither shootable nor able to fire while `y >= 0.95`. Starting `enemy.canCollide = false` on spawn and setting `enemy.canCollide = true` as soon as `enemy.canInteract || (enemy.archetype === 2 && wave.enemy2CanInteract) || enemy.y < ENEMY_ENABLED_POSY` (and `false` again when exploding) ensures collision checks and `DEV-6` hitbox overlays agree identically.
4. **Enemy 2 spawn-frame vertical coordinate:** Using `-Math.sin(theta)` on both initial spawn (`y = 1.5`, off-screen) and `updateEnemies2` avoids the off-screen 1-frame sign flip in `enemies.py:351` vs `701` while reproducing exact orbit geometry and clockwise motion on every active tick.
5. **Single-hit player bullet consumption:** Marking a colliding player bullet `bullet.toDelete = true` and `bullet.canCollide = false` prevents one bullet from hitting two enemies on the same tick and keeps `DEV-6` overlays consistent before `updatePlayerBullets` removes it in the same step.
6. **`Tab` key capture without keyboard trap or `TouchInput` stuck state:** `bindCanvasInputHost` accepts an optional `shouldCaptureTab?: () => boolean` (default `() => false`, preserving `I2`'s test contract when omitted). When focused and `shouldCaptureTab()` returns `true` (active gameplay: `status === "ready" && !paused && phase === "playing"`), `Tab` `keydown` calls `event.preventDefault()` and forwards to `TouchInput`; `Tab` `keyup` while focused always forwards to `TouchInput` (without blocking focus changes when inactive) so DEGU `TouchInput` never leaves `"Tab"` stuck in `heldKeys`. When paused, ended, suspended, idle, or unfocused (including after `Esc`), `Tab` is not intercepted and navigates DOM normally.
7. **`N` configuration behavior before `I4` Restart:** Changing `N` (or clicking the quick `N = 3` preset) validates strictly via `parseEnemyCount` (`1..99`, default `15`). Valid edits update `configuredEnemyCount` for the next `init()` (immediately effective when `idle` or `disposed`, and safely queued for the next start when already mounted without interrupting active play). Invalid inputs show localized inline feedback and never mutate `configuredEnemyCount` or break current play.
8. **`SW-I2-01` compatibility under active combat:** `I2`'s `SW-I2-01` verifies 60/120/144 Hz equivalence over 300 ticks (`5.0 s`) holding `W` + `Space`. With enemies active in `I3`, `SW-I2-01` still executes identical 300 steps across all three rates; updating `i2.test.mjs`'s `createFakeView` to accept `setColliderOverlays2d` and matching `playerHurt` alongside `playerSlow`/`playerFast` (if the seeded run takes a hit) preserves full 60/120/144 Hz equivalence without weakening `SW-I2-01`.
9. **Strict TypeScript compliance:** All new and edited modules satisfy `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `allowImportingTsExtensions`).

---

## 4. Scope and Exclusions

### In Scope (`I3`)

- **All 3 enemy archetypes & projectiles (`SW-I3-01`, `SW-I3-04`, `SW-I3-06`..`08`):** Enemy 0 (red diagonal volley + shifting safe lane + lone-enemy 2 s alternation), Enemy 1 (orange clockwise rectangle patrol), Enemy 2 (pink accelerating elliptical orbit), `y < 0.95` entry activation, `180°`-rotated sprites and bullets (`despawn y < -1.1`), 9-frame enemy and 6-frame bullet explosions (`12 fps`, one-shot).
- **Wave count correction (`COR-01`, `DEV-7`, `SW-I3-02`, `SW-I3-03`) & zero-division guard (`DEV-1`, `SW-I3-05`):** Filter eligible wave archetypes to `{Enemy 0 (5), Enemy 1 (6)}` whenever `remaining === 6` (initial `N = 6` and mid-run `remaining === 6`), guaranteeing `remaining >= 0` and exact total `== N`; guard `enemies.length === 0` in Enemy 2 angular speed.
- **Aspect-corrected circle-circle collisions, damage, invulnerability, and draw order (`SW-I3-09`):** `Player_Bullets` vs `Enemies`, `Enemy_Bullets` vs `Player`, zero ship-vs-ship damage, rightmost heart removal, `1.5 s` `"hurt"` blink invulnerability, and exact layer order `Nebulae -> Stars -> Planets -> Enemy_Bullets -> Enemies -> Player -> Player_Bullets -> Hearts`.
- **`Tab` + DOM Hitboxes overlay (`DEV-6`, `SW-I3-10`):** Toggle translucent green (`[0, 1, 0, 0.4]`) circular hitboxes via `view.setColliderOverlays2d(frame.worldToClip, overlays)` strictly for active collidable entities (`canCollide === true`, capped at `256`), with `Tab` active-only capture (no keyboard trap thanks to `Esc`) and an equivalent localized Hitboxes DOM button.
- **Localized web enemy-count (`N`) selector (`DEV-7`, `SW-I3-11`):** Integer input validated in `1..99` (default `15`) with quick `N = 3` preset and localized ES/EN validation feedback.
- **Interim end-state stop:** Clean simulation freeze and localized status readout upon reaching `health === 0` or `enemiesAmount === 0`.

### Out of Scope (Excluded from `I3`)

- Player 10-frame death explosion completion -> `isDead`, enemy downward exit (`ENEMY_LEAVE_SPEED`), `setSpriteGroups` (`024`) 1 s grayscale + colored `YOU DIED` backdrop/growing letters -> `I4`.
- Victory `You Win!` 22-frame banner and player upward exit (`PLAYER_LEAVE_SPEED`), `DEV-2` (pause freezes endgames), `DEV-3` (Defeat-over-Victory lock), full zero-reload Restart (`ENH-01`) -> `I4`.
- `VirtualGamepad` (`025`), `TouchInput` touch routing (`pushTouch`/`readTouches`/`resetTouches`), phone portrait layout redesign -> `I5`.
- Any edits to `apps/space-war/public/sprites/*`, `roadmap.md`, `DEGU`, or `space_war`.

---

## 5. Files to Create or Modify

| File | Action | Purpose (Minimal Change) |
| --- | --- | --- |
| `apps/space-war/src/transform.ts` | Modify | Add `buildFlippedSquareNdcTransform(x, y, scale)` (exact 180° enemy/bullet quad transform), `ndcToWorldPoint(x, y)`, and `ndcRadiusToWorld(r)`. |
| `apps/space-war/src/collisions.ts` | Create | Circle-circle aspect-corrected collision helper (`circlesCollideNdc`), hitbox radius constants (`0.08`, `0.03`, `0.08`, `0.02`), `COLLIDER_OVERLAY_COLOR = [0, 1, 0, 0.4]`, `MAX_COLLIDER_OVERLAYS = 256`, and `buildColliderOverlays2d` strictly emitting active (`canCollide === true`) circles. |
| `apps/space-war/src/enemies.ts` | Create | Enemy count validation (`parseEnemyCount`, `1..99`, default `15`, quick `3`), wave spawner with `COR-01`/`DEV-7` filter at `remaining === 6`, Enemy 0/1/2 behaviors with `DEV-1` zero-division guard, enemy bullets, 9f/6f one-shot explosions, `getTotalRemainingEnemies`, and `buildEnemyBulletSprites` / `buildEnemySprites`. |
| `apps/space-war/src/player.ts` | Modify | Add combat fields (`health`, `isHurted`, `hurtTimer`, `isExploding`, `canCollide`, `animKey: "slow" \| "fast" \| "hurt"`, bullet `toDelete`/`canCollide`), `1.5 s` hurt invulnerability & blink, enemy-bullet hit handling & rightmost heart removal, `toDelete` pruning in `updatePlayerBullets`, and `"hurt"` rendering in `buildPlayerSprites` (keeping optional default `enemyBullets = []` on `updatePlayer` so `I2` unit tests stay intact). |
| `apps/space-war/src/input-host.ts` | Modify | Add optional `shouldCaptureTab?: () => boolean`; prevent default and route `Tab` `keydown` only when focused and active (`shouldCaptureTab?.()`), while forwarding `Tab` `keyup` when focused so `TouchInput` clears `"Tab"` from `heldKeys`. |
| `apps/space-war/src/view-controller.ts` | Modify | Add `setColliderOverlays2d` to `ManagedView`; wire `EnemySystemState`, `enemyCount` option, `MatchPhase` (`"playing" \| "defeat" \| "victory"`), `showHitboxes` toggle (`Tab` + API), `setEnemyCount`, exact `space-war.py` update & draw layer order, `setColliderOverlays2d` submission/clear, and interim defeat/victory stop. |
| `apps/space-war/src/i18n.ts` | Modify | Add ES/EN localized copy for Hitboxes toggle/metric, Enemy count `N` input/`N = 3` preset/validation/next-start note, Enemies remaining & Hearts metrics, interim Defeat/Victory status readouts, and updated `I3` subtitle & controls hint (`Tab: hitboxes`). |
| `apps/space-war/src/main.ts` | Modify | Add Hitboxes toggle button (standalone panel + embed toolbar, `mousedown` `preventDefault()`), `N` input + `N = 3` preset + validation feedback, `shouldCaptureTab` callback, live Enemies/Hearts/Hitboxes metrics, and interim Defeat/Victory overlay readout. |
| `apps/space-war/src/style.css` | Modify | Add minimal CSS for `.config-row`, `.config-feedback`, active toggle button (`button[aria-pressed="true"]`), and `.overlay--ended`. |
| `apps/space-war/test/integration.test.mjs` | Modify | Add `setColliderOverlays2d() {}` to `createMockView` so all existing probe tests pass untouched. |
| `apps/space-war/test/i1.test.mjs` | Modify | Add `setColliderOverlays2d() {}` to `createFakeView` so all `I1` tests pass untouched. |
| `apps/space-war/test/i2.test.mjs` | Modify | Add `setColliderOverlays2d() {}` to `createFakeView` and recognize `playerHurt` / verify 60/120/144 Hz `heartCount` parity in `SW-I2-01` under active combat; keep all `SW-I2-01`..`08` assertions intact. |
| `apps/space-war/test/i3.test.mjs` | Create | Headless deterministic unit and controller tests covering `SW-I3-01` .. `SW-I3-11`. |
| `apps/space-war/docs/verification.md` | Modify (at closure) | Record exact automated results and pending/completed manual real-WebGPU evidence for `SW-I3-01` .. `SW-I3-11`. |

---

## 6. Data Structures

### 6.1 `collisions.ts`

```ts
import type { ColliderOverlay2d, ColliderOverlayColor } from "@degu-gfx/core";

export const PLAYER_HITBOX_RADIUS = 0.08;        // 24 logical world units
export const PLAYER_BULLET_HITBOX_RADIUS = 0.03; // 9 logical world units
export const ENEMY_HITBOX_RADIUS = 0.08;         // 24 logical world units
export const ENEMY_BULLET_HITBOX_RADIUS = 0.02;  // 6 logical world units

export const COLLIDER_OVERLAY_COLOR: ColliderOverlayColor = [0, 1, 0, 0.4];
export const MAX_COLLIDER_OVERLAYS = 256;

export interface CircleColliderNdc {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}
```

Exact aspect-corrected test (equivalent to `(dx_w)^2 + (dy_w)^2 <= (r1_w + r2_w)^2` in `600×900` logical world units):
```ts
export function circlesCollideNdc(a: CircleColliderNdc, b: CircleColliderNdc): boolean;
```

### 6.2 `enemies.ts`

```ts
import type { AnimationState } from "./animation.ts";

export type EnemyArchetype = 0 | 1 | 2;
export type EnemyAnimKey = "flying" | "explode";
export type EnemyBulletAnimKey = "shooted" | "explode";

export interface EnemyEntity {
  readonly id: number;
  readonly archetype: EnemyArchetype;
  x: number;
  y: number;
  health: number;        // initial 1
  canInteract: boolean;  // Enemy 0/1 descent complete
  canCollide: boolean;   // false while y >= 0.95 or exploding (DEV-6)
  isExploding: boolean;
  reloadTimer: number;
  dirX: number;          // Enemy 1 rectangle direction (initial 1)
  dirY: number;          // Enemy 1 rectangle direction (initial 0)
  targetX: number;       // Enemy 1 next waypoint X
  targetY: number;       // Enemy 1 next waypoint Y
  theta: number;         // Enemy 2 orbital angle (radians)
  animKey: EnemyAnimKey;
  animation: AnimationState;
}

export interface EnemyBullet {
  readonly id: number;
  readonly archetype: EnemyArchetype;
  x: number;
  y: number;
  vy: number;            // negative NDC/s before ASPECT_SCALE_Y (-0.8, -0.9, -0.8)
  canCollide: boolean;
  isExploding: boolean;
  animKey: EnemyBulletAnimKey;
  animation: AnimationState;
}

export interface EnemySystemState {
  readonly initialCount: number;
  remainingToSpawn: number;    // ENEMIES_LEFT (invariant: >= 0)
  currentArchetype: EnemyArchetype;
  enemies: EnemyEntity[];
  bullets: EnemyBullet[];
  nextEnemyId: number;
  nextBulletId: number;
  enemy0Timer: number;         // 2.0 s safe-zone & sway reversal timer
  enemy0SavedIndex: number;    // BULLET0_SAVED_INDEX (initial 0)
  enemy0SavedIncrease: 1 | -1; // BULLET0_SAVED_INCREASE (initial 1)
  enemy0GoForward: boolean;    // BULLET0_GO_FORWARD (initial true)
  enemy2CenterX: number;
  enemy2CenterY: number;
  enemy2CanInteract: boolean;
}
```

Key exported constants (exact original parity + `DEV-7`):
- `DEFAULT_ENEMY_COUNT = 15`, `MIN_ENEMY_COUNT = 1`, `MAX_ENEMY_COUNT = 99`, `QUICK_ENEMY_COUNT = 3`
- `ENEMY_ENABLED_POSY = 0.95`, `ENEMY_SIZE = 0.5`, `ENEMY_BULLET_SIZE = 0.5`, `ENEMY_BULLET_DESPAWN_Y = -1.1`
- Enemy 0: `ENEMY0_AMOUNT = 5`, `ENEMY0_SPAWN_SPEED = 0.2`, `ENEMY0_SPAWN_POSY = 1.3`, `ENEMY0_POSY = 0.8`, `ENEMY0_RELOAD_TIME = 0.65`, `ENEMY0_DESCENT_SHOOT_PROBABILITY = 0.5`, `BULLET0_SPEED = 0.8`, `BULLET0_SAVE_ZONE_TIME = 2`
- Enemy 1: `ENEMY1_AMOUNT = 6`, `ENEMY1_SPAWN_SPEED = 0.2`, `ENEMY1_SPAWN_POSY = 1.3`, `ENEMY1_POSY = 0.7`, `ENEMY1_RELOAD_TIME = 1`, `ENEMY1_SHOOT_PROBABILITY = 0.5`, `BULLET1_SPEED = 0.9`, `ENEMY1_WAYPOINT_EPS_SQ = 0.001`
- Enemy 2: `ENEMY2_AMOUNT = 7`, `ENEMY2_SPAWN_POSY = 1.5`, `ENEMY2_POSY = 0.7`, `ENEMY2_CENTER_SPEED = 0.2`, `ENEMY2_ANGULAR_SPEED = 0.2`, `ENEMY2_RADIUS = 0.35`, `ENEMY2_ELLIPSE_SCALE_X = 2.5`, `ENEMY2_RELOAD_TIME = 0.7`, `ENEMY2_SHOOT_PROBABILITY = 0.3`, `BULLET2_SPEED = 0.8`

### 6.3 `player.ts` (Additive Fields for `I3`)

```ts
export type PlayerAnimKey = "slow" | "fast" | "hurt";
export const HURTED_TIME = 1.5;

export interface PlayerBullet {
  readonly id: number;
  x: number;
  y: number;
  vy: number;
  canCollide: boolean;
  toDelete: boolean;
}

export interface PlayerState {
  // Existing I2 fields preserved:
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
  // Added in I3:
  health: number;       // initial 3 (synced with hearts)
  isHurted: boolean;    // initial false
  hurtTimer: number;    // initial 0
  isExploding: boolean; // initial false (set when health reaches 0)
  canCollide: boolean;  // initial true (set false when health reaches 0)
}
```

### 6.4 `view-controller.ts` & `input-host.ts`

```ts
export type MatchPhase = "playing" | "defeat" | "victory";

export interface ControllerState {
  readonly status: ViewStatus;
  readonly phase: MatchPhase;
  readonly paused: boolean;
  readonly pauseReason: PauseReason | null;
  readonly showHitboxes: boolean;
  readonly configuredEnemyCount: number;
  readonly remainingEnemies: number;
  readonly playerHealth: number;
  readonly physicalSize: readonly [number, number];
  readonly drawableSize: readonly [number, number];
  readonly error: ViewErrorInfo | null;
}
```

`ManagedView` adds:
```ts
setColliderOverlays2d(worldToClip: Transform2d, overlays: readonly ColliderOverlay2d[]): void;
```

`SpaceWarControllerOptions` adds optional `readonly enemyCount?: number`.
`SpaceWarController` adds:
- `setShowHitboxes(visible: boolean): void`
- `toggleHitboxes(): void`
- `setEnemyCount(value: string | number): boolean`

`CanvasInputHostOptions` adds optional `readonly shouldCaptureTab?: () => boolean`.

---

## 7. Public `@degu-gfx/core` API Operations and Lifecycle Order

1. **Mount (`init()`):**
   - Same `I2` mount sequence (`createView`, parallel `createCamera2d([600, 900])` + `createTimeStepper()` + `createInput()` + `loadSpriteSheetBytes`, single-upload `registerSpriteAtlas` = 7 sheets).
   - Initialize `activeBackground = createBackgroundState(random)`, `activePlayer = createPlayerState()`, and `activeEnemies = createEnemySystemState(configuredEnemyCount, random)` (spawning Wave 1 with `COR-01`/`DEV-7`).
   - Initialize `phase = "playing"` and preserve/reset `showHitboxes` cleanly (starts `false` on fresh mount).
2. **Input Handling (`pushInput(event)`):**
   - Forward to `activeInput.push(event)` and drain `const frame = activeInput.read()`.
   - Update `currentInput = derivePlayerInput(frame.heldKeys)`.
   - Inspect `frame.changes`:
     - `KeyP` (`down && !repeat`) during `phase === "playing"` -> `togglePause()` (releasing `KeyP` never clears `KeyA`, `COR-02`).
     - `Tab` (`down && !repeat`) during `state.status === "ready" && !state.paused && state.phase === "playing"` -> `toggleHitboxes()` (`SW-I3-10`).
     - `focus` (`focused === false`) -> `setPaused(true, "blur")` when `phase === "playing"`.
3. **Fixed-Step Simulation Order (`onAnimationFrame`, `steps.count` iterations of `dt = 1/60`):**
   1. If `state.phase !== "playing"`, break out (interim `I3` stop).
   2. `updateBackground(activeBackground, dt, random)`
   3. `updateEnemies(activeEnemies, activePlayer, dt, random)` (spawns next wave when `enemies.length === 0 && remainingToSpawn > 0`, moves enemies, fires enemy bullets, checks `Enemies` vs `Player_Bullets` flagging `bullet.toDelete = true` & `bullet.canCollide = false`).
   4. `updateEnemyBullets(activeEnemies, dt)` (advances 6f explosions / moves bullets downward / despawns `y < -1.1`).
   5. `updatePlayerBullets(activePlayer, dt)` (removes `y > 1.2 || toDelete`, moves remaining upward).
   6. `updatePlayer(activePlayer, currentInput, dt, activeEnemies.bullets)` (updates hurt timer, movement/bounds/firing, checks `Player` vs `Enemy_Bullets` when `canCollide && !isHurted`).
   7. Check interim `I3` end conditions:
      - If `activePlayer.health === 0` (`activePlayer.isExploding`): mark `nextPhase = "defeat"`, set `activePlayer.canCollide = false`, break loop.
      - Else if `getTotalRemainingEnemies(activeEnemies) === 0`: mark `nextPhase = "victory"`, break loop.
4. **Render & Collider Overlay Order (`drawSceneWithCamera`):**
   Inside `try { ... } finally { frame.dispose(); }`:
   1. `view.setSceneClip(frame.clipRect)`
   2. Build ordered `Sprite2d[]`:
      `[...buildBackgroundSprites(...), ...buildEnemyBulletSprites(...), ...buildEnemySprites(...), ...buildPlayerSprites(...), ...buildPlayerBulletSprites(...), ...buildHeartSprites(...)]`
   3. `view.setSprites(draws)`
   4. Build overlays: `const overlays = showHitboxes ? buildColliderOverlays2d(activePlayer, activeEnemies) : []` (strictly `canCollide === true`, capped at `256`, linear RGBA `[0, 1, 0, 0.4]`).
   5. `view.setColliderOverlays2d(frame.worldToClip, overlays)`
   6. `view.draw()`
5. **Hitbox Toggle While Paused or Ended (`setShowHitboxes` / `toggleHitboxes`):**
   - Updates `showHitboxes`, immediately redraws the current frame (so toggling via DOM button updates collider overlays even while paused or in interim defeat/victory), and emits updated `ControllerState`.
6. **Interim End-State Stop & Teardown (`dispose()`):**
   - On transition to `"defeat"` or `"victory"`, draw the final frame once, stop rAF (`stopLoop()`), `activeTimeStepper.reset()`, clear held keys, and emit updated `ControllerState` (`phase`, `remainingEnemies`, `playerHealth`).
   - On `dispose()`, clear overlays (`view.setColliderOverlays2d(IDENTITY_TRANSFORM, [])`) and sprites (`view.setSprites([])`) before releasing the 7 atlas images and disposing `input`, `timeStepper`, and `view`.

---

## 8. Implementation Order

1. **Transform & collision primitives (`transform.ts`, `collisions.ts`):** Add `buildFlippedSquareNdcTransform`, `ndcToWorldPoint`, `ndcRadiusToWorld`, aspect-corrected `circlesCollideNdc`, hitbox radius constants, and `buildColliderOverlays2d` (with `DEV-6` active-only filter and `256` cap).
2. **Player combat & damage (`player.ts`):** Add `health`, `isHurted`, `hurtTimer`, `isExploding`, `canCollide`, `"hurt"` blink animation, `1.5 s` invulnerability timer, enemy-bullet hit handling (explodes bullet, removes rightmost heart), and `toDelete` pruning in `updatePlayerBullets`.
3. **Enemy archetypes, wave spawner, and enemy bullets (`enemies.ts`):** Implement `parseEnemyCount`, `selectWaveSpec` (`COR-01`/`DEV-7`), `createEnemySystemState`, Enemy 0/1/2 updates (`DEV-1` zero-division guard), enemy bullet spawning/updating/explosions, and rotated sprite builders.
4. **Input host `Tab` gating (`input-host.ts`):** Add optional `shouldCaptureTab` gating so `Tab` only prevents default during active focused gameplay while `Tab` `keyup` clears `TouchInput` state cleanly and unfocused/paused/ended states leave `Tab` free.
5. **Controller wiring (`view-controller.ts`):** Add `setColliderOverlays2d` to `ManagedView`, wire `EnemySystemState`, exact update/draw order, `Tab`/DOM hitbox toggle, `setEnemyCount`, live `remainingEnemies`/`playerHealth`/`phase` state emission, and interim defeat/victory stop.
6. **Localized UI & styling (`i18n.ts`, `main.ts`, `style.css`):** Add localized Hitboxes toggle (standalone + embed), `N` input + `N = 3` preset + validation feedback, live HUD/status metrics, interim defeat/victory readout, and `shouldCaptureTab`.
7. **Regression adaptation & `I3` test suite (`integration.test.mjs`, `i1.test.mjs`, `i2.test.mjs`, `i3.test.mjs`):** Add `setColliderOverlays2d` to existing view mocks, confirm `SW-I2-01` under combat, write full deterministic tests for `SW-I3-01`..`SW-I3-11`, run `typecheck`/`build`/`test`/preview check, and update `verification.md`.

---

## 9. Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| **`COR-01` wave underflow at `remaining === 6`** | Spawning 7 Enemy 2s sets `remainingToSpawn = -1`, triggering premature Victory with 1 enemy alive. | Centralize both initial and mid-run wave selection in `selectWaveSpec(remaining, rng)` filtering `WAVE_SPECS` by `spec.count <= remaining`; verify exhaustively for `N = 6` (`1,000` trials + forced rolls) and `N = 11, 12, 13` (`SW-I3-02`, `SW-I3-03`). |
| **`DEV-1` division by zero in Enemy 2** | `1.4 / enemies.length` produces `Infinity`/`NaN` when the last Enemy 2 finishes exploding. | Return immediately at the top of `updateEnemies2` (and `updateEnemies0`) when `enemies.length === 0`; test destroying all 7 Enemy 2s and advancing 10 extra ticks (`SW-I3-05`). |
| **`Tab` stuck in DEGU `TouchInput.heldKeys` or keyboard trap** | A second `Tab` press is ignored as duplicate down, or keyboard users cannot leave the canvas. | Forward `Tab` `keyup` whenever focused so `TouchInput` always clears `"Tab"`; call `preventDefault()` on `Tab` `keydown` **only** when `shouldCaptureTab()` is `true` (active focused gameplay); verify `Esc` -> `Tab` DOM navigation (`SW-I3-10`, `SW-I2-08`). |
| **Clicking Hitboxes DOM button blurs canvas** | `blur` auto-pauses the game right when the user clicks Hitboxes. | Call `event.preventDefault()` on `mousedown` of the Hitboxes button (same pattern as Pause button in `I2`) so canvas focus stays intact during click. |
| **Ghost hitboxes on exploding, descending, or dead entities (`DEV-6`)** | Visual hitboxes linger after enemy/bullet hit or player defeat, or appear off-screen above `y = 0.95`. | Build overlays strictly from `entity.canCollide === true` (`!isExploding && health > 0` for enemies activated below `0.95`, `!isExploding` for enemy bullets, `!isExploding` for player, `!toDelete` for player bullets) and cap list at `MAX_COLLIDER_OVERLAYS = 256` (`SW-I3-10`). |
| **Existing `I1`/`I2` fake views lack `setColliderOverlays2d` or `SW-I2-01` player takes a hit** | Adding `setColliderOverlays2d` throws `TypeError` in `integration.test.mjs`/`i1.test.mjs`/`i2.test.mjs`, or `SW-I2-01` fails if a seeded enemy hits the player during 5 s straight flight. | Add `setColliderOverlays2d() {}` to fake views in all 3 existing test files; in `SW-I2-01`, verify identical `steps`, `heartCount`, `playerRegion` (including `playerHurt`), `playerTransform`, and `bulletCount` across 60/120/144 Hz. |
| **Enemy 1 rectangle scale mistake on small waves (`N <= 5`)** | Using `2 / amount` instead of `2 / ENEMY1_AMOUNT (6)` breaks waypoint rectangle size for `N = 3`. | Keep exact original formula: spawn X uses `2 / amount`, while rectangle patrol offsets use `2 / ENEMY1_AMOUNT` (`2 / 6 = 0.3333`) and `0.6 * (2 / 6) = 0.2` with `distSq > 0.001` (`SW-I3-07`). |
| **Invalid `N` entry disrupts active combat** | Typing `"0"`, `"-4"`, `"100"`, `"abc"`, or clearing the field crashes or resets an active run. | Validate strictly with `parseEnemyCount` (`1..99` integer only); reject invalid values with inline localized feedback and zero state mutation (`SW-I3-11`). |

---

## 10. Test Cases by Verification ID

### New `I3` Tests (`apps/space-war/test/i3.test.mjs`)

- **`SW-I3-01` (`N = 3` and `N = 5` initial Enemy 1 waves):**
  - Initialize `createEnemySystemState(3, rng)` and `createEnemySystemState(5, rng)`.
  - Assert single initial wave of `3` (and `5`) Enemy 1 (`archetype === 1`) ships, `remainingToSpawn === 0`, and destroying all `N` ships + completing their 9-frame explosions leaves `getTotalRemainingEnemies === 0`.
- **`SW-I3-02` (`COR-01` / `DEV-7` — initial `N = 6` wave guard):**
  - Force every eligible RNG roll (`0`, `1`) plus `1,000` randomized trials at `N = 6`.
  - Assert Wave 1 only spawns Enemy 0 (`5`, leaving `1` -> Wave 2 spawns `1` Enemy 1) or Enemy 1 (`6`, leaving `0`), never Enemy 2 (`7`); assert `remainingToSpawn >= 0` at every step and exact total spawned `=== 6`.
- **`SW-I3-03` (`COR-01` / `DEV-7` — mid-run `remaining === 6` guard):**
  - Run `N = 11` forcing Wave 1 = Enemy 0 (`5`, leaving `6`), `N = 12` forcing Wave 1 = Enemy 1 (`6`, leaving `6`), and `N = 13` forcing Wave 1 = Enemy 2 (`7`, leaving `6`).
  - Destroy Wave 1 and assert Wave 2 only selects from `{Enemy 0 (5), Enemy 1 (6)}`, `remainingToSpawn >= 0` throughout, and clearing all waves spawns exact totals `11`, `12`, and `13`.
- **`SW-I3-04` (`N = 7` exhaustive RNG rolls `0`, `1`, `2`):**
  - Force rolls `0`, `1`, and `2` on `N = 7`:
    - Roll `0` -> Wave 1: `5` Enemy 0, Wave 2: `2` Enemy 1 (total `7`).
    - Roll `1` -> Wave 1: `6` Enemy 1, Wave 2: `1` Enemy 1 (total `7`).
    - Roll `2` -> Wave 1: `7` Enemy 2, `remainingToSpawn === 0` (total `7`).
- **`SW-I3-05` (`DEV-1` — Enemy 2 empty-wave zero-division guard):**
  - Start with `N = 7` forcing Wave 1 = Enemy 2 (`7`), destroy all `7` enemies, advance until the last 9-frame explosion completes (`enemies.length === 0`, `remainingToSpawn === 0`), then advance `10` more fixed ticks.
  - Assert zero thrown errors, zero `NaN`/`Infinity` values, and controller transitions cleanly to `phase === "victory"` with `remainingEnemies === 0`.
- **`SW-I3-06` (Enemy 0 descent, diagonal sway, shifting safe lane, lone-enemy alternation):**
  - Spawn Enemy 0 wave (`5` ships) with scripted RNG: verify initial X positions (`-0.85..+0.75`), descent `1.3 -> 0.8` at `60 px/s`, `y < 0.95` activation (not shootable above `0.95`, shoots on roll `<= 0.5` below `0.95`), diagonal sway (`18 px/s` X & Y) reversing every `2 s`, active volley every `0.65 s` from all except `enemy0SavedIndex` (`BULLET0_SPEED = 0.8`), sweep `0 -> 1 -> 2 -> 3 -> 4 -> 3 -> ...`, and lone remaining Enemy 0 alternating `0 ↔ 1` every `2 s`.
- **`SW-I3-07` (Enemy 1 descent, clockwise rectangle patrol, probabilistic firing):**
  - Spawn Enemy 1 waves (`6` ships and `3` ships) with scripted shoot rolls (`0.5` fires, `0.5001` holds): verify descent `1.3 -> 0.7`, clockwise `Right -> Down -> Left -> Up` rectangle with side lengths `2/6` X × `0.6*(2/6)` Y at `30 px/s`, and `1.0 s` firing cadence at `BULLET1_SPEED = 0.9`.
- **`SW-I3-08` (Enemy 2 center descent, accelerating elliptical orbit, probabilistic firing):**
  - Spawn Enemy 2 wave (`7` ships): verify center descends `(0, 1.5) -> (0, 0.7)`, semi-axes `0.875 × 0.2333`, clockwise motion, angular speed scaling `1.4 / k` rad/s as each enemy finishes exploding (`0.2 rad/s` at `7` -> `1.4 rad/s` at `1`), and `0.7 s` firing iff roll `<= 0.3` at `BULLET2_SPEED = 0.8`.
- **`SW-I3-09` (Aspect-corrected collisions, explosions, hurt invulnerability, heart loss, layer order):**
  - Test `circlesCollideNdc` along both X and Y axes at exact tangent (`d == r1+r2`), just outside (`d == r1+r2+1e-4`), and overlapping for both `(24+6 = 30 px)` and `(24+9 = 33 px)`.
  - Place player directly over an active enemy ship -> assert `0` damage to both (no ship-vs-ship collision).
  - Hit an enemy with a player bullet -> assert bullet marked `toDelete` and pruned on same step, enemy switches to 9-frame `"explode"` (`12 fps`, `canCollide = false`) and disappears after 45 ticks.
  - Hit player with enemy bullet -> assert bullet stops and plays 6-frame `"explode"` (`12 fps`, `canCollide = false`, disappears after 30 ticks), rightmost heart removed (`hearts: 3 -> 2`), `isHurted = true`, `"hurt"` animation active; second hit at `< 1.5 s` ignored; after `> 1.5 s` player returns to `"slow"` and next hit drops `hearts: 2 -> 1`; 3rd hit sets `health === 0`, `hearts === 0`, `canCollide = false`, `phase === "defeat"`.
  - Verify strict back-to-front draw order across a frame containing all entities: `Nebulae -> Stars -> Planets -> Enemy_Bullets -> Enemies -> Player -> Player_Bullets -> Hearts`.
- **`SW-I3-10` (`Tab` & DOM Hitboxes toggle, `DEV-6` active-only overlays, `Esc` -> `Tab` freedom):**
  - Through `createSpaceWarController` + `bindCanvasInputHost` with `shouldCaptureTab`:
    - During active focused gameplay, press `Tab` -> `preventDefault()` called, `showHitboxes === true`, `view.setColliderOverlays2d` receives translucent green `[0, 1, 0, 0.4]` circles with exact world radii (`24`, `9`, `24`, `6`) strictly for active `canCollide === true` entities (none for nebulae/stars/planets/hearts, descending enemies `y >= 0.95`, exploding enemies/bullets, or 0-health player), capped at `<= 256`.
    - Release `Tab` and press `Tab` again -> `showHitboxes === false`, `setColliderOverlays2d` receives `[]`.
    - Toggle via `controller.toggleHitboxes()` (DOM button path) both while playing and while paused -> redraws overlays immediately.
    - Pause or press `Esc` -> `Tab` `keydown` does **not** call `preventDefault()` and does not toggle hitboxes.
- **`SW-I3-11` (`DEV-7` — localized `N` validation, default `15`, quick `N = 3` preset):**
  - Assert `DEFAULT_ENEMY_COUNT === 15`, `controller.getState().configuredEnemyCount === 15`.
  - Test `parseEnemyCount` and `controller.setEnemyCount` with valid integers (`1`, `3`, `5`, `6`, `7`, `15`, `99`) and invalid values (`0`, `-4`, `100`, `1.5`, `"3px"`, `"abc"`, `""`, `NaN`).
  - Assert invalid values return `false` without mutating `configuredEnemyCount` or interrupting an active run; valid `3` sets `configuredEnemyCount === 3` and spawns exactly `3` Enemy 1s on `init()`.
  - Assert ES/EN catalog parity holds for all new `I3` keys (`integration.test.mjs`).

### Previous-Increment Regression Checks

Verify bootstrap, `I1`, and `I2` guarantees remain unbroken:

1. **Package & boundary isolation (`tests/package.test.mjs`):** Exact `@degu-gfx/core@0.1.0-rc.1` pin and lockfile integrity; zero sibling repo / internal `dist/` / `file:` / raw Wasm imports across all `apps/space-war/src/*.ts` files (including new `collisions.ts` and `enemies.ts`).
2. **Production bundle & subpath contract (`tests/dist.test.mjs`):** `dist/index.html` links `./space-war/` without game JS/Wasm; `dist/space-war/` has relative `./assets/...`, 1 `.wasm`, 0 `.tgz`, 0 private paths, all 7 untouched PNGs byte-identical; preview server enforces `/space-war` -> `301 /space-war/` preserving query params, serves `application/wasm` & `image/png`, and blocks traversal.
3. **Probe shell & `I1` visual contracts (`integration.test.mjs`, `i1.test.mjs`):** `parsePageOptions` / `buildModeSearch`, `resolveAssetUrl`, ES/EN key parity, `computePhysicalSize`, explicit `init()`, `GPU_UNAVAILABLE` / `TEXTURE_LOAD_FAILED` / `INVALID_TEXTURE` recovery, mid-fetch abort-on-dispose, idempotent `dispose()`, black clear `[0, 0, 0, 1]`, `Camera2d([600, 900])` + `setSceneClip` + 1:1 `frame.dispose()`, 7 single-upload atlases & 295 `PixelRect` bounds, and 3-layer `1 : 2 : 4` parallax recycling.
4. **`I2` gameplay & lifecycle contracts (`i2.test.mjs`):** Fixed 60 Hz equivalence across 60/120/144 Hz + `250 ms` -> `6`-step clamp (`SW-I2-01`), player physics/bounds/`DEV-4`/`DEV-8` (`SW-I2-02`), held-`Space` shooting (`SW-I2-03`), 3 blue hearts HUD (`SW-I2-04`), manual pause & `COR-02` `P`-release fix (`SW-I2-05`, `SW-I2-06`), visibility/blur/`pagehide`/zero-size auto-pause (`SW-I2-07`), and `Esc` keyboard focus exit (`SW-I2-08`).

---

## 11. Verification Commands

Run from the repository root (`degu-ports`) on Windows PowerShell:

```powershell
# 1. Static type check across workspaces
npm.cmd run typecheck

# 2. Production build (updates dist/index.html and dist/space-war/ only)
npm.cmd run build

# 3. Full automated test suite (package, dist, integration probe, I1, I2, and new I3 tests)
npm.cmd test

# 4. Serve built dist/ locally for manual real-WebGPU verification under /space-war/
npm.cmd run preview
```

---

## 12. Real-WebGPU Manual Visual Checklist and Expected Results

Open `http://127.0.0.1:4173/space-war/` (and `?embed=1&lang=es`) in a WebGPU-enabled browser after running `npm.cmd run build` and `npm.cmd run preview`:

| # | Check | Action | Expected Result |
| --- | --- | --- | --- |
| 1 | **Previous-increment regression (`I1` & `I2`)** | Open `/` -> `./space-war/`; switch `ES` / `EN`; initialize WebGPU; fly with `WASD`, fire with `Space`, hold `A` across `P` pause/resume, switch tabs and return. | Black `600×900` frame, `1 : 2 : 4` parallax, 7 single-upload PNGs in DevTools Network, fixed 60 Hz feel, `COR-02` preserved, blur/hidden auto-pause intact, and all new ES/EN controls localized. |
| 2 | **`N` configuration & `N = 3` preset (`SW-I3-01`, `SW-I3-11`)** | Confirm default `N = 15`; test invalid inputs (`0`, `-4`, `100`, `abc`, empty); click `N = 3` preset and click Initialize WebGPU. | Default reads `15`; invalid entries display localized validation feedback without breaking play; `N = 3` spawns exactly `3` orange Enemy 1 ships facing down. |
| 3 | **All 3 enemy archetypes & wave transitions (`SW-I3-02`..`08`)** | Run with `N = 6`, `N = 7`, and `N = 15` (via `Dispose view` -> update `N` -> `Initialize WebGPU`) and observe waves across all 3 archetypes. | Red Enemy 0s sway diagonally with a sweeping safe gap (lone last ship toggles firing every 2 s); orange Enemy 1s patrol clockwise rectangles; pink Enemy 2s orbit clockwise in a wide ellipse and visibly accelerate as ships explode; clearing a final Enemy 2 wave finishes cleanly without freeze/error; total enemies always equals `N`. |
| 4 | **Collisions, explosions, damage, hurt blink, and layer order (`SW-I3-09`)** | Shoot enemies below the top edge; fly directly across an enemy ship; take 1st, 2nd (within 1.5 s and after 1.5 s), and 3rd enemy bullet hits; fly over bottom-left hearts. | Hit enemies play crisp 9-frame pixel explosions; ship-over-enemy deals zero damage; enemy bullet hit plays 6-frame explosion, removes rightmost heart, triggers 1.5 s red/blue hurt blink ignoring hits during invulnerability, and returns to `"slow"`; draw order stays `Enemy_Bullets < Enemies < Player < Player_Bullets < Hearts`. |
| 5 | **`Tab` & DOM Hitboxes overlay (`SW-I3-10`, `DEV-6`)** | While focused and playing, press `Tab` twice; click the DOM Hitboxes button (standalone and `?embed=1`); observe during enemy/bullet explosions; press `Esc` then `Tab`. | Translucent green circular disks align cleanly with player, bullets, and active enemies (zero hitboxes on background, hearts, off-screen descending enemies, exploding actors/bullets, or 0-health player); clicking Hitboxes does not auto-pause; after `Esc`, `Tab` moves focus across page buttons with zero keyboard trap. |
| 6 | **Interim `I3` end-state stop** | Clear all `3` enemies (`N = 3`) in one run; take 3 hits in another run. | Simulation stops cleanly on reaching `0` enemies or `0` hearts with the localized interim status readout (no `I4` grayscale/`YOU DIED`/`You Win!` yet), and `Dispose view` -> `Initialize WebGPU` cleanly launches another run. |

---

## 13. Implementation Closure (Approved)

- **State:** `I3` completed and approved (implemented from `887039d035831834b676e725ebba131a772fd3b3` with `@degu-gfx/core@0.1.0-rc.1`). `I4` has not started.
- **Automated checks passed (simulated/headless Node — no real WebGPU):**
  - `npm.cmd run typecheck`: exit `0`.
  - `npm.cmd run build`: exit `0` (`dist/index.html` + `dist/space-war/`: `degu_web_bg-DWuOnQSd.wasm`, `index-C1nSfaZ0.css`, `degu_web-DRYY5zvo.js`, `index-lWXr2GmG.js`).
  - `npm.cmd test`: `37 / 37` passed (`0` fail, `0` skipped) covering `SW-I3-01`..`SW-I3-11` (`apps/space-war/test/i3.test.mjs`) and all bootstrap, `I1`, and `I2` regressions (`tests/package.test.mjs`, `tests/dist.test.mjs`, `apps/space-war/test/integration.test.mjs`, `apps/space-war/test/i1.test.mjs`, `apps/space-war/test/i2.test.mjs`).
  - Preview server route probe (`scripts/preview.mjs` against `dist/`): `/space-war` `301 /space-war/`, `/space-war?embed=1&lang=es` `301 /space-war/?embed=1&lang=es`, `/space-war/` `200 text/html; charset=utf-8`, all 7 `/space-war/sprites/*.png` `200 image/png`.
- **Minor implementation details vs. original:**
  - `buildFlippedSquareNdcTransform` uses `scaleTransform(-scale, -scale * ASPECT_SCALE_Y)` for an exact 180° rotation without `sin(π)` float epsilon shear.
  - Enemy 2 initial spawn uses `-Math.sin(theta)` matching `updateEnemies2` (removing the off-screen 1-frame sign flip in `enemies.py:351` vs `701`).
  - `input-host.ts` forwards `Tab` `keydown` only when focused and `shouldCaptureTab()` returns `true` (active gameplay), while forwarding `Tab` `keyup` when focused so DEGU `TouchInput` never keeps `"Tab"` stuck.
- **Manual real-WebGPU verification:** Approved by developer on 2026-12-28 (`SW-I3-01`..`SW-I3-11`). Ready to plan `I4` when requested.
