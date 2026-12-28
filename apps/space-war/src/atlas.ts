import { DeguError, type PixelRect, type SpriteImageId } from "@degu-gfx/core";
import { resolveAssetUrl } from "./config.ts";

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

export interface EnemyAtlasClips {
  readonly flying: AtlasClip;
  readonly explode: AtlasClip;
  readonly bullet: AtlasClip;
  readonly bulletExplode: AtlasClip;
}

export interface SpriteAtlasClips {
  readonly nebulae: AtlasClip;
  readonly starStyles: readonly AtlasClip[];
  readonly planets: AtlasClip;
  readonly playerFast: AtlasClip;
  readonly playerSlow: AtlasClip;
  readonly playerHurt: AtlasClip;
  readonly playerExplode: AtlasClip;
  readonly playerBullet: AtlasClip;
  readonly heart: AtlasClip;
  readonly enemy0: EnemyAtlasClips;
  readonly enemy1: EnemyAtlasClips;
  readonly enemy2: EnemyAtlasClips;
  readonly gameOverBackdrop: AtlasClip;
  readonly gameOverLetters: AtlasClip;
  readonly winAppear: AtlasClip;
}

export type SheetBytesMap = Readonly<Record<SheetKey, Uint8Array>>;
export type SpriteImageMap = Readonly<Record<SheetKey, SpriteImageId>>;

export interface SpriteRegistryTarget {
  registerSpriteImage(bytes: Uint8Array): SpriteImageId;
  releaseSpriteImage(image: SpriteImageId): void;
}

export const SHEET_SPECS: readonly SheetSpec[] = [
  { key: "nebulae", filename: "BG_nebulae_sheet.png", width: 1840, height: 460 },
  { key: "stars", filename: "stars_sheet.png", width: 110, height: 176 },
  { key: "planets", filename: "planets_sheet.png", width: 256, height: 192 },
  { key: "player", filename: "playerSheet.png", width: 896, height: 384 },
  { key: "enemies", filename: "enemies_sheet.png", width: 576, height: 768 },
  { key: "gameover", filename: "gameover_sheet.png", width: 512, height: 760 },
  { key: "win", filename: "win_sheet.png", width: 1408, height: 384 },
] as const;

function gridFrames(
  cellWidth: number,
  cellHeight: number,
  rows: number,
  cols: number,
  initCol: number,
  initRow: number,
): readonly PixelRect[] {
  const frames: PixelRect[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      frames.push({
        origin: [(initCol + c) * cellWidth, (initRow + r) * cellHeight],
        size: [cellWidth, cellHeight],
      });
    }
  }
  return frames;
}

function makeClip(
  sheet: SheetKey,
  cellWidth: number,
  cellHeight: number,
  rows: number,
  cols: number,
  initCol: number,
  initRow: number,
  fps: number,
  loop: boolean,
): AtlasClip {
  return {
    sheet,
    frames: gridFrames(cellWidth, cellHeight, rows, cols, initCol, initRow),
    fps,
    loop,
  };
}

function makeEnemyClips(baseRow: number): EnemyAtlasClips {
  return {
    flying: makeClip("enemies", 64, 64, 1, 4, 0, baseRow, 12, true),
    explode: makeClip("enemies", 64, 64, 1, 9, 0, baseRow + 1, 12, false),
    bullet: makeClip("enemies", 64, 64, 1, 1, 0, baseRow + 2, 1, true),
    bulletExplode: makeClip("enemies", 64, 64, 1, 6, 0, baseRow + 3, 12, false),
  };
}

export const ATLAS_CLIPS: SpriteAtlasClips = {
  nebulae: makeClip("nebulae", 460, 460, 1, 3, 0, 0, 0, false),
  starStyles: Array.from({ length: 16 }, (_, styleIndex) =>
    makeClip("stars", 11, 11, 1, 10, 0, styleIndex, 2, true),
  ),
  planets: makeClip("planets", 64, 64, 3, 4, 0, 0, 0, false),
  playerFast: makeClip("player", 128, 128, 1, 2, 0, 0, 12, true),
  playerSlow: makeClip("player", 128, 128, 1, 2, 0, 1, 12, true),
  playerHurt: makeClip("player", 128, 128, 1, 2, 2, 2, 12, true),
  playerExplode: makeClip("player", 128, 128, 2, 5, 2, 0, 9, false),
  playerBullet: makeClip("player", 128, 128, 1, 1, 0, 2, 0, false),
  heart: makeClip("player", 128, 128, 1, 1, 1, 2, 0, false),
  enemy0: makeEnemyClips(0),
  enemy1: makeEnemyClips(4),
  enemy2: makeEnemyClips(8),
  gameOverBackdrop: makeClip("gameover", 256, 76, 10, 1, 0, 0, 9, false),
  gameOverLetters: makeClip("gameover", 256, 76, 10, 1, 1, 0, 9, false),
  winAppear: makeClip("win", 128, 192, 2, 11, 0, 0, 12, false),
};

export function listAllAtlasClips(): readonly AtlasClip[] {
  return [
    ATLAS_CLIPS.nebulae,
    ...ATLAS_CLIPS.starStyles,
    ATLAS_CLIPS.planets,
    ATLAS_CLIPS.playerFast,
    ATLAS_CLIPS.playerSlow,
    ATLAS_CLIPS.playerHurt,
    ATLAS_CLIPS.playerExplode,
    ATLAS_CLIPS.playerBullet,
    ATLAS_CLIPS.heart,
    ATLAS_CLIPS.enemy0.flying,
    ATLAS_CLIPS.enemy0.explode,
    ATLAS_CLIPS.enemy0.bullet,
    ATLAS_CLIPS.enemy0.bulletExplode,
    ATLAS_CLIPS.enemy1.flying,
    ATLAS_CLIPS.enemy1.explode,
    ATLAS_CLIPS.enemy1.bullet,
    ATLAS_CLIPS.enemy1.bulletExplode,
    ATLAS_CLIPS.enemy2.flying,
    ATLAS_CLIPS.enemy2.explode,
    ATLAS_CLIPS.enemy2.bullet,
    ATLAS_CLIPS.enemy2.bulletExplode,
    ATLAS_CLIPS.gameOverBackdrop,
    ATLAS_CLIPS.gameOverLetters,
    ATLAS_CLIPS.winAppear,
  ];
}

export function getSheetSpec(key: SheetKey): SheetSpec {
  const spec = SHEET_SPECS.find((entry) => entry.key === key);
  if (!spec) {
    throw new Error(`Unknown sprite sheet key: ${key}`);
  }
  return spec;
}

function isAbortError(cause: unknown): boolean {
  return cause instanceof Error && cause.name === "AbortError";
}

export async function loadSpriteSheetBytes(
  signal: AbortSignal,
  fetchFn: typeof fetch = fetch,
  baseUrl?: string,
): Promise<SheetBytesMap> {
  if (signal.aborted) {
    signal.throwIfAborted();
  }

  const linked = new AbortController();
  const onAbort = () => linked.abort(signal.reason);
  signal.addEventListener("abort", onAbort, { once: true });

  try {
    const entries = await Promise.all(
      SHEET_SPECS.map(async (spec): Promise<readonly [SheetKey, Uint8Array]> => {
        const url = resolveAssetUrl(`sprites/${spec.filename}`, baseUrl);
        let response: Response;
        try {
          response = await fetchFn(url, { signal: linked.signal });
        } catch (cause) {
          if (signal.aborted || linked.signal.aborted || isAbortError(cause)) {
            throw cause;
          }
          throw new DeguError("TEXTURE_LOAD_FAILED", `Network error loading ${spec.filename}`, {
            cause,
          });
        }
        if (!response.ok) {
          throw new DeguError(
            "TEXTURE_LOAD_FAILED",
            `HTTP ${response.status} loading ${spec.filename}`,
          );
        }
        let buffer: ArrayBuffer;
        try {
          buffer = await response.arrayBuffer();
        } catch (cause) {
          if (signal.aborted || linked.signal.aborted || isAbortError(cause)) {
            throw cause;
          }
          throw new DeguError("TEXTURE_LOAD_FAILED", `Failed reading bytes for ${spec.filename}`, {
            cause,
          });
        }
        linked.signal.throwIfAborted();
        return [spec.key, new Uint8Array(buffer)] as const;
      }),
    );

    linked.signal.throwIfAborted();
    return Object.fromEntries(entries) as SheetBytesMap;
  } catch (cause) {
    linked.abort(cause);
    throw cause;
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

export function registerSpriteAtlas(
  view: SpriteRegistryTarget,
  bytesMap: SheetBytesMap,
): SpriteImageMap {
  const registered: Partial<Record<SheetKey, SpriteImageId>> = {};
  const registeredIds: SpriteImageId[] = [];
  try {
    for (const spec of SHEET_SPECS) {
      const id = view.registerSpriteImage(bytesMap[spec.key]);
      registered[spec.key] = id;
      registeredIds.push(id);
    }
    return registered as SpriteImageMap;
  } catch (cause) {
    for (const id of registeredIds) {
      try {
        view.releaseSpriteImage(id);
      } catch {
        // Best-effort rollback for already registered sheets.
      }
    }
    throw cause;
  }
}

export function releaseSpriteAtlas(
  view: SpriteRegistryTarget,
  images: SpriteImageMap,
): void {
  for (const spec of SHEET_SPECS) {
    try {
      view.releaseSpriteImage(images[spec.key]);
    } catch {
      // Idempotent teardown; view.dispose() releases remaining resources.
    }
  }
}
