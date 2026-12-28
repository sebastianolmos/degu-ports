export type Locale = "es" | "en";

export interface PageOptions {
  readonly embed: boolean;
  readonly lang: Locale;
}

export const LOGICAL_WIDTH = 600;
export const LOGICAL_HEIGHT = 900;
export const PROJECT_URL = "https://github.com/sebastianolmos/space_war";
export const PORTFOLIO_URL = "https://solmos.dev/";
export const CLEAR_COLOR: readonly [number, number, number, number] = [0.015, 0.02, 0.05, 1];

export const SPRITE_SHEETS = [
  "BG_nebulae_sheet.png",
  "enemies_sheet.png",
  "gameover_sheet.png",
  "planets_sheet.png",
  "playerSheet.png",
  "stars_sheet.png",
  "win_sheet.png",
] as const;

export function parsePageOptions(search: string, browserLanguage = "en"): PageOptions {
  const params = new URLSearchParams(search);
  const embed = params.get("embed") === "1";
  const langParam = params.get("lang")?.toLowerCase();
  let lang: Locale;
  if (langParam === "es" || langParam === "en") {
    lang = langParam;
  } else {
    lang = browserLanguage.toLowerCase().startsWith("es") ? "es" : "en";
  }
  return { embed, lang };
}

export function buildModeSearch(options: PageOptions): string {
  const params = new URLSearchParams();
  if (options.embed) {
    params.set("embed", "1");
  }
  params.set("lang", options.lang);
  return `?${params.toString()}`;
}

export function resolveAssetUrl(relativePath: string, baseUrl?: string): string {
  const rawBase = baseUrl ?? import.meta.env?.BASE_URL ?? "./";
  const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
  const normalizedPath = relativePath.replace(/^\/+/, "");
  return `${normalizedBase}${normalizedPath}`;
}
