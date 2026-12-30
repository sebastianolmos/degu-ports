# Space War — Original Audit and Port Reference

This document is the canonical technical reference for porting [`sebastianolmos/space_war`](https://github.com/sebastianolmos/space_war/tree/d33210c8d4358f22b9457c5f27e60221b65a9b8f) to TypeScript and WebGPU using the public `@degu-gfx/core` facade in `apps/space-war/`.

Related documents:

- Verification matrix and determinism protocol: [verification.md](./verification.md)
- Five-increment implementation roadmap: [roadmap.md](./roadmap.md)
- Monorepo architecture, pins, and route contract: [architecture.md](../../../docs/architecture.md)

---

## 1. Audited Repositories, Versions, and Evidence Scope

### 1.1 Audited Commits and Runtime Pins

| Repository / Package | Role | Audited Commit / Version | Working Tree at Audit |
| --- | --- | --- | --- |
| `degu-ports` | Target port workspace (read/write docs only) | `2ff317733abaf523b1d9666dfc6614f540ed4d25` | Clean (`git status --short` empty; 0 untracked) |
| [`sebastianolmos/space_war`](https://github.com/sebastianolmos/space_war/tree/d33210c8d4358f22b9457c5f27e60221b65a9b8f) | Read-only original project | `d33210c8d4358f22b9457c5f27e60221b65a9b8f` | Tracked tree matches `git ls-tree -r --name-only` exactly (21 tracked files); 2 local untracked files (`AUDITORIA_P1_SPACE_WAR.md`, `tarea1.pdf`) |
| [`sebastianolmos/degu`](https://github.com/sebastianolmos/degu/tree/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7) | Read-only DEGU source matching RC | `1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7` | Clean (`git status --short` empty; 346 tracked files, 0 untracked) |
| `@degu-gfx/core` (installed at audit) | Public TypeScript/Wasm WebGPU facade | `0.1.0-rc.1` (77 top-level `export` declarations matching `packages/core/src/index.ts`) | SHA-256 `5b4e7068fc461f18ab994572ca2040212897c2a787833b2a8bba117926f4eb75`; Lockfile SHA-512 verified |

> **Current runtime pin note:** The historical audit below was recorded against `@degu-gfx/core@0.1.0-rc.1`. The active dependency in `apps/space-war/package.json` and root `package-lock.json` is now exact `@degu-gfx/core@0.1.0` from the public npm registry (same public TypeScript facade; see [architecture.md](../../../docs/architecture.md)).

### 1.2 Evidence Separation and Execution Limits

This audit strictly separates four evidence classes:

1. **Static source and asset inspection (complete):** All 21 tracked files in `space_war` at `d33210c8d4358f22b9457c5f27e60221b65a9b8f` (11 Python modules read end-to-end without truncation, 2 text READMEs, 4-page PDF report rendered as both text and page images, and all 7 PNG sprite sheets inspected visually and hashed with SHA-256), plus the 2 local untracked reference files (`AUDITORIA_P1_SPACE_WAR.md` and 1-page `tarea1.pdf`). Code behavior always takes precedence over README or report prose.
2. **Historical visual figures (non-live):** `Tarea1b_CC3501.pdf` pages 3–4 contain author-captured screenshots (Figures 4–7) of the original OpenGL application. These corroborate visual intent (enemy colors/orientations, hitboxes, explosions, grayscale `YOU DIED`, `You Win!`) but are **not** treated as live test runs.
3. **Automated checks in `degu-ports` (integration probe only):** Existing tests cover package pinning, sprite byte identity, landing/preview routing, `?embed=1`, `?lang=es|en`, `computePhysicalSize`, and `createSpaceWarController` lifecycle. No gameplay logic exists yet in `apps/space-war/src/`.
4. **Live execution of original Python app (pending — not runnable in this environment):** Local Python is `3.13.5`, but `glfw` (`ModuleNotFoundError: No module named 'glfw'`) and desktop OpenGL runtime packages are not installed. Therefore, **zero live visual observations from executing `code/space-war.py` are claimed here**. Manual verification protocol:

```bash
# Run from the space_war clone (requires Python 3.5+, numpy, PyOpenGL, glfw, pillow)
cd code
python space-war.py 3
# Also test N=5, N=6, N=7, and N=11..13 per verification.md
```

---

## 2. File Inventory and Coverage Table (`space_war`)

### 2.1 Tracked Files at `d33210c8d4358f22b9457c5f27e60221b65a9b8f` (21 / 21 Inspected)

| File (GitHub SHA Permalink) | Origin / Category | Lines / Size | Inspection Coverage | Key Notes |
| --- | --- | --- | --- | --- |
| [`README.md`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/README.md) | Author doc | 17 lines | Full text | CLI invocation, deps, controls (`WASD`, Space, `P`, `Tab`), YouTube link |
| [`code/README.txt`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/README.txt) | Author doc | 5 lines | Full text | Confirms 4 course utilities are unmodified (`basic_shapes`, `easy_shaders`, `scene_graph`, `transformations`) |
| [`Tarea1b_CC3501.pdf`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/Tarea1b_CC3501.pdf) | Author report | 4 pages | Full text + page images (4/4 pages) | Architecture flowchart, scene graph diagram, collision node diagram, Figures 4–7 screenshots |
| [`code/space-war.py`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/space-war.py) | Author game code | 203 lines | Full source (L1–L203) | Entry point, 600×900 GLFW window, `on_key`, `setup`, `update`, accumulated-delta FPS-cap loop |
| [`code/animation.py`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/animation.py) | Author game code | 218 lines | Full source (L1–L218) | `ImageObject`, `Animation`, `Anim_Controller`, `createTextureQuad`, `createFrames` |
| [`code/game_object.py`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/game_object.py) | Author game code | 360 lines | Full source (L1–L360) | `gameObject`, `bulletObject`, `lerp`, background parallax layers, custom `drawSceneGame`, `drawCollisionShapes`, `findNode` |
| [`code/player_object.py`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/player_object.py) | Author game code | 349 lines | Full source (L1–L349) | `Controller`, `playerObject`, player physics/shooting/invulnerability/death/victory, player bullets, 3-heart HUD |
| [`code/enemies.py`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/enemies.py) | Author game code | 767 lines | Full source (L1–L767) | `enemyObject`, 3 archetypes (`enemy0`/`1`/`2`), wave spawning, patterns, enemy bullets, flee-on-player-death |
| [`code/collisions.py`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/collisions.py) | Author game code | 123 lines | Full source (L1–L123) | `CollisionShape` (aspect-corrected circle test), translucent `SimpleTransformShaderProgram` (`alpha=0.4`), `createCircleHitbox` |
| [`code/gameover.py`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/gameover.py) | Author game code | 189 lines | Full source (L1–L189) | `grayScaleShaderProgram` (per-frame recompile), `setupfinishAnim`, `updateGameOverAnim`, `updateWinAnim` |
| [`code/basic_shapes.py`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/basic_shapes.py) | Course utility (CC3501, 2019-2) | 360 lines | Full source (L1–L360) | Unmodified utility. Only `Shape` is invoked (`collisions.py:122`); all 11 `create*` helpers are unused |
| [`code/easy_shaders.py`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/easy_shaders.py) | Course utility (CC3501, 2019-2) | 451 lines | Full source (L1–L451) | Unmodified utility. Only `GPUShape`, `toGPUShape`, and `SimpleTextureTransformShaderProgram` are invoked |
| [`code/scene_graph.py`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/scene_graph.py) | Course utility (CC3501, 2019-2) | 97 lines | Full source (L1–L97) | Unmodified utility. Only `SceneGraphNode` is invoked; all 4 traversal functions are unused |
| [`code/transformations.py`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/transformations.py) | Course utility (CC3501, 2019-1) | 187 lines | Full source (L1–L187) | Unmodified utility. Only `identity`, `uniformScale`, `scale`, `rotationZ`, `translate`, `matmul` are invoked |
| [`code/Sprites/BG_nebulae_sheet.png`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/Sprites/BG_nebulae_sheet.png) | Sprite atlas (RGBA8) | 1840×460 · 129,948 B | Visual + SHA-256 verified | 4 slots of 460×460 (col 3 transparent/unused; cols 0–2 sliced) |
| [`code/Sprites/enemies_sheet.png`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/Sprites/enemies_sheet.png) | Sprite atlas (RGBA8) | 576×768 · 32,025 B | Visual + SHA-256 verified | 9×12 grid of 64×64: 3 enemy blocks (fly/explode/bullet/bullet-explode) |
| [`code/Sprites/gameover_sheet.png`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/Sprites/gameover_sheet.png) | Sprite atlas (RGBA8) | 512×760 · 31,643 B | Visual + SHA-256 verified | 2×10 grid of 256×76: col 0 dark band fade-in, col 1 red `YOU DIED` fade-in |
| [`code/Sprites/planets_sheet.png`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/Sprites/planets_sheet.png) | Sprite atlas (RGBA8) | 256×192 · 10,870 B | Visual + SHA-256 verified | 4×3 grid of 64×64: 12 celestial bodies |
| [`code/Sprites/playerSheet.png`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/Sprites/playerSheet.png) | Sprite atlas (RGBA8) | 896×384 · 44,881 B | Visual + SHA-256 verified | 7×3 grid of 128×128: `fast`, `slow`, `explode`, `bullet`, `heart`, `hurt` |
| [`code/Sprites/stars_sheet.png`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/Sprites/stars_sheet.png) | Sprite atlas (RGBA8) | 110×176 · 2,909 B | Visual + SHA-256 verified | 10×16 grid of 11×11: 16 twinkle animations of 10 frames each |
| [`code/Sprites/win_sheet.png`](https://github.com/sebastianolmos/space_war/blob/d33210c8d4358f22b9457c5f27e60221b65a9b8f/code/Sprites/win_sheet.png) | Sprite atlas (RGBA8) | 1408×384 · 111,654 B | Visual + SHA-256 verified | 11×2 grid of 128×192 (exact 2:3 aspect): 22-frame `You Win!` burst |

### 2.2 Local Untracked Supplementary Material (Not Tracked in `space_war`, Not Copied to Site)

| Local File | Status | Coverage | Summary of Role |
| --- | --- | --- | --- |
| `AUDITORIA_P1_SPACE_WAR.md` | Untracked local note | Full text (22 lines) | High-level prior DEGU audit summary (`A1`–`A8`); cross-checked against actual Python code (code took precedence everywhere) |
| `tarea1.pdf` | Untracked local PDF | Full text + page image (1/1 page, marked page 3) | Original CC3501 assignment prompt (`OPCIÓN B: SPACE WAR`, `python space-war.py N`, 3-hit Game Over, destroy all `N` enemies to win) |

### 2.3 Port Sprite Copy Integrity (`apps/space-war/public/sprites/`)

All seven PNG files copied into `apps/space-war/public/sprites/` match `space_war/code/Sprites/` byte-for-byte:

| Filename | Dimensions | Pixel Format | Size (bytes) | SHA-256 (Original == Port Copy) |
| --- | --- | --- | ---: | --- |
| `BG_nebulae_sheet.png` | 1840×460 | 32bpp RGBA | 129,948 | `62e62d5445d6d7268b163ea70b2b7ccd7c266d2b9fa13556515729914af2a22b` |
| `enemies_sheet.png` | 576×768 | 32bpp RGBA | 32,025 | `dbdfe8623d20accc690a02c581f38804d20adef3476f844f5f37007756779b70` |
| `gameover_sheet.png` | 512×760 | 32bpp RGBA | 31,643 | `030a005d1fc0d23df339d8d0c228b0e66d9ba5573aec0a8488add7589b2279f9` |
| `planets_sheet.png` | 256×192 | 32bpp RGBA | 10,870 | `185d3e092a29b012563ae879755b0f3e984ce6d4c7ac839b9702c1a9caf97e0c` |
| `playerSheet.png` | 896×384 | 32bpp RGBA | 44,881 | `268ca9e598ee4a9f31c6fa0c9f08d73c5f00f0ce6dc6a20f4c4b9bd07172ac61` |
| `stars_sheet.png` | 110×176 | 32bpp RGBA | 2,909 | `b334f0984d4bd5555325b56a3070ef81108e9e04b28e2b445e76ce8058a4d857` |
| `win_sheet.png` | 1408×384 | 32bpp RGBA | 111,654 | `5675d3ed409ab06079af66ad177207831c0b6ca163a35966eaaab7faf393047b` |

---

## 3. Execution Lifecycle, Coordinate Space, and Rendering Order

### 3.1 Setup-to-Draw Cycle (`code/space-war.py`)

```mermaid
flowchart TD
    Start["main: parse N = int(sys.argv[1])"] --> Window["GLFW 600x900, black clear (0,0,0,1), GL_BLEND"]
    Window --> Setup["setup(N): load 7 PNGs, setupWindowSize, build Universe, setupfinishAnim"]
    Setup --> Loop{"glfw.window_should_close?"}
    Loop -->|No| Accum["time_counter += t1 - t0"]
    Accum --> Gate{"time_counter >= 1/60?"}
    Gate -->|No| Loop
    Gate -->|Yes| Poll["poll_events + glClear(COLOR_BUFFER_BIT)"]
    Poll --> Count["enemiesAmount = ENEMIES_LEFT + len(Enemies.childs)"]
    Count --> Paused{"controller.isPaused?"}
    Paused -->|No| Sim["Update: Nebulae -> Stars -> Planets -> Enemies -> Enemy_Bullets -> Player_Bullets -> Player"]
    Paused -->|Yes| DrawScene
    Sim --> DrawScene["drawSceneGame(Universe, tex_pipeline, delta, isPaused)"]
    DrawScene --> EndCheck{"Player.isDead?"}
    EndCheck -->|Yes| GameOver["updateGameOverAnim(delta, tex_pipeline) [ignores isPaused!]"]
    EndCheck -->|No| WinCheck{"enemiesAmount == 0?"}
    WinCheck -->|Yes| WinAnim["updateWinAnim(delta, tex_pipeline) [ignores isPaused!]"]
    WinCheck -->|No| HitboxCheck
    GameOver --> HitboxCheck
    WinAnim --> HitboxCheck{"collisionShapeView (Tab)?"}
    HitboxCheck -->|Yes| DrawColl["drawCollisionShapes(Universe, coll_pipeline)"]
    HitboxCheck -->|No| Swap["swap_buffers; time_counter = 0"]
    DrawColl --> Swap
    Swap --> Loop
```

**Exact `update()` sequence (`space-war.py:114-139`):**

1. `enemiesAmount = en.getEnemiesAmount() + len(Enemies.childs)` (`L115`) is snapshotted **before** updating entities. `len(Enemies.childs)` includes exploding enemies until their 9-frame explosion completes and they are deleted.
2. When `not controller.isPaused` (`L116-123`):
   1. `go.updateNebulae(delta, Nebulae)`
   2. `go.updateStars(delta, Stars)`
   3. `go.updatePlanets(delta, Planets)`
   4. `en.updateEnemies(delta, Enemies, Enemy_Bullets, Player_Bullets, Player)` — spawns next wave if empty and `ENEMIES_LEFT > 0`, advances enemies, fires enemy bullets, checks enemy vs `Player_Bullets` (marks `collide_bullet.toDelete = True`), or drifts enemies downward if `Player.isExploding`.
   5. `en.updateEnemyBullets(delta, Enemy_Bullets)` — removes finished bullet explosions or bullets with `y < -1.1`; moves remaining bullets downward.
   6. `pl.updatePlayerBullets(delta, Player_Bullets)` — removes bullets with `y > 1.2` or `toDelete == True` (cleaning hits flagged in step 4 on the same frame); moves remaining bullets upward.
   7. `pl.updatePlayer(delta, Player, controller, Player_Bullets, Enemy_Bullets, Hearts, enemiesAmount)` — uses the pre-update `enemiesAmount`. Handles movement/shooting/bounds/damage when `enemiesAmount > 0 && not isExploding`, advances explosion completion to `isDead` when `isExploding && not isDead`, or flies player upward when `enemiesAmount == 0`.
3. **Unconditionally (even while paused):**
   1. `go.drawSceneGame(Universe, tex_pipeline, "transform", delta, controller.isPaused)` (`L126`).
   2. `if Player.isDead:` -> `yd.updateGameOverAnim(delta, tex_pipeline)` (`L127-129`).
   3. `elif enemiesAmount == 0:` -> `yd.updateWinAnim(delta, tex_pipeline)` (`L130-132`).
   4. `if controller.collisionShapeView:` -> switch to `coll_pipeline`, call `go.drawCollisionShapes(Universe, coll_pipeline, "transform")`, switch back to `tex_pipeline` (`L134-139`).

### 3.2 Coordinate System and NDC-to-Logical-Pixel Mapping

The original uses OpenGL NDC `[-1, 1] × [-1, 1]` directly with no projection matrix on a fixed `600 × 900` window (`WIDTH = 600`, `HEIGHT = 900`, `WIDTH / HEIGHT = 2/3`, `HEIGHT / WIDTH = 3/2`):

- **Mapping to DEGU `Camera2d([600, 900])` centered world space** (`world_x ∈ [-300, 300]`, `world_y ∈ [-450, 450]`, `+X` right, `+Y` up):
  - `world_x = 300 * ndc_x`
  - `world_y = 450 * ndc_y`
  - Aspect-corrected sprite scale `[S, S * (WIDTH/HEIGHT), 1]` maps to a square of `300 * S × 300 * S` logical world units.
  - Aspect-corrected vertical speed `v * delta * (WIDTH/HEIGHT)` NDC/s equals `450 * (2/3) * v = 300 * v` logical units/s — isotropic with horizontal speed `300 * v` logical units/s!
  - **Exception — Nebulae (`game_object.py:274`):** `tr.uniformScale(scale)` does **not** multiply Y by `WIDTH/HEIGHT`, so each nebula quad renders at `300 * scale` wide by `450 * scale` tall (1.5× vertical stretch in logical pixels), matching its vertical stacking formula `last_posY + last_size/2 + size/2`.
  - **Aspect-corrected collision distance (`collisions.py:35`):**
    `(x1 - x2)^2 + ((900/600) * (y1 - y2))^2 <= (r1 + r2)^2`
    Multiplying by `300^2` yields exact Euclidean distance in `600 × 900` world units:
    `(wx1 - wx2)^2 + (wy1 - wy2)^2 <= (300*r1 + 300*r2)^2`.

### 3.3 Back-to-Front Render Layer Order and Blending

No depth buffer is enabled (`glEnable(GL_BLEND); glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA)` over `glClearColor(0, 0, 0, 1.0)`, `space-war.py:172-176`). Draw order is determined solely by insertion into `Universe.childs` (`space-war.py:102-109`) followed by end-screen overlays and collision shapes:

| Order | Layer / Node | Pipeline in Original | Grayscale Affected on `isDead`? | DEGU Target Path |
| ---: | --- | --- | --- | --- |
| 1 | `Nebulae` (3 recycled quads) | `tex_pipeline` | Yes | `SpriteGroup2d[0]` (`grayscale: t`) |
| 2 | `Stars` (12 rows × 3–6 animated stars) | `tex_pipeline` | Yes | `SpriteGroup2d[0]` (`grayscale: t`) |
| 3 | `Planets` (5 recycled quads) | `tex_pipeline` | Yes | `SpriteGroup2d[0]` (`grayscale: t`) |
| 4 | `Enemy_Bullets` (shots + explosions) | `tex_pipeline` | Yes | `SpriteGroup2d[0]` (`grayscale: t`) |
| 5 | `Enemies` (ships + explosions) | `tex_pipeline` | Yes | `SpriteGroup2d[0]` (`grayscale: t`) |
| 6 | `Player` (ship or explosion; empty node once `isDead`) | `tex_pipeline` | Yes (already removed when `isDead`) | `SpriteGroup2d[0]` (`grayscale: t`) |
| 7 | `Player_Bullets` | `tex_pipeline` | Yes | `SpriteGroup2d[0]` (`grayscale: t`) |
| 8 | `Hearts` (HUD, 0–3 blue hearts) | `tex_pipeline` | Yes | `SpriteGroup2d[0]` (`grayscale: t`) |
| 9a | Defeat banner: `BACKGROUND_ANIM` then `LETTERS_ANIM` (`YOU DIED`) | Fresh `SimpleTextureTransformShaderProgram` | **No** (full color!) | `SpriteGroup2d[1]` (`grayscale: 0`) |
| 9b | Victory banner: `WIN_ANIM` (`You Win!`) | `tex_pipeline` (unmodified because not dead) | No | `SpriteGroup2d[1]` (`grayscale: 0`) |
| 10 | Hitboxes (`Tab` toggle) | `coll_pipeline` (`alpha = 0.4`) | No | `setColliderOverlays2d` (draws after sprites) |
| 11 | Optional touch gamepad (Enhancement, I5) | N/A | No | `setVirtualGamepad` (draws after colliders) |

> **Clear color note:** The current `apps/space-war/src/config.ts` probe uses `[0.015, 0.02, 0.05, 1]`. I1 must restore `[0, 0, 0, 1]` inside the playfield (or view clear color) to match `glClearColor(0, 0, 0, 1.0)`.

---

## 4. Timing Model and Animation System

### 4.1 Original Timing vs. Port Fixed 60 Hz Normalization

The original loop (`space-war.py:182-200`) is **not** a fixed-timestep accumulator. It is a **frame-rate cap with accumulated variable `delta`**:

```python
time_counter += dt
if time_counter >= 1/FPS:  # FPS = 60
    ...
    update(time_counter, ...)  # passes ENTIRE accumulated time_counter
    time_counter = 0           # discards nothing; next tick starts at 0
```

Consequences in the original:

- **Mixed per-tick and per-second physics:** Player acceleration (`PLAYER_ACC = 0.01`, `player_object.py:220-235`) and friction (`PLAYER_FRICC = 0.985`, `player_object.py:253-254`) are applied **once per `update()` call without multiplying by `delta`**, whereas position integration, background/enemy/bullet velocities, timers, and animations multiply by `delta`.
- **Refresh-rate drift:** On a 144 Hz VSync display (`6.94 ms/frame`), `time_counter >= 16.67 ms` triggers every 3 VBlanks (`20.83 ms`, **48 Hz**), reducing player acceleration and damping rate by 20% relative to 60 Hz! During Game Over, per-frame shader recompilation further inflates `delta`.
- **Port normalization (`COR-3`, I2):** Drive simulation with DEGU's `TimeStepper` in `"fixed"` mode (`1/60 s` per step, 100 ms sample cap -> at most 6 steps per host frame). Every simulation tick executes with exact `dt = 1/60 s`, reproducing the nominal 60 Hz rhythm (`0.60` NDC/s² acceleration, `0.985^60 ≈ 0.4038/s` friction decay) identically across 60 Hz, 120 Hz, and 144 Hz displays, and freezing cleanly when paused or backgrounded.

### 4.2 Animation Playback Rules (`code/animation.py`)

- `Animation(frames, fps, is_looped, can_rewind)` (`L33-46`):
  - Every `Animation` constructed in `space_war` passes `can_rewind = False`. Rewind code (`L43-45`, `L107-118`) is **declared but never invoked**.
  - `Anim_Controller.rotation` (`L54`) is stored but **never applied** in `Update()`.
- **Frame advancement (`Anim_Controller.Update`, `L79-124`):**
  - Single-frame animations (`len == 1`) draw frame `0` directly without advancing timers (`L83-86`).
  - Multi-frame animations draw `frames[frame_counter]`, then when `not isPaused`:
    `time_counter += delta`; `if time_counter > 1 / fps:` advances `frame_counter`, increments `play_counter`, and resets `time_counter = 0` (discarding fractional remainder).
  - **One-shot completion (`isLooped == False`):** When `play_counter >= anim_length - 1` on the `N`-th interval trigger, `canPlay = False` and `isFinished = True` while `frame_counter` remains clamped on the final frame `N - 1`. Thus every frame `0 .. N - 1` displays for one full interval before `isFinished` becomes `True`.
  - **Strict `>` quantization quirk (see `DEV-8`):** At exact `dt = 1/60`, `5 * (1/60) == 1/12` in IEEE-754 float64, so strict `>` with `time_counter = 0` delays a 12 fps frame until tick 6 (`10 fps` effective) unless remainder subtraction or `>=` (matching DEGU 021's frame-position advance) is used.

### 4.3 Complete Atlas Slicing Table (`createFrames`)

All original `createFrames(image, clipping, offset, sprites_shape, init_pos)` calls (`animation.py:181-218`) use `offset = [0, 0]`, `wrapMode = GL_REPEAT`, and `filterMode = GL_NEAREST`. Original code uploads the full sheet **295 separate times** (`animation.py:159-171`); the port registers **7 textures total** (one per PNG) and selects cells via DEGU `Sprite2d.region: PixelRect` with `filter: "nearest"`.

| Sheet (`W×H`) | Animation / Asset | Source Evidence | Cell `(w×h)` | `sprites_shape` | `init_pos` | Frames | DEGU `PixelRect` Sequence `(x, y, w, h)` | FPS | Loop | Rewind |
| --- | --- | --- | --- | --- | --- | ---: | --- | ---: | --- | --- |
| `BG_nebulae_sheet.png` (1840×460) | 3 nebula variants (col 3 unused) | `game_object.py:79` | `460×460` | `[3]` | `[0, 0]` | 3 (static picks) | `(0,0)`, `(460,0)`, `(920,0)` × `460×460` | — | Static | No |
| `stars_sheet.png` (110×176) | 16 star styles (`i = 0..15`) | `game_object.py:98, 311` | `11×11` | `[10]` | `[0, i]` | 10 per row | `(c*11, i*11, 11, 11)` for `c=0..9` | `2..8` (rand int) | Yes | No |
| `planets_sheet.png` (256×192) | 12 planet variants | `game_object.py:113` | `64×64` | `[3, 4]` | `[0, 0]` | 12 (static picks) | `(c*64, r*64, 64, 64)` row-major `r=0..2, c=0..3` | — | Static | No |
| `playerSheet.png` (896×384) | Player `"fast"` | `player_object.py:108, 114` | `128×128` | `[2]` | `[0, 0]` | 2 | `(0,0)`, `(128,0)` × `128×128` | 12 | Yes | No |
| `playerSheet.png` (896×384) | Player `"slow"` (initial) | `player_object.py:109, 115` | `128×128` | `[2]` | `[0, 1]` | 2 | `(0,128)`, `(128,128)` × `128×128` | 12 | Yes | No |
| `playerSheet.png` (896×384) | Player `"hurt"` (blue/red flash) | `player_object.py:110, 116` | `128×128` | `[2]` | `[2, 2]` | 2 | `(256,256)`, `(384,256)` × `128×128` | 12 | Yes | No |
| `playerSheet.png` (896×384) | Player `"explode"` | `player_object.py:111, 117` | `128×128` | `[2, 5]` | `[2, 0]` | 10 | `r=0..1, c=2..6` row-major × `128×128` | 9 | No | No |
| `playerSheet.png` (896×384) | Player bullet | `player_object.py:158` | `128×128` | `[1]` | `[0, 2]` | 1 | `(0, 256, 128, 128)` | — | Static | No |
| `playerSheet.png` (896×384) | HUD heart | `player_object.py:171` | `128×128` | `[1]` | `[1, 2]` | 1 | `(128, 256, 128, 128)` | — | Static | No |
| `enemies_sheet.png` (576×768) | Enemy 0 (red) `"flying"` | `enemies.py:147, 150` | `64×64` | `[4]` | `[0, 0]` | 4 | `(c*64, 0, 64, 64)` `c=0..3` | 12 | Yes | No |
| `enemies_sheet.png` (576×768) | Enemy 0 `"explote"` | `enemies.py:148, 151` | `64×64` | `[9]` | `[0, 1]` | 9 | `(c*64, 64, 64, 64)` `c=0..8` | 12 | No | No |
| `enemies_sheet.png` (576×768) | Enemy 0 bullet `"shooted"` | `enemies.py:211, 214` | `64×64` | `[1]` | `[0, 2]` | 1 | `(0, 128, 64, 64)` | 1 | Yes | No |
| `enemies_sheet.png` (576×768) | Enemy 0 bullet `"explote"` | `enemies.py:212, 215` | `64×64` | `[6]` | `[0, 3]` | 6 | `(c*64, 192, 64, 64)` `c=0..5` | 12 | No | No |
| `enemies_sheet.png` (576×768) | Enemy 1 (orange) `"flying"` | `enemies.py:156, 159` | `64×64` | `[4]` | `[0, 4]` | 4 | `(c*64, 256, 64, 64)` `c=0..3` | 12 | Yes | No |
| `enemies_sheet.png` (576×768) | Enemy 1 `"explote"` | `enemies.py:157, 160` | `64×64` | `[9]` | `[0, 5]` | 9 | `(c*64, 320, 64, 64)` `c=0..8` | 12 | No | No |
| `enemies_sheet.png` (576×768) | Enemy 1 bullet `"shooted"` | `enemies.py:220, 223` | `64×64` | `[1]` | `[0, 6]` | 1 | `(0, 384, 64, 64)` | 1 | Yes | No |
| `enemies_sheet.png` (576×768) | Enemy 1 bullet `"explote"` | `enemies.py:221, 224` | `64×64` | `[6]` | `[0, 7]` | 6 | `(c*64, 448, 64, 64)` `c=0..5` | 12 | No | No |
| `enemies_sheet.png` (576×768) | Enemy 2 (pink) `"flying"` | `enemies.py:165, 168` | `64×64` | `[4]` | `[0, 8]` | 4 | `(c*64, 512, 64, 64)` `c=0..3` | 12 | Yes | No |
| `enemies_sheet.png` (576×768) | Enemy 2 `"explote"` | `enemies.py:166, 169` | `64×64` | `[9]` | `[0, 9]` | 9 | `(c*64, 576, 64, 64)` `c=0..8` | 12 | No | No |
| `enemies_sheet.png` (576×768) | Enemy 2 bullet `"shooted"` | `enemies.py:229, 232` | `64×64` | `[1]` | `[0, 10]` | 1 | `(0, 640, 64, 64)` | 1 | Yes | No |
| `enemies_sheet.png` (576×768) | Enemy 2 bullet `"explote"` | `enemies.py:230, 233` | `64×64` | `[6]` | `[0, 11]` | 6 | `(c*64, 704, 64, 64)` `c=0..5` | 12 | No | No |
| `gameover_sheet.png` (512×760) | Defeat backdrop `"appear"` | `gameover.py:142, 145` | `256×76` | `[10, 1]` | `[0, 0]` | 10 | `(0, r*76, 256, 76)` `r=0..9` | 9 | No | No |
| `gameover_sheet.png` (512×760) | Defeat `YOU DIED` `"appear"` | `gameover.py:143, 146` | `256×76` | `[10, 1]` | `[1, 0]` | 10 | `(256, r*76, 256, 76)` `r=0..9` | 9 | No | No |
| `win_sheet.png` (1408×384) | Victory `You Win!` `"appear"` | `gameover.py:155, 156` | `128×192` | `[2, 11]` | `[0, 0]` | 22 | `r=0..1, c=0..10` row-major × `128×192` | 12 | No | No |

---

## 5. Complete Gameplay Specification and Parameters

### 5.1 Procedural Parallax Background (`code/game_object.py`)

| Layer | Pool Size | Speed (NDC/s · px/s) | Scale / Size | Spawn & Placement Rules | Recycle Condition | Evidence |
| --- | ---: | --- | --- | --- | --- | --- |
| **Nebulae** | `NEBULA_LOADED = 3` | `0.05 × 2/3 = 0.0333` NDC/s (**15 px/s**) | `scale ∈ [1, 3]`, **not** aspect-corrected (`uniformScale` -> `300s × 450s` px) | `rot = randint(0, 3) × π/2`; `posX = randint(-1, 1) * rand() * scale * 0.5`; first `posY = -1 + size/2`, next `last_posY + last_size/2 + size/2`; random frame `0..2` | `childs[0].y < -1 - childs[0].size` | `L18, 22-24, 127-143, 254-292` |
| **Stars** | `STARS_LOADED = 12` rows | `0.10 × 2/3 = 0.0667` NDC/s (**30 px/s**) | `scale ∈ [0.03, 0.12]`, aspect-corrected (`9..36 px` square) | Row spacing `STAR_POSY = 0.2` starting at `-1.0`; `k = randint(3, 6)` stars/row; lane `x = -1 + (2/k)*idx + rand()*(2/k)`; local `y ∈ [-0.03, +0.03]`; style `randint(0, 15)`; `fps = randint(2, 8)` | `childs[0].y < -1.1` | `L19, 26-34, 147-163, 295-330` |
| **Planets** | `PLANETS_LOADED = 5` | `0.20 × 2/3 = 0.1333` NDC/s (**60 px/s**) | `scale ∈ [0.3, 0.8]`, aspect-corrected (`90..240 px` square) | `posX ∈ [-1, 1]`; `posY = prevY + uniform(0.8, 1.2)` (first `prevY = -1`); random frame `0..11` | `childs[0].y < -1.2` | `L20, 36-40, 166-182, 333-360` |

Parallax speed ratio across layers is **1 : 2 : 4** (`15 : 30 : 60 px/s`).

### 5.2 Player Ship, Projectiles, and HUD (`code/player_object.py`)

| Parameter / Rule | Exact Value in Original | Logical `600×900` Equivalent | Evidence |
| --- | --- | --- | --- |
| Spawn pose & state | `pos = (0, -0.5, 0)`, `vel = (0, 0, 0)`, `health = 3`, anim `"slow"`, `time_counter2 = 1.4` | `(0, -225)` px; immediate first shot | `L57-64, 119-120, 139-142` |
| Sprite size | `PLAYER_SIZE = 0.5` (`[0.5, 1/3, 1]`) | `150 × 150` px | `L21, 119` |
| Hitbox radius | `PLAYER_HITBOX_RADIO = 0.08` | `24` px radius (`48` px diameter) | `L23, 126` |
| Acceleration | `PLAYER_ACC = 0.01` per update tick (`+0.60` NDC/s² at 60 Hz) | `3` px/s per tick (`180` px/s² at 60 Hz) | `L18, 220-235` |
| Max speed | `PLAYER_MAX_SPEED = 0.7` (vector magnitude clamped) | `210` px/s isotropic | `L19, 244-248` |
| Friction | `PLAYER_FRICC = 0.985` via `go.lerp(v, 0, 0.985) = 0.985 * v` per tick when **all** 4 movement keys are released | `0.985^60 ≈ 0.4038` per second | `L20, 252-254`; `game_object.py:65-67` |
| Movement bounds | `x ∈ [-0.95, 0.95]`, `y ∈ [-0.95, 0.92]`; clamping keeps previous axis pos and zeroes that velocity component | `wx ∈ [-285, 285]`, `wy ∈ [-427.5, 414]` | `L262-273` |
| Thruster animations | `W` switches `"slow" -> "fast"` (if not hurt); `S` switches `"fast" -> "slow"` (if not hurt). Releasing `W` keeps `"fast"` until `S` or hurt recovery (`"slow"`). | Sticky thruster state | `L214-215, 220-230` |
| Shooting | Held `Space` when `time_counter2 > BULLET_RELOAD_TIME (0.4)` spawns bullet at `pos + (0, 0.06)` and resets `time_counter2 = 0` (`else: += delta`) | Offset `+27` px Y; nominal `0.4 s` cooldown (26 ticks = `0.433 s` under `if/else` at 60 Hz) | `L25, 59, 64, 238-242` |
| Player bullet | Size `0.5` (`150×150` px), hitbox `0.03` (`9` px radius), speed `BULLET_SPEED = 1.5` (`450` px/s upward), deleted at `y > 1.2` or on hit (`toDelete`) | Moves `+450` px/s; despawns at `wy > 540` | `L22, 24, 60, 67-95, 323-347` |
| Damage & invulnerability | Enemy bullet hit (only when `not isHurted` and `canCollide`): stops/explodes bullet, `health -= 1`, deletes rightmost heart; if `health > 0` sets `isHurted = True` for `HURTED_TIME = 1.5 s` (`"hurt"` anim); if `health == 0` starts `"explode"` (`10` frames @ `9 fps`) and sets `isExploding = True`, `canCollide = False`. No ship-vs-ship body collision. | 3 hits to die; `1.5 s` i-frames | `L26, 280-305` |
| HUD hearts | 3 static hearts, `HEART_SIZE = 1` (`300×300` px quad), at `x = -0.90, -0.75, -0.60`, `y = -0.90` | `(-270, -405)`, `(-225, -405)`, `(-180, -405)` px | `L30-33, 169-189` |
| Victory exit | When `enemiesAmount == 0`: switches to `"fast"` and drifts up at `PLAYER_LEAVE_SPEED = 0.1` (`30` px/s) until `y >= 1.5` | Leaves top edge (`wy >= 675`) | `L27, 307-320` |

### 5.3 Enemy Archetypes, Wave Spawning, and Projectiles (`code/enemies.py`)

All enemies have `health = 1`, sprite size `0.5` (`150×150` px), hitbox radius `0.08` (`24` px), sprite & bullet rotated `π` radians (180°, facing down), `bullet_pos = (0, 0, 0)`, bullet size `0.5` (`150×150` px), bullet hitbox radius `0.02` (`6` px), and enemy bullets despawn at `y < -1.1` (`wy < -495`) or after their 6-frame explosion (`12 fps`). All enemies become shootable and able to fire once `y < ENEMY_ENABLED_POSY (0.95)`. When `Player.isExploding`, all enemies stop fighting and drift downward at `ENEMY_LEAVE_SPEED = 0.15` (`45` px/s) until `y <= -1.5`.

| Archetype | Wave Size | Spawn & Descent | Active Movement Pattern | Firing Pattern & Bullet Speed | Evidence |
| --- | ---: | --- | --- | --- | --- |
| **Enemy 0** (red) | `5` | `x = -1 + 1/amount - 0.05 + i*(2/amount)` (`-0.85..+0.75`); descends from `y = 1.3` to `0.8` at `0.2` (`60` px/s) | Diagonal oscillation reversing every `BULLET0_SAVE_ZONE_TIME = 2 s`: `±(0.2*0.3)` X (`18` px/s), `±(0.2*2/3*0.3)` Y (`18` px/s) | During descent (`y < 0.95`): every `0.65 s` fires with `ENEMY1_SHOOT_PROBABILITY = 0.5`. Active: every `0.65 s` all alive active enemies **except** `s == BULLET0_SAVED_INDEX` fire (`BULLET0_SPEED = 0.8`, `240` px/s). Safe lane sweeps `0 → n-1 → 0` every `2 s`; when `len == 1`, toggles `0 ↔ 1` every `2 s`. | `L21-35, 245-288, 443-560` |
| **Enemy 1** (orange) | `6` (or `N` when `N ≤ 5`) | `x = -1 + 0.07 + i*(2/amount)`; descends from `y = 1.3` to `0.7` at `0.2` (`60` px/s) | Clockwise rectangle (`Right → Down → Left → Up`), side lengths `2/6 = 0.3333` X (`100` px) by `0.6*(2/6) = 0.2` Y (`90` px) regardless of wave size; speed `0.2*0.5 = 0.1` (`30` px/s); waypoint arrival `dist_sq <= 0.001` (not aspect-corrected) | Every `1.0 s`, fires with probability `0.5`, `BULLET1_SPEED = 0.9` (`270` px/s) | `L37-46, 291-335, 563-671` |
| **Enemy 2** (pink) | `7` | Center `(0, 1.5)` descends to `(0, 0.7)` at `0.2` (`60` px/s). Ships placed radially `2πi/amount` (`+sin` in `addEnemies2`, then `-sin` in `updateEnemies2`) | Clockwise flattened ellipse around `enemy2_center`: horizontal semi-axis `0.35 * 2.5 = 0.875` (`262.5` px), vertical semi-axis `0.35 * 2/3 = 0.2333` (`105` px); angular speed `(0.2 * 7) / len(Enemies.childs) = 1.4 / k` rad/s (7× faster at last enemy) | Active once `enemy2_canInteract` or `y < 0.95`: every `0.7 s`, fires with probability `0.3`, `BULLET2_SPEED = 0.8` (`240` px/s) | `L48-61, 337-387, 674-736` |

### 5.4 Endgame State Machine (`code/space-war.py`, `code/gameover.py`)

```mermaid
stateDiagram-v2
    [*] --> Playing: setup(N)
    Playing --> PlayerExploding: 3rd enemy bullet hit (health == 0)
    Playing --> Victory: enemiesAmount == 0 (all N killed + exploded)
    PlayerExploding --> GameOver: 10-frame player explosion finishes (isDead = True)
    PlayerExploding --> VictoryBug: Original race if last enemy explosion finishes first
    GameOver --> [*]: Original has no restart (port adds Restart -> Playing)
    Victory --> [*]: Original has no restart (port adds Restart -> Playing)
```

- **Defeat (`Player.isDead == True`, `gameover.py:162-186`):**
  - `color` decrements from `1` to `0` at `1.0 / s` (~1 s progressive grayscale over world + HUD; 1-frame lag in original because `pipeline.grayScale(color)` runs after `drawSceneGame`).
  - `BACKGROUND_ANIM` plays 10 frames at `9 fps` (scale `[2, 2/3, 1]` = `600×300` px) in full color over the desaturated scene.
  - `LETTERS_ANIM` (`YOU DIED`) plays 10 frames at `9 fps` in full color while `scale` increases from `0` to `0.3` at `0.1 / s` (3.0 s), scaling the quad from `[0.8, 0.2667, 1]` (`240×120` px) to `[1.4, 0.4667, 1]` (`420×210` px).
- **Victory (`enemiesAmount == 0` and `not Player.isDead`, `gameover.py:188-189`):**
  - `WIN_ANIM` plays 22 frames at `12 fps` (`~1.83 s`, holds final `You Win!` frame) at scale `[2, (2/3)*2*1.5, 1] = [2, 2, 1]` (exact `600×900` full frame).

---

## 6. Suspicious Behaviors, Bugs, Unused Symbols, and Reset Inventory

### 6.1 Suspicious Behaviors and Original Bugs

1. **Releasing `P` cancels left movement (`space-war.py:36-40`):** `elif action == glfw.RELEASE: controller.is_left_pressed = False` inside the `KEY_P` branch. Copy-paste defect from `KEY_A`. **Resolved by `COR-2` (I2).**
2. **Wave count overflow when `ENEMIES_LEFT == 6` (`enemies.py:182-203, 400-420`):** Both `setupEnemies` (initial `N = 6`) and `updateEnemies` (any later wave leaving `6`, e.g., `N = 11` after Enemy 0, `N = 12` after Enemy 1, `N = 13` after Enemy 2) check `<= 5` instead of guarding `ENEMY2_AMOUNT = 7`. Rolling `random_enemy == 2` spawns 7 enemies and sets `ENEMIES_LEFT = -1`. Consequently, `enemiesAmount = -1 + len(Enemies.childs)` reaches `0` while **1 enemy is still alive**, triggering Victory prematurely; if a stray bullet then kills that 7th enemy, `enemiesAmount` becomes `-1 != 0` and the `You Win!` banner vanishes! **Resolved by `COR-1` (I3).**
3. **Crash (`ZeroDivisionError`) on Victory after a final Enemy 2 wave (`enemies.py:679`):** When `CURRENT_ENEMY == 2`, `ENEMIES_LEFT == 0`, and the last Enemy 2 finishes exploding and is deleted, the next frame still enters `updateEnemies2` (`enemies.py:427-428`) and computes `tempangSpeed = tempSpeed / len(enemies_collection.childs)` (`1.4 / 0`). Affects `N = 7` (1/3 chance) and any `N >= 7` ending on an Enemy 2 wave. **Recorded as `DEV-1` (mandatory guard in I3).**
4. **Pause does not pause end-screen animations (`space-war.py:127-132`, `gameover.py:169-170, 189`):** `updateGameOverAnim` and `updateWinAnim` execute outside `if not controller.isPaused:` and pass `isPaused = False` to `Anim_Controller.Update`. Pressing `P` during Defeat or Victory freezes background/ships while grayscale, `YOU DIED`, and `You Win!` keep advancing. **Approved resolution (`DEV-2`, I4):** pause freezes end-screen animations too via the shared `TimeStepper`.
5. **Simultaneous last-enemy kill + player fatal hit resurrection race (`player_object.py:197, 307-310`):** Enemy explosion is 9 frames @ `12 fps` (`~0.75 s`), whereas player explosion is 10 frames @ `9 fps` (`~1.11 s`). If the last enemy begins exploding before or on the same frame the player takes their 3rd hit, `enemiesAmount` reaches `0` before `player.isDead` becomes `True`. `updatePlayer` then jumps to the `else:` victory branch, overrides `"explode"` with `"fast"`, and flies the 0-heart ship to Victory. **Approved resolution (`DEV-3`, I4):** once `player.isExploding` is `true`, Defeat is locked in and cannot be overridden by Victory.
6. **Horizontal key priority asymmetry (`player_object.py:231-235`):** `W` and `S` are independent `if` blocks (cancel when both held), whereas `D` and `A` use `if right ... elif left` (`D` overrides `A`). **Approved resolution (`DEV-4`, I2):** symmetric opposite-key cancellation on both axes (matching DEGU `025`).
7. **Per-frame OpenGL shader recompilation & leak (`gameover.py:106, 165, 168`) and 295 full-sheet texture uploads (`animation.py:159-171`):** Replaced by DEGU `024` uniform grayscale and DEGU `021` single-upload atlas regions (`DEV-5`).
8. **Hitboxes stay visible on exploding/dead entities (`game_object.py:210-232`, `player_object.py:305`):** `drawCollisionShapes` checks `len(node.childs) == 2` without checking `canCollide`, so exploding enemies/bullets and even the disappeared dead player still show green circles when `Tab` is enabled. **Approved resolution (`DEV-6`, I3):** draw only active colliders (`canCollide === true`).
9. **Last Enemy 0 safe-lane behavior (`enemies.py:449-450`):** When `len == 1`, `BULLET0_SAVED_INDEX` alternates `0 ↔ 1` every `2 s`, making the final Enemy 0 pause fire for `2 s` and fire for `2 s`. If `len` drops mid-cycle while `BULLET0_SAVED_INDEX >= len`, all remaining Enemy 0s fire until the next `2 s` tick. (Preserved under `PARITY`.)
10. **Enemy 2 spawn-frame vertical mirror (`enemies.py:351` vs `701`):** `addEnemies2` uses `+sin(theta)` while `updateEnemies2` uses `-sin(theta)` (hidden off-screen at `y = 1.5`).
11. **Declared-but-uninvoked symbols:** `Animation.canRewind` (always `False`), `Anim_Controller.rotation` (never applied), `bulletObject.fromEnemy` (never read), `gameover.py` `global MAIN_NODE` (never assigned), plus unused helpers in `basic_shapes.py` (11 `create*`), `easy_shaders.py` (5 shader classes + `textureSimpleSetup`), `scene_graph.py` (4 functions), and `transformations.py` (8 3D/shear/projection functions).

### 6.2 Global & Stateful Fields That Must Reset on Restart

Because the original runs `setup()` once and never restarts, the port must encapsulate and reset every piece of state below on Restart (`ENH-1`, I4):

- **Controller / input:** held directional/fire states, `isPaused = false`, `collisionShapeView` (confirm whether reset to `false`), touch channel neutralized (`resetTouches()`).
- **Clock:** `TimeStepper.reset()`, `TimeStepper.setPaused(false)`, host `previousTimestamp = null`.
- **Background:** `Nebulae` (3 fresh), `Stars` (12 fresh rows), `Planets` (5 fresh). (Registered GPU `SpriteImageId` handles stay loaded and are **not** re-uploaded!)
- **Player & HUD:** `position = (0, -0.5)`, `velocity = (0, 0)`, `health = 3`, `hearts = 3`, `isHurted = false`, `isExploding = false`, `isDead = false`, `canCollide = true`, `time_counter = 0`, `time_counter2 = 1.4`, `anim = "slow"`, `player_bullet_counter = 0`, `Player_Bullets = []`.
- **Enemies:** `CURRENT_ENEMY`, `ENEMIES_LEFT = N` (then initial wave spawned), `BULLET0_SAVED_INDEX = 0`, `BULLET0_SAVED_INCREASE = 1`, `BULLET0_GO_FORWARD = true`, `enemies.time_counter = 0`, `enemy2_center = (0, 0)`, `enemy2_canInteract = false`, `enemy_counter = 0`, `bullet_counter = 0`, `Enemies = []`, `Enemy_Bullets = []`.
- **Endgames & rendering:** `grayscale = 0`, `gameover.scale = 0`, `BACKGROUND_ANIM` / `LETTERS_ANIM` / `WIN_ANIM` reset to frame `0` (`isFinished = false`), collider overlay list cleared when hidden.

---

## 7. DEGU `@degu-gfx/core@0.1.0-rc.1` Contract Mapping and Gap Analysis

Audited against DEGU commit [`1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7`](https://github.com/sebastianolmos/degu/tree/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7) (`docs/planning/consumers.md`, `docs/planning/roadmap.md` row `026`, `docs/api/contract.md`, `docs/api/textures.md`, `docs/api/examples.md`, `docs/architecture/web.md`, TS demos `010`, `011`, `013`, `015`, `016`, `021`, `022`, `023`, `024`, `025`, and host examples `demos/rust/web/canvas-host.mjs`, `canvas-input.mjs`, `lessons/concurrent-touches.mjs`) and installed `node_modules/@degu-gfx/core/dist/*.d.ts`.

### 7.1 Public SDK Export Mapping

| Planned Space War Feature | Public `@degu-gfx/core` API | DEGU Reference Demo | Status |
| --- | --- | --- | --- |
| WebGPU canvas mount, clear `[0,0,0,1]`, resize, dispose, errors | `createView`, `DeguError`, `setClearColor`, `resize`, `drawableSize`, `draw`, `dispose` | `001` | Available (partially wired in probe) |
| Logical `600×900` framing + clipping | `createCamera2d([600, 900])`, `camera.frame()`, `frame.worldToClip`, `frame.clipRect`, `setSceneClip`, `frame.dispose()` | [`011`](https://github.com/sebastianolmos/degu/blob/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7/demos/typescript/src/scenes/orthographic-view.ts) | Available |
| 7 single-upload atlases, nearest sampling, UV subrects, alpha blend | `registerSpriteImage`, `releaseSpriteImage`, `Sprite2d` (`region?: PixelRect`, `filter: "nearest"`, `alpha: "blend"`, `tint`, `flipX`) | [`015`](https://github.com/sebastianolmos/degu/blob/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7/demos/typescript/src/scenes/sprites-and-alpha.ts), [`021`](https://github.com/sebastianolmos/degu/blob/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7/demos/typescript/src/scenes/atlas-playback.ts) | Available |
| Parallax layer ordering + HUD | Ordered draws in `setSprites` / `setSpriteGroups` | [`022`](https://github.com/sebastianolmos/degu/blob/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7/demos/typescript/src/scenes/scrolling-layers.ts) | Available |
| Fixed 60 Hz simulation + pause + interruption reset | `createTimeStepper`, `setMode("fixed")`, `setPaused`, `reset`, `advance` (100 ms clamp) | [`013`](https://github.com/sebastianolmos/degu/blob/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7/demos/typescript/src/scenes/independent-clocks.ts) | Available |
| Keyboard + focus recovery + independent multitouch channel | `createInput` (`TouchInput`), `push`, `read`, `pushTouch`, `readTouches`, `resetPointer`, `resetTouches`, `canvasPosition` | [`010`](https://github.com/sebastianolmos/degu/blob/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7/demos/typescript/src/scenes/input-recovery.ts), [`025`](https://github.com/sebastianolmos/degu/blob/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7/demos/typescript/src/scenes/concurrent-touches.ts) | Available |
| Translucent green circular hitboxes | `setColliderOverlays2d(worldToClip, overlays)` (`shape: "circle"`, linear RGBA `[0, 1, 0, 0.4]`, max 256) | [`023`](https://github.com/sebastianolmos/degu/blob/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7/demos/typescript/src/scenes/collision-circles.ts) | Available |
| World+HUD progressive grayscale + colored end banner | `setSpriteGroups([{ draws: worldAndHud, grayscale }, { draws: banner, grayscale: 0 }])` | [`024`](https://github.com/sebastianolmos/degu/blob/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7/demos/typescript/src/scenes/grayscale-transition.ts) | Available |
| Toggleable touch joystick + Fire button | `setVirtualGamepad(config \| null)`, `setVirtualGamepadVisible(bool)`, `updateVirtualGamepad(changes)` | [`025`](https://github.com/sebastianolmos/degu/blob/1d209970ce19ec1402ea7ca8bf137fc8fbe7a1b7/demos/typescript/src/scenes/concurrent-touches.ts) | Available |

### 7.2 Non-Blocking Gaps, Host Responsibilities, and Minimal Cases

**No blocking SDK gap exists in `@degu-gfx/core@0.1.0-rc.1`.** However, six contract boundaries and demo-only helpers must be respected without modifying DEGU or importing demo files:

| # | Boundary / Missing Capability | Minimal Case | Impact & Port Handling |
| --- | --- | --- | --- |
| 1 | **Browser host lifecycle and pointer/touch binding are NOT SDK exports** (`demos/rust/web/canvas-host.mjs`, `canvas-input.mjs`, `lessons/concurrent-touches.mjs` are gallery-internal). | Mounting Space War in `apps/space-war` requires binding `keydown`/`keyup`, `pointerdown`/`move`/`up`/`cancel`/`lostpointercapture`/`leave`/`out`, `focus`/`blur`, `visibilitychange`, `scroll`, `matchMedia` DPR changes, `ResizeObserver`, `pagehide`/`pageshow`, and `data-gamepad-visible` -> `touch-action: none`. | **Low.** Implement a clean, self-contained host adapter inside `apps/space-war/src/` modeled after DEGU's documented web contract, never importing from `degu/demos/`. |
| 2 | **`SceneTree2d` (`016`) has fixed parent links (`addNode` only, no `removeNode`).** | Spawning/destroying hundreds of bullets, recycled stars, and enemy waves across restarts in one `SceneTree2d` would accumulate unreachable nodes until `SCENE_ID_EXHAUSTED`. | **Low.** Follow DEGU `021`/`022`/`024` TS demos: compose `Transform2d` directly in TypeScript for dynamic entity pools; no `SceneTree2d` needed for transient pools. |
| 3 | **Linear RGB grayscale (`sprite.wgsl`, `024`) vs. original sRGB-space grayscale (`gameover.py:98-103`).** | Pure red `(1, 0, 0)` averages to linear `0.333` -> sRGB `~0.61` in DEGU vs sRGB `0.333` in original GLSL. Similarly, DEGU `015` premultiplies alpha in linear light vs original straight sRGB blending. | **Low (visual tolerance).** Keep DEGU's physically linear pipeline (mandated by `consumers.md` step 026); document exact perceptual/channel tolerance in [verification.md](./verification.md). |
| 4 | **`ColliderOverlay2d` draws 64-sided disks (vs. 10-sided decagons) and caps at 256 entries.** | Submitting >256 overlays throws `INVALID_COLLIDER_OVERLAY_2D`. Space War peaks around ~40–50 colliders (`1 player + 7 enemies + <=6 player bullets + <=30 enemy bullets`). | **Negligible.** 64-sided circles match physical circle collision better than 10-sided decagons; clamp/guard overlay list at 256 defensively. |
| 5 | **`VirtualGamepad` exposes only 1 joystick + 1 action button.** | Mobile players also need Pause, Restart, Hitboxes toggle, and Enemy-count (`N`) controls. | **Low.** Render Pause, Restart, Hitboxes, `N` selector (`N=3`), Touch-toggle, and Fullscreen as accessible localized HTML DOM controls (never egui `ControlPanel`, keeping `?lang=es|en` and mobile accessibility native). |
| 6 | **HUD hearts vs. bottom-left joystick overlap risk.** | Hearts sit at logical top-left `(30..120, 855)` on `600×900`; a bottom-left joystick at `y ≈ 810` could cover them. | **Approved (I5 layout):** Place the joystick slightly above the hearts (`y ≈ 730–760` on the `600×900` board) with a translucent palette so all 3 hearts at `y ≈ 855` remain continuously legible. |

---

## 8. Feature Classification Matrix (`PARITY` / `CORRECTION` / `ENHANCEMENT` / Recorded Deviations)

### 8.1 Core Classification Matrix

| ID | Category | Feature / Requirement | Original Evidence | Verification IDs | Target Increment |
| --- | --- | --- | --- | --- | --- |
| `PAR-01` | **PARITY** | `600×900` logical viewport (`2:3`), pure black playfield clear, uniform framing | `space-war.py:16-17, 172` | `SW-I1-01` | `I1` |
| `PAR-02` | **PARITY** | 7 untouched sprite sheets, exact `createFrames` regions, nearest filtering, alpha blending | `animation.py:181-218`, `code/Sprites/*` | `SW-I1-02` | `I1` |
| `PAR-03` | **PARITY** | 3 procedural vertical parallax layers (Nebulae 3, Stars 12 rows, Planets 5), 1:2:4 speed ratio, nebulae `uniformScale` | `game_object.py:18-40, 76-182, 254-360` | `SW-I1-03` | `I1` |
| `PAR-04` | **PARITY** | Keyboard controls (`WASD`, held `Space`, `P`, `Tab`), player physics/bounds, `slow`/`fast` anims, `0.4 s` bullet reload | `space-war.py:33-75`, `player_object.py:18-26, 193-273, 323-347` | `SW-I2-02`, `SW-I2-03`, `SW-I2-05` | `I2` |
| `PAR-05` | **PARITY** | 3-life bottom-left blue hearts HUD above world layers; rightmost heart removed per hit | `player_object.py:30-33, 169-189, 288` | `SW-I2-04`, `SW-I3-09` | `I2`, `I3` |
| `PAR-06` | **PARITY** | 3 enemy archetypes (red diagonal volley + safe lane, orange rectangle, pink accelerating ellipse), enemy bullets & explosions, `N` enemies | `enemies.py:15-61, 143-765` | `SW-I3-01`, `SW-I3-04`, `SW-I3-06`, `SW-I3-07`, `SW-I3-08` | `I3` |
| `PAR-07` | **PARITY** | Aspect-corrected circle-circle collisions, `1.5 s` invulnerability (`hurt`), no body-to-body damage, green `alpha=0.4` hitboxes (`Tab`), layer order | `collisions.py:20-122`, `space-war.py:102-109, 134-139` | `SW-I3-09`, `SW-I3-10` | `I3` |
| `PAR-08` | **PARITY** | Defeat sequence: 10-frame player explosion -> `isDead`, enemies flee down, `1 s` grayscale over world+HUD, colored 10-frame/growing `YOU DIED` panel | `player_object.py:296-305`, `enemies.py:430-440`, `gameover.py:140-186` | `SW-I4-01` | `I4` |
| `PAR-09` | **PARITY** | Victory sequence: all `N` enemies destroyed + exploded -> player `"fast"` upward exit + 22-frame `You Win!` panel (plus end-to-end original comparison) | `space-war.py:115, 130-132`, `player_object.py:307-320`, `gameover.py:155-159, 188-189` | `SW-I4-02`, `SW-I5-06` | `I4`, `I5` |
| `COR-01` | **CORRECTION** | Prevent wave excess when 6 enemies remain — both initial `N = 6` and mid-run waves leaving 6 (`ENEMIES_LEFT` never becomes `-1`; total spawned == `N`) | Bug in `enemies.py:182-203, 400-420` | `SW-I3-02`, `SW-I3-03` | `I3` |
| `COR-02` | **CORRECTION** | Preserve left movement when releasing `P` | Bug in `space-war.py:39-40` | `SW-I2-06` | `I2` |
| `COR-03` | **CORRECTION** | Normalize simulation to fixed `60 Hz` using DEGU `TimeStepper` (`"fixed"` mode), eliminating 60/120/144 Hz drift from original variable accumulated-delta loop | Variable delta + per-tick physics in `space-war.py:185-200`, `player_object.py:220-254` | `SW-I2-01` | `I2` |
| `ENH-01` | **ENHANCEMENT** | Full in-page Restart without page reload (resets all gameplay/global/endgame/clock state) | Not present in original (`space-war.py:179`) | `SW-I4-04` | `I4` |
| `ENH-02` | **ENHANCEMENT** | Web-configurable enemy count `N` (`N >= 1`) with quick-access preset for `N = 3` | CLI-only `sys.argv[1]` (`space-war.py:144`) | `SW-I3-11` | `I3` |
| `ENH-03` | **ENHANCEMENT** | Optional toggleable/hideable touch controls (`VirtualGamepad`, DEGU 025): simultaneous joystick + Fire, independent pointer cancel, keyboard stays active when hidden | Desktop-only original | `SW-I5-01`, `SW-I5-02` | `I5` |
| `ENH-04` | **ENHANCEMENT** | Mobile-accessible Pause, Restart, and Hitboxes buttons; narrow/phone viewport adaptation | Desktop-only original | `SW-I5-03` | `I5` |
| `ENH-05` | **ENHANCEMENT** | Focus recovery & automatic pause on visibility/blur/`pagehide`; zero background simulation advance | No focus/visibility pause in original | `SW-I2-07` | `I2` |
| `ENH-06` | **ENHANCEMENT** | `Tab` toggles hitboxes only during active focused gameplay without keyboard trap, paired with `Esc` keyboard exit and equivalent DOM button | Raw GLFW `KEY_TAB` (`space-war.py:73-75`) | `SW-I2-08`, `SW-I3-10` | `I2`, `I3` |
| `ENH-07` | **ENHANCEMENT** | Embed mode (`?embed=1`), fullscreen toggle with fallback feedback, `?lang=es\|en` UI, actionable WebGPU-missing diagnostics | Web platform contract ([architecture.md](../../../docs/architecture.md)) | `SW-I1-04`, `SW-I5-04`, `SW-I5-05` | `I1`, `I5` |

### 8.2 Additional Recorded Deviations (Ratified Design Decisions)

Every deviation discovered beyond `COR-01`–`COR-03` was recorded separately before adoption and **explicitly ratified by the project owner** prior to `I1`:

| ID | Discovery | Original Behavior | Approved Port Behavior | Status |
| --- | --- | --- | --- | --- |
| `DEV-1` | **Enemy 2 `ZeroDivisionError` on final wave** (`enemies.py:679`) | Crashes Python (`1.4 / 0`) on frame after defeating a final Enemy 2 wave (`N = 7` etc.). | **I3:** Guard `enemies.length === 0` before computing `1.4 / k` (skip active Enemy 2 update when wave is empty). | Approved (`SW-I3-05`) |
| `DEV-2` | **Pause vs. end-screen animations** (`space-war.py:127-132`, `gameover.py:169-170, 189`) | Pressing `P` freezes background/ships but **does not** pause grayscale, `YOU DIED`, or `You Win!`. | **I4:** Pause freezes end-screen grayscale, `YOU DIED`, and `You Win!` animations together with the world via the shared `TimeStepper`. | Approved (`SW-I4-03`) |
| `DEV-3` | **Simultaneous last-enemy kill + player fatal hit** (`player_object.py:197, 307`) | Dying 0-heart player resurrects and wins if last enemy finishes its shorter 9-frame explosion first. | **I4:** Once `player.isExploding === true` (`health === 0`), Defeat is locked in; finishing the last enemy explosion cannot trigger Victory or cancel the player explosion. | Approved (`SW-I4-03`) |
| `DEV-4` | **Horizontal `D` over `A` priority** (`player_object.py:231-235`) | Holding `A+D` moves right (`if right ... elif left`), unlike `W+S` which cancel. | **I2:** Cancel opposite directional keys symmetrically on both axes (`A+D -> 0`, `W+S -> 0`, matching DEGU `025`). | Approved (`SW-I2-02`) |
| `DEV-5` | **GPU resource hygiene & linear color space** (`animation.py:159`, `gameover.py:106, 168`) | 295 texture uploads, per-frame GLSL shader recompile, sRGB-space grayscale/blending. | **I1 / I4:** 7 single-upload textures (`021`) + `setSpriteGroups` linear-RGB grayscale (`024`). Documented in tolerances. | Approved by DEGU contract (`SW-I1-02`, `SW-I4-01`) |
| `DEV-6` | **Ghost hitboxes on exploding/dead entities** (`game_object.py:210-232`) | Exploding enemies/bullets and disappeared dead player still render green hitboxes when `Tab` is on. | **I3:** Render hitbox overlays only for active collidable entities (`canCollide === true`), omitting exploding actors/bullets and the dead player. | Approved (`SW-I3-10`) |
| `DEV-7` | **Wave rule at remaining `6` & Web `N` bounds/default** (`enemies.py:182, 400`, `space-war.py:144`) | `ENEMIES_LEFT == 6` can spawn 7 Enemy 2s (`-1`); raw `int(sys.argv[1])` has no default or `N >= 1` guard. | **I3:** When `remaining === 6`, filter eligible wave archetypes to those that fit (`{Enemy 0 (5), Enemy 1 (6)}`, preserving canonical formation sizes and excluding Enemy 2). Web `N` validates integers in `1..99`, defaults to `15`, and provides a quick `N = 3` preset. | Approved (`SW-I3-02`, `SW-I3-03`, `SW-I3-11`) |
| `DEV-8` | **Animation timer strict `>` at exact 60 Hz** (`animation.py:98, 122`) | Strict `time_counter > 1/fps` + reset to `0` delays 12 fps (`5/60 == 1/12`) to 6 ticks (`10 fps`) if `dt` is exact `1/60`. | **I1 / I2:** Use a remainder-preserving frame-position accumulator (`>=`, matching DEGU `021`) so `12 fps`, `9 fps`, and `2..8 fps` run at their exact authored cadences at `60 Hz`. | Approved (`SW-I1-03`, `SW-I2-02`) |
| `DEV-9` | **Virtual joystick clearance above bottom-left hearts** (`player_object.py:31-32`) | Desktop-only original places 3 hearts at logical top-left `(30..120, 855)` on `600×900`. | **I5:** Position the virtual joystick slightly higher (`y ≈ 730–760` on the `600×900` board) with a translucent palette so all 3 hearts at `y ≈ 855` remain visible. | Approved (`SW-I5-01`, `SW-I5-03`) |
