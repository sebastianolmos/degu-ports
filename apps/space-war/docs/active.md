# Active Plan — Space War Increment `I1`

## 1. Metadata and Baseline

| Field | Value |
| --- | --- |
| **Increment ID** | `I1` — Camera, atlases, layout, and animated background |
| **Starting Commit SHA (`degu-ports`)** | `75bedd4357ebe74b2e40aba27cc0f7b1a16b9864` (`docs(space-war): add audit reference, verification matrix, and roadmap`) |
| **Working Tree at Planning** | Clean (`git status --short` empty; no pre-existing `apps/space-war/docs/active.md`, no conflict) |
| **Previous Increment** | Bootstrap monorepo & WebGPU integration probe (`2ff3177` + audit/docs `75bedd4`) |
| **Exact Runtime Dependency** | `@degu-gfx/core@0.1.0-rc.1` (`apps/space-war/package.json` & root `package-lock.json`) |
| **Dependency Release URL** | `https://github.com/sebastianolmos/degu/releases/download/v0.1.0-rc.1/degu-gfx-core-0.1.0-rc.1.tgz` |
| **Dependency Integrity** | Tarball SHA-256 `5b4e7068fc461f18ab994572ca2040212897c2a787833b2a8bba117926f4eb75`; Lockfile SHA-512 `sha512-MwpUrgdRSYM+z65XRhz3kAySPsDvKtQx6SmDPh3X+N0PCR044akDooXdteGA8ESr4bVYcXgnE+CtQQYZMx1BTg==` |
| **Read-Only Reference SHAs** | `sebastianolmos/space_war`: `d33210c8d4358f22b9457c5f27e60221b65a9b8f`; `sebastianolmos/degu`: `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` |
| **Verification IDs** | `SW-I1-01`, `SW-I1-02`, `SW-I1-03`, `SW-I1-04` (plus previous-increment regression) |

---

## 2. Verified Evidence and Symbol Contrast

### 2.1 Repository, Previous Increment, and Installed SDK Checks

- `git status --short` is clean on `75bedd4357ebe74b2e40aba27cc0f7b1a16b9864`.
- Installed `node_modules/@degu-gfx/core/package.json` reports `"version": "0.1.0-rc.1"` and matches the root `package-lock.json` `resolved` URL and `integrity` hash.
- Both read-only reference clones match the exact pinned commits (`d33210c8d4358f22b9457c5f27e60221b65a9b8f` for `space_war`, `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` for `degu`).
- Previous increment baseline verified read-only: `dist/` exists, `npm.cmd run typecheck` passes, and `npm.cmd test` passes (`14 / 14` tests across `apps/space-war/test/integration.test.mjs`, `tests/dist.test.mjs`, and `tests/package.test.mjs`).
- Runtime check in Node 24 confirmed that `createCamera2d` invokes `wasm-bindgen`'s browser `fetch` on a `file://` URL, which Node's built-in `undici` rejects (`DeguError("GPU_UNAVAILABLE")` wrapping `fetch failed`). Therefore, headless Node unit tests must inject camera/view doubles (matching the existing `createView` injection pattern in `view-controller.ts`), while real browser WebGPU exercises the live Wasm `Camera2d` and `VirtualGamepadView`.

### 2.2 Original `space_war` Symbols vs. `@degu-gfx/core@0.1.0-rc.1` and DEGU Demos

| Original `space_war` Symbol (`d33210c8`) | Public `@degu-gfx/core@0.1.0-rc.1` API | Closest DEGU TS Demo (`1d209970`) | Port Alignment Notes |
| --- | --- | --- | --- |
| `WIDTH = 600`, `HEIGHT = 900`, `glClearColor(0, 0, 0, 1.0)`, `GL_BLEND` (`space-war.py:16-17, 172-176`) | `createView(canvas, [0, 0, 0, 1])`, `createCamera2d([600, 900])`, `camera.frame(drawable, { center: [0, 0], zoom: 1 })`, `view.setSceneClip(frame.clipRect)` | `011` (`orthographic-view.ts`), `022` (`scrolling-layers.ts`) | Restore pure black clear color `[0, 0, 0, 1]` in `config.ts`. Always call `frame.dispose()` in `finally`. If `drawableSize` has a zero axis or `camera.frame(...)` returns `undefined`, suspend drawing. |
| `ImageObject`, `createTextureQuad`, `createFrames` (`animation.py:16-31, 127-218`; 295 full-sheet uploads) | `view.registerSpriteImage(bytes)`, `view.releaseSpriteImage(id)`, `Sprite2d` (`region?: PixelRect`, `filter: "nearest"`, `alpha: "blend"`, `tint: [1, 1, 1]`, `flipX: false`), `view.setSprites(draws)` | `015` (`sprites-and-alpha.ts`), `021` (`atlas-playback.ts`) | Load all 7 untouched PNGs via `resolveAssetUrl("sprites/<file>")` using linked `AbortController` (`021`), register each **once** (`7` calls, `DEV-5`), and slice all 295 `PixelRect` frames from [reference.md §4.3](./reference.md#43-complete-atlas-slicing-table-createframes). |
| `Animation`, `Anim_Controller.Update` (`animation.py:33-124`) | App-owned frame-position accumulator selecting `PixelRect` per draw | `021` (`atlas-playback.ts` `advancePlayer`) | Use remainder-preserving (`>=`) float frame-position playback (`DEV-8`) for both `"loop"` and `"once"` clips; omit unused `canRewind` and `Anim_Controller.rotation`. |
| `tr.translate`, `tr.rotationZ`, `tr.scale`, `tr.uniformScale`, `tr.matmul` (`transformations.py`, `game_object.py:268-356`) | `Transform2d` column-major `[[a, b], [c, d], [tx, ty]]` composed before `frame.worldToClip` | `022` (`scrolling-layers.ts` `compose`, `translation`) | Compose local NDC transform first, then map NDC `[-1, 1]²` to logical world `[-300, 300] × [-450, 450]` via `Scale(300, 450)`, then compose with `frame.worldToClip`. This guarantees `uniformScale` nebulae keep `300s × 450s` extent across all 4 `k·π/2` rotations without vertical seams. |
| `setupNebulae`/`updateNebulae`/`AddNebulae`, `setupStars`/`updateStars`/`addStars`, `setupPlanets`/`updatePlanets`/`addPlanet` (`game_object.py:18-40, 76-182, 254-360`) | Ordered back-to-front `Sprite2d[]` passed to `view.setSprites(draws)` | `022` (`scrolling-layers.ts`) | Preserve exact pool sizes (`3`, `12` rows × `3..6` stars, `5`), speeds (`15 : 30 : 60 px/s` = `1 : 2 : 4`), spawn formulas, recycle thresholds (`-1 - size`, `-1.1`, `-1.2`), and layer order `Nebulae -> Stars -> Planets`. Replace global `random` calls with injectable `RandomSource`. |
| `DeguError` lifecycle & async fetch failures (web platform contract) | `DeguError` codes `GPU_UNAVAILABLE`, `DEVICE_LOST`, `SURFACE_ERROR`, `TEXTURE_LOAD_FAILED`, `INVALID_TEXTURE`, `INVALID_SPRITE_REGION`, `SPRITE_IMAGE_IN_USE`, `VIEW_DISPOSED` | `015`, `021`, `022` | Use `TEXTURE_LOAD_FAILED` for HTTP/network errors and preserve `INVALID_TEXTURE` from `registerSpriteImage` for corrupt PNG bytes; show localized ES/EN error + Retry. |

---

## 3. Assumptions

1. **No gameplay clock yet:** Per [roadmap.md](./roadmap.md), `I1` does not integrate `TimeStepper("fixed")` for gameplay normalization (`I2`). The `requestAnimationFrame` preview loop clamps each elapsed frame delta to `[0, 0.1]` seconds (mirroring DEGU's 100 ms interruption cap) and resets its previous timestamp on zero-size suspension or re-init so background tab switches never cause visual jumps.
2. **Untouched sprite sheets:** All 7 PNGs in `apps/space-war/public/sprites/` remain byte-identical to `space_war/code/Sprites/`.
3. **Complete atlas table encoded in `I1`:** All 7 sheets are fetched and registered once on `init()`, and all 295 `PixelRect` entries from [reference.md §4.3](./reference.md#43-complete-atlas-slicing-table-createframes) are encoded and bounds-tested in `I1`, even though only the 3 background sheets (`nebulae`, `stars`, `planets`) are drawn in the live loop during `I1`.
4. **Strict TypeScript settings:** All new modules comply with `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `allowImportingTsExtensions`).
5. **No style or shell regression:** `apps/space-war/src/style.css`, `apps/space-war/index.html`, `landing/index.html`, `scripts/`, and `vite.config.mjs` do not need changes for `I1`.

---

## 4. Scope and Exclusions

### In Scope (`I1`)

- Restore pure black playfield clear color `[0, 0, 0, 1]` and frame the `600×900` logical world uniformly with `createCamera2d([600, 900])` + `setSceneClip(frame.clipRect)`.
- Load all 7 PNG sprite sheets asynchronously via `resolveAssetUrl()` with linked `AbortController` abort-on-dispose, localized ES/EN failure feedback (`TEXTURE_LOAD_FAILED`, `INVALID_TEXTURE`), and retry recovery.
- Register each of the 7 sheets **once** (`7` `registerSpriteImage` calls) and cleanly release them (`setSprites([])` + `releaseSpriteImage`) on teardown or partial registration rollback.
- Encode and validate the complete 295-frame `PixelRect` atlas table from [reference.md §4.3](./reference.md#43-complete-atlas-slicing-table-createframes).
- Implement reusable `RandomSource`, `Transform2d` composition helpers, and remainder-preserving (`>=`, `DEV-8`) atlas animation playback (`nearest` filter, `blend` alpha).
- Implement and animate the 3 vertical parallax background layers (`Nebulae`, `Stars`, `Planets`) at exact `1 : 2 : 4` speed ratio (`15 : 30 : 60 px/s`) with gapless recycling and explicit `requestAnimationFrame` lifecycle management across resize, zero-size suspend/resume, and `dispose()`.

### Out of Scope (Excluded from `I1`)

- Player ship, keyboard input (`createInput`), `TimeStepper("fixed")` 60 Hz gameplay simulation (`COR-03`), shooting, HUD hearts, manual/auto pause (`COR-02`, `Esc` focus exit) -> `I2`.
- Enemies, waves (`COR-01`, `DEV-1`), enemy bullets, collisions, `N` selector, `Tab` hitboxes (`setColliderOverlays2d`) -> `I3`.
- Defeat/Victory sequences, `setSpriteGroups` grayscale (`024`), `DEV-2`/`DEV-3`, Restart -> `I4`.
- `VirtualGamepad` (`025`), touch input, mobile layout redesign, full cross-increment regression -> `I5`.
- Any edits to `apps/space-war/public/sprites/*`, `roadmap.md`, `DEGU`, or `space_war`.

---

## 5. Files to Create or Modify

| File | Action | Purpose (Minimal Change) |
| --- | --- | --- |
| `apps/space-war/src/config.ts` | Modify | Change `CLEAR_COLOR` to `[0, 0, 0, 1]`. |
| `apps/space-war/src/random.ts` | Create | `RandomSource` interface, `createDefaultRandomSource()`, and `randomRange()`. |
| `apps/space-war/src/transform.ts` | Create | `Transform2d` composition/translation/scale/rotation helpers and NDC-to-world `Scale(300, 450)` mapping. |
| `apps/space-war/src/animation.ts` | Create | Remainder-preserving (`DEV-8`) frame-position animation playback for `"loop"` and `"once"` clips. |
| `apps/space-war/src/atlas.ts` | Create | 7-sheet metadata, complete 295-frame `PixelRect` atlas table, abortable `fetch` loader (`resolveAssetUrl`), and single-upload `SpriteAtlasRegistry` (`registerAll` / `releaseAll`). |
| `apps/space-war/src/background.ts` | Create | Procedural 3-layer parallax state (`Nebulae`, `Stars`, `Planets`), gapless recycle/update, and `Sprite2d[]` draw-list builder. |
| `apps/space-war/src/view-controller.ts` | Modify | Extend `ManagedView` with camera/sprite methods, wire abortable 7-sheet load, `Camera2d([600, 900])` framing + `setSceneClip`, rAF loop, suspension, safe error handling, and idempotent disposal. |
| `apps/space-war/src/i18n.ts` | Modify | Add ES/EN localized error messages for `TEXTURE_LOAD_FAILED` and `INVALID_TEXTURE`; update `subtitle` copy to reflect the animated spacefield stage while retaining all existing keys. |
| `apps/space-war/src/main.ts` | Modify | Pass `createCamera2d` to controller and render localized error overlays for `TEXTURE_LOAD_FAILED` and `INVALID_TEXTURE`. |
| `apps/space-war/test/integration.test.mjs` | Modify | Update controller test doubles to the extended `ManagedView` + camera/loader options while preserving every existing probe assertion; add `SW-I1-04` error/abort/retry integration tests. |
| `apps/space-war/test/i1.test.mjs` | Create | Headless unit tests covering `SW-I1-01`, `SW-I1-02`, `SW-I1-03`, and `SW-I1-04`. |
| `apps/space-war/docs/verification.md` | Modify (at closure) | Record exact automated results and pending manual WebGPU status for `SW-I1-01`..`SW-I1-04`. |

---

## 6. Data Structures

### 6.1 `random.ts`

```ts
export interface RandomSource {
  /** Uniform float in [0, 1). */
  nextFloat(): number;
  /** Uniform integer in [min, max] inclusive. */
  nextInt(min: number, max: number): number;
}
```

### 6.2 `transform.ts`

```ts
import type { Transform2d } from "@degu-gfx/core";

export const IDENTITY_TRANSFORM: Transform2d = [[1, 0], [0, 1], [0, 0]];
// Maps original OpenGL NDC [-1, 1] x [-1, 1] to logical world [-300, 300] x [-450, 450].
export const NDC_TO_WORLD_TRANSFORM: Transform2d = [[300, 0], [0, 450], [0, 0]];
```

Helpers: `composeTransform(first, second)`, `translationTransform(x, y)`, `scaleTransform(sx, sy)`, `rotationTransform(radians)`, `ndcTransformToClip(ndcLocal, worldToClip)` (`composeTransform(composeTransform(ndcLocal, NDC_TO_WORLD_TRANSFORM), worldToClip)`).

### 6.3 `animation.ts`

```ts
export interface AnimationSpec {
  readonly frameCount: number;
  readonly fps: number;
  readonly loop: boolean;
}

export interface AnimationState {
  readonly frameCount: number;
  readonly fps: number;
  readonly loop: boolean;
  position: number;
  isFinished: boolean;
}
```

### 6.4 `atlas.ts`

```ts
import type { PixelRect, SpriteImageId } from "@degu-gfx/core";

export type SheetKey =
  | "nebulae"
  | "stars"
  | "planets"
  | "player"
  | "enemies"
  | "gameover"
  | "win";

export interface SheetSpec {
  readonly key: SheetKey;
  readonly filename: string;
  readonly width: number;
  readonly height: number;
}

export interface AtlasClip {
  readonly sheet: SheetKey;
  readonly frames: readonly PixelRect[];
  readonly fps: number;
  readonly loop: boolean;
}

export type SheetBytesMap = Readonly<Record<SheetKey, Uint8Array>>;
export type SpriteImageMap = Readonly<Record<SheetKey, SpriteImageId>>;
```

`ATLAS_CLIPS` holds every entry from [reference.md §4.3](./reference.md#43-complete-atlas-slicing-table-createframes):
- `nebulae` (3 static `460×460`)
- `starStyles` (16 clips × 10 `11×11`, loop)
- `planets` (12 static `64×64`)
- `playerFast` (2), `playerSlow` (2), `playerHurt` (2), `playerExplode` (10 @ 9 fps once), `playerBullet` (1), `heart` (1) (all `128×128`)
- `enemy0`..`enemy2`: `{ flying (4 @ 12 fps loop), explode (9 @ 12 fps once), bullet (1 @ 1 fps loop), bulletExplode (6 @ 12 fps once) }` (all `64×64`)
- `gameOverBackdrop` (10 @ 9 fps once, `256×76`), `gameOverLetters` (10 @ 9 fps once, `256×76`)
- `winAppear` (22 @ 12 fps once, `128×192`)

### 6.5 `background.ts`

```ts
import type { AnimationState } from "./animation.ts";

export interface NebulaItem {
  x: number;           // NDC
  y: number;           // NDC
  scale: number;       // [1, 3], non-aspect-corrected uniformScale
  quarterTurns: 0 | 1 | 2 | 3;
  variantIndex: number; // 0..2
}

export interface StarItem {
  offsetX: number;     // NDC [-1, 1]
  offsetY: number;     // NDC [-0.03, 0.03]
  scale: number;       // [0.03, 0.12], aspect-corrected
  styleIndex: number;  // 0..15
  animation: AnimationState; // 10 frames, 2..8 fps, loop
}

export interface StarRow {
  y: number;           // NDC
  stars: StarItem[];   // 3..6 stars
}

export interface PlanetItem {
  x: number;           // NDC [-1, 1]
  y: number;           // NDC
  scale: number;       // [0.3, 0.8], aspect-corrected
  variantIndex: number; // 0..11
}

export interface BackgroundState {
  nebulae: NebulaItem[]; // length 3
  starRows: StarRow[];   // length 12
  planets: PlanetItem[]; // length 5
}
```

### 6.6 `view-controller.ts`

```ts
export interface ManagedView {
  resize(width: number, height: number): void;
  draw(): void;
  drawableSize(): readonly [number, number];
  setSceneClip(rect: PixelRect | null): void;
  registerSpriteImage(bytes: Uint8Array): SpriteImageId;
  releaseSpriteImage(image: SpriteImageId): void;
  setSprites(draws: readonly Sprite2d[]): void;
  dispose(): void;
}
```

`SpaceWarControllerOptions` keeps `{ canvas, createView, onStateChange? }` and adds optional injectable dependencies for testability (`createCamera?`, `loadSheetBytes?`, `random?`, `scheduleFrame?`, `cancelFrame?`, `now?`).

---

## 7. Public `@degu-gfx/core` API Operations and Lifecycle Order

1. **Mount (`init()`):**
   1. `createView(canvas, [0, 0, 0, 1])` — fails fast with `GPU_UNAVAILABLE` if adapter unavailable.
   2. In parallel (guarded by per-generation `AbortController`):
      - `createCamera2d([600, 900])`
      - Fetch all 7 PNGs via `resolveAssetUrl("sprites/<filename>")` (throws `DeguError("TEXTURE_LOAD_FAILED", ...)` on HTTP/network error; aborts cleanly on `dispose()`).
   3. Re-check `generation` and `signal.aborted`. If disposed while awaiting, dispose `view` and perform **zero** `registerSpriteImage` / `setSprites` / `draw` calls.
   4. Register each of the 7 PNGs once: `view.registerSpriteImage(bytes)` (7 calls). On any throw (e.g., `INVALID_TEXTURE`), release already-registered IDs via `view.releaseSpriteImage(id)`, dispose `view`, and emit `status: "error"`.
2. **Resize and Frame Render (`applySizeAndRender` / rAF tick):**
   1. `view.resize(width, height)` on size change.
   2. Read `const drawable = view.drawableSize()`. If `drawable[0] === 0 || drawable[1] === 0`, cancel rAF, reset previous frame timestamp, emit `status: "suspended"`, return.
   3. Call `const frame = camera.frame(drawable, { center: [0, 0], zoom: 1 })`. If `!frame`, cancel rAF, reset previous frame timestamp, emit `status: "suspended"`, return.
   4. Inside `try { ... } finally { frame.dispose(); }`:
      - `view.setSceneClip(frame.clipRect)`
      - Build ordered `Sprite2d[]` (`Nebulae -> Stars -> Planets`) with `filter: "nearest"`, `alpha: "blend"`, `tint: [1, 1, 1]`, `flipX: false`, `region: PixelRect`, and clip-space `Transform2d`.
      - `view.setSprites(draws)`
      - `view.draw()`
   5. Schedule next animation frame while `status === "ready"`.
3. **Teardown (`dispose()`):**
   1. Increment `generation`, abort any in-flight `AbortController`, cancel any queued `requestAnimationFrame`.
   2. If view is active: `view.setSprites([])` -> `view.releaseSpriteImage(id)` for each registered ID (7 calls) -> `view.dispose()` (all guarded so `dispose()` stays idempotent).
   3. Emit `status: "disposed"`.

---

## 8. Implementation Order

1. **Core math, RNG, and animation primitives:** Create `random.ts`, `transform.ts`, and `animation.ts`; update `CLEAR_COLOR` in `config.ts`.
2. **Atlas table and abortable loader:** Create `atlas.ts` with all 7 sheet specs, all 295 `PixelRect` regions, `loadSpriteSheetBytes`, and `SpriteAtlasRegistry` (`registerAll` / `releaseAll`).
3. **Procedural parallax background:** Create `background.ts` implementing `createBackgroundState`, `updateBackground`, and `buildBackgroundSprites` (`Nebulae -> Stars -> Planets`).
4. **Controller & UI wiring:** Update `view-controller.ts` (camera framing, `setSceneClip`, 7-sheet loading/registration, rAF loop, zero-size suspension, abort-on-dispose, error recovery), `i18n.ts` (ES/EN asset error copy), and `main.ts` (`createCamera2d` + localized error overlays).
5. **Automated tests & verification:** Update `apps/space-war/test/integration.test.mjs`, add `apps/space-war/test/i1.test.mjs`, run `typecheck`, `build`, and `test`, verify `dist/space-war/` via preview server, and update `apps/space-war/docs/verification.md` with exact recorded results.

---

## 9. Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| **Nebula rotation after anisotropic world scaling** | Rotating a `300s × 450s` quad by `90°`/`270°` swaps width/height to `450s × 300s`, causing vertical gaps between stacked nebulae. | Apply `Scale(s, s)` -> `RotateZ(k·π/2)` -> `Translate(x, y)` in NDC **before** `NDC_TO_WORLD_TRANSFORM = Scale(300, 450)`, matching OpenGL's viewport mapping. Verify in `SW-I1-03` unit test across all 4 rotations. |
| **`CameraFrame2d` Wasm leak** | Forgetting `frame.dispose()` leaks Wasm handles every animation frame. | Always wrap `camera.frame(...)` usage in `try { ... } finally { frame.dispose(); }` and assert `frame.dispose()` call count equals `camera.frame()` call count in `SW-I1-01` tests. |
| **Late async settle after `dispose()`** | Disposing mid-fetch or mid-`createView` could register textures or draw on a closed view (`VIEW_DISPOSED`) or leave an unhandled rejection. | Tie each `init()` to a monotonic `generation` and an `AbortController`; check both after every `await`, catch `AbortError` silently when superseded, and verify zero post-dispose GPU calls in `SW-I1-04`. |
| **Partial registration failure (`INVALID_TEXTURE`)** | If sheet #4 is corrupt, sheets #0–#3 stay registered before disposal. | Track registered IDs in `registerAll` and release prior IDs (then dispose view) on any failure; assert in `SW-I1-04`. |
| **rAF delta spike after tab switch or suspend** | Unclamped `dt` jumps layers far off-screen or triggers multi-item gaps. | Clamp frame `dt` to `[0, 0.1]` s, reset `previousTimestamp = null` on suspend/resume, and use `while` recycle loops in `updateBackground`. |
| **Node `file://` Wasm fetch limitation in `node --test`** | Calling real `createCamera2d` directly in Node fails with `fetch failed`. | Inject `createCamera` into `createSpaceWarController` (defaulting to `@degu-gfx/core` `createCamera2d` in browser) and test real `@degu-gfx/core` exports + browser WebGPU separately. |
| **`exactOptionalPropertyTypes` / `erasableSyntaxOnly`** | Typecheck failures on `region: undefined` or TS enums. | Omit `region` when absent, use string union types and `as const` objects, and run `npm.cmd run typecheck` continuously. |

---

## 10. Test Cases by Verification ID

### New `I1` Tests (`apps/space-war/test/i1.test.mjs` & `integration.test.mjs`)

- **`SW-I1-01` (Camera, framing, black clear, clip, resize):**
  - Assert `CLEAR_COLOR` equals `[0, 0, 0, 1]`.
  - Exercise `createSpaceWarController` across wide (`1280×720`), canonical (`600×900`), narrow (`360×640`), odd (`413×619`), DPR `1` / `2`, and zero-size (`0×600`, `600×0`) viewports using a deterministic `Camera2d` double modeling uniform `2:3` fit.
  - Assert `createCamera2d([600, 900])` is called once, `setSceneClip(frame.clipRect)` matches the fitted `2:3` clip rectangle within `<= 1` physical pixel, `frame.dispose()` is called once per rendered frame, zero-size or `undefined` frame suspends the rAF loop without calling `view.draw()`, and resizing back resumes cleanly.
- **`SW-I1-02` (7 single-upload atlases & 295 `PixelRect` regions):**
  - Assert all 7 sheet specs match `SPRITE_SHEETS` and verified PNG pixel dimensions (`1840×460`, `110×176`, `256×192`, `896×384`, `576×768`, `512×760`, `1408×384`).
  - Assert `ATLAS_CLIPS` encodes exactly `295` frames (`3 + 160 + 12 + 18 + 60 + 20 + 22`), every `PixelRect` has integer coordinates, positive width/height, `origin[0] + size[0] <= sheet.width`, `origin[1] + size[1] <= sheet.height`, and spot-check exact coordinates from [reference.md §4.3](./reference.md#43-complete-atlas-slicing-table-createframes) (e.g., nebula col 2 `(920, 0, 460, 460)`, star style 15 frame 9 `(99, 165, 11, 11)`, planet 11 `(192, 128, 64, 64)`, player explode frame 9 `(768, 128, 128, 128)`, enemy 2 bullet explode frame 5 `(320, 704, 64, 64)`, gameover letters frame 9 `(256, 684, 256, 76)`, win frame 21 `(1280, 192, 128, 192)`).
  - Assert `init()` calls `registerSpriteImage` **exactly 7 times** (once per PNG) and `dispose()` clears sprites (`setSprites([])`) before calling `releaseSpriteImage` **7 times**.
  - Assert every emitted background `Sprite2d` uses `filter: "nearest"`, `alpha: "blend"`, `tint: [1, 1, 1]`, `flipX: false`, and a valid `region`.
- **`SW-I1-03` (3-layer procedural parallax, 1:2:4 ratio, `DEV-8` animation, draw order):**
  - Run `updateBackground` for `>= 30 s` (`1800` fixed `1/60 s` steps) with a deterministic scripted/seeded `RandomSource`.
  - Assert invariant pool counts (`nebulae.length === 3`, `starRows.length === 12`, each row `3..6` stars, `planets.length === 5`).
  - Assert exact per-second displacement in `600×900` logical world units: Nebulae `15 px/s`, Stars `30 px/s`, Planets `60 px/s` (`1 : 2 : 4` ratio, `<= 1e-5` tolerance).
  - Assert nebula vertical adjacency `next.y - prev.y === (prev.scale + next.scale) / 2` and world bounding size `300 * scale` wide × `450 * scale` tall for all `quarterTurns ∈ {0, 1, 2, 3}` (confirming `uniformScale` before rotation).
  - Assert star and planet quads are square in logical world space (`300 * scale × 300 * scale`), star animations advance at exact `2..8 fps` with remainder preservation (`DEV-8`), one-shot clips (`loop: false`) clamp on final frame and set `isFinished = true` at exact frame count, recycle thresholds (`-1 - size`, `-1.1`, `-1.2`) recycle without gaps, and emitted `Sprite2d[]` order is strictly `Nebulae -> Stars -> Planets`.
- **`SW-I1-04` (Async asset load failure, corrupt PNG, abort-on-dispose, retry):**
  - Simulate HTTP `404` / network rejection during `loadSheetBytes`: controller transitions to `status: "error"` with `code: "TEXTURE_LOAD_FAILED"`, disposes the view, produces 0 uncaught rejections, and recovers cleanly on subsequent `init()` retry.
  - Simulate corrupt PNG bytes causing `registerSpriteImage` to throw `DeguError("INVALID_TEXTURE", ...)`: already-registered sprite IDs are released, view is disposed, controller reports `code: "INVALID_TEXTURE"`, and retry succeeds once valid bytes are supplied.
  - Trigger `dispose()` mid-fetch (while `loadSheetBytes` is pending): `AbortSignal.aborted === true`, late fetch resolution performs 0 `registerSpriteImage`, 0 `setSprites`, and 0 `draw` calls, and controller remains `"disposed"`.
  - Assert `i18n.ts` ES and EN catalogs remain 100% key-complete and non-empty with the new error messages.

### Previous-Increment Regression Checks

Verify that the existing bootstrap & integration probe guarantees remain 100% intact:

1. **Package & isolation invariants (`tests/package.test.mjs`):** Exact `@degu-gfx/core@0.1.0-rc.1` URL and lockfile SHA-512 integrity; zero sibling repo / internal `dist/` / `file:` / raw wasm imports across all new `apps/space-war/src/*.ts` files.
2. **Production bundle & subpath contract (`tests/dist.test.mjs`):** `dist/index.html` links `./space-war/` without importing game JS/Wasm; `dist/space-war/` has relative `./assets/...`, exactly 1 `.wasm` binary, 0 `.tgz` files, 0 private paths, all 7 sprites byte-identical to `apps/space-war/public/sprites/`; preview server enforces `/space-war` -> `301 /space-war/` preserving `?embed=1&lang=es`, serves `application/wasm` and `image/png`, and blocks path traversal.
3. **Probe shell & lifecycle (`apps/space-war/test/integration.test.mjs`):** `parsePageOptions` / `buildModeSearch` (`?embed=1`, `?lang=es|en`, fallback), `resolveAssetUrl`, `computePhysicalSize`, explicit user-triggered `init()` (no eager mount on import), `GPU_UNAVAILABLE` handling (both mocked and real `@degu-gfx/core` `createView`), idempotent `dispose()`, and late-mount cancellation.

---

## 11. Verification Commands

Run from the repository root (`degu-ports`) on Windows PowerShell:

```powershell
# 1. Static type check across workspaces
npm.cmd run typecheck

# 2. Production build (regenerates dist/index.html and dist/space-war/ only)
npm.cmd run build

# 3. Full automated test suite (package, dist, integration probe, and new I1 tests)
npm.cmd test

# 4. Serve built dist/ locally for manual real-WebGPU verification under /space-war/
npm.cmd run preview
```

---

## 12. Real-WebGPU Manual Visual Checklist and Expected Results

Open `http://127.0.0.1:4173/space-war/` (and variants below) in a WebGPU-enabled browser after running `npm.cmd run build` and `npm.cmd run preview`:

| # | Check | URL / Action | Expected Result |
| --- | --- | --- | --- |
| 1 | **Explicit init & previous-increment shell** | Open `/`, click link to `./space-war/`, verify idle overlay, toggle `ES` / `EN`, inspect DevTools Network tab before clicking Init. | Landing loads zero game JS/Wasm; `/space-war` redirects `301` to `/space-war/`; no WebGPU mount occurs until clicking Initialize WebGPU; all labels switch cleanly between Spanish and English. |
| 2 | **Black `600×900` framing & clip (`SW-I1-01`)** | Click Initialize WebGPU; resize browser across wide (`1280×720`), canonical (`600×900`), narrow (`360×640`), odd width/height, and zoom/DPR changes (`100%`, `150%`, `200%`). | Pure black spacefield fits cleanly at `2:3` aspect ratio with zero stretching, zero sprite overflow outside the stage clip, and crisp physical pixel metrics in the side panel. |
| 3 | **Sharp pixel art & single-upload atlases (`SW-I1-02`)** | Observe nebulae, multicolored twinkling stars, and planets; check DevTools Network tab for `sprites/*.png`. | Exactly 7 PNG requests succeed (`200`, `image/png`) under `./sprites/`; sprites render sharp with `nearest` filtering, clean transparency (`blend`), and zero neighbor-cell bleeding or blurry seams. |
| 4 | **3-layer parallax motion & recycling (`SW-I1-03`)** | Watch continuously for `>= 30 s`. | Nebulae drift slowest in the back, twinkling star rows (varying speeds) move at 2× nebula speed in the middle, and planets move fastest at 4× nebula speed in front; nebulae stack without horizontal/vertical gaps; no layer stalls or empties. |
| 5 | **Dispose, Retry, and Embed regression** | Click Dispose view -> click Initialize WebGPU again; open `/space-war/?embed=1&lang=es`, test Initialize and Fullscreen button; open in a WebGPU-disabled browser/context. | Dispose stops the loop cleanly and returns to idle/disposed overlay; re-init restarts cleanly without console errors; `?embed=1` hides topbar/panel and fits `2:3` with working Fullscreen toggle/fallback; missing WebGPU shows localized `GPU_UNAVAILABLE` guidance + Retry. |
| 6 | **Offline/404 asset failure check (`SW-I1-04`, DevTools)** | In DevTools Network tab, block one `sprites/*.png` request, click Initialize WebGPU, then unblock and click Retry. | Actionable localized ES/EN `TEXTURE_LOAD_FAILED` error overlay appears with no uncaught console rejections; unblocking and clicking Retry loads and animates the scene cleanly. |

---

## 13. Implementation Handoff (Awaiting Visual Review)

- **State:** `I1` implemented from commit `75bedd4357ebe74b2e40aba27cc0f7b1a16b9864` with `@degu-gfx/core@0.1.0-rc.1`. No commits or deployments performed; `I2` has not started.
- **Automated checks passed (simulated/headless Node 24 — no real WebGPU):**
  - `npm.cmd run typecheck`: exit `0`.
  - `npm.cmd run build`: exit `0` (`dist/index.html` + `dist/space-war/` regenerated; `degu_web_bg-DWuOnQSd.wasm`, `index-DFoBh3QG.js`, `degu_web-DRYY5zvo.js`, `index-W-swqO8A.css`).
  - `npm.cmd test`: `20 / 20` passed (`0` failed, `0` skipped) including `SW-I1-01`..`SW-I1-04` and all previous-increment regressions (`tests/package.test.mjs`, `tests/dist.test.mjs`, `apps/space-war/test/integration.test.mjs`).
  - Preview server route probe (`scripts/preview.mjs` against `dist/`): `/space-war` `301 /space-war/`, `/space-war?embed=1&lang=es` `301 /space-war/?embed=1&lang=es`, `/space-war/` `200 text/html; charset=utf-8`, all 7 `/space-war/sprites/*.png` `200 image/png`.
- **Minor implementation detail vs. initial draft:** `SpaceWarControllerOptions` omits the unused `now` injection option and anchors `previousTimestampMs = null` on each transition into `"ready"` so the first `requestAnimationFrame` callback uses the compositor's own timestamp base (`delta = 0`).
- **Pending manual real-WebGPU verification:** Developer must run `npm.cmd run preview` and complete Section 12 items 1–6 in a WebGPU-enabled browser before closing `I1` and planning `I2`.

