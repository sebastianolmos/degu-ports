import type { Locale } from "./config.ts";

export interface Messages {
  readonly htmlTitle: string;
  readonly heading: string;
  readonly subtitle: string;
  readonly backToPorts: string;
  readonly projectLink: string;
  readonly languageLabel: string;
  readonly initButton: string;
  readonly retryButton: string;
  readonly disposeButton: string;
  readonly pauseButton: string;
  readonly resumeButton: string;
  readonly hitboxesButton: string;
  readonly hitboxesOn: string;
  readonly hitboxesOff: string;
  readonly hitboxesLabel: string;
  readonly enemyCountLabel: string;
  readonly enemyPresetThree: string;
  readonly enemyCountInvalid: string;
  readonly enemyCountNextRun: string;
  readonly enemiesRemainingLabel: string;
  readonly heartsLabel: string;
  readonly pausedTitle: string;
  readonly pausedManualBody: string;
  readonly pausedBlurBody: string;
  readonly pausedHiddenBody: string;
  readonly defeatTitle: string;
  readonly defeatBody: string;
  readonly victoryTitle: string;
  readonly victoryBody: string;
  readonly controlsHint: string;
  readonly enterFullscreen: string;
  readonly exitFullscreen: string;
  readonly fullscreenUnavailable: string;
  readonly fullscreenFailed: string;
  readonly statusLabel: string;
  readonly statusIdle: string;
  readonly statusInitializing: string;
  readonly statusReady: string;
  readonly statusPaused: string;
  readonly statusDefeat: string;
  readonly statusVictory: string;
  readonly statusSuspended: string;
  readonly statusDisposed: string;
  readonly statusError: string;
  readonly viewportLabel: string;
  readonly drawableLabel: string;
  readonly cssSizeLabel: string;
  readonly modeLabel: string;
  readonly modeEmbed: string;
  readonly modeStandalone: string;
  readonly probeNote: string;
  readonly errorCodeLabel: string;
  readonly errorGpuUnavailableTitle: string;
  readonly errorGpuUnavailableBody: string;
  readonly errorGpuUnavailableSteps: readonly string[];
  readonly errorDeviceLostTitle: string;
  readonly errorDeviceLostBody: string;
  readonly errorSurfaceTitle: string;
  readonly errorSurfaceBody: string;
  readonly errorTextureLoadTitle: string;
  readonly errorTextureLoadBody: string;
  readonly errorInvalidTextureTitle: string;
  readonly errorInvalidTextureBody: string;
  readonly errorGenericTitle: string;
  readonly errorGenericBody: string;
}

const EN: Messages = {
  htmlTitle: "Space War — WebGPU Port",
  heading: "Space War",
  subtitle: "Enemy waves, projectiles, collisions, damage, and hitboxes (I3 — interim end state).",
  backToPorts: "All ports",
  projectLink: "Original project",
  languageLabel: "Language",
  initButton: "Initialize WebGPU",
  retryButton: "Retry",
  disposeButton: "Dispose view",
  pauseButton: "Pause",
  resumeButton: "Resume",
  hitboxesButton: "Hitboxes",
  hitboxesOn: "On",
  hitboxesOff: "Off",
  hitboxesLabel: "Hitboxes",
  enemyCountLabel: "Enemies (N, 1–99)",
  enemyPresetThree: "N = 3",
  enemyCountInvalid: "Enter an integer between 1 and 99.",
  enemyCountNextRun: "Applies on the next run (dispose and initialize again).",
  enemiesRemainingLabel: "Enemies remaining",
  heartsLabel: "Hearts",
  pausedTitle: "Paused",
  pausedManualBody: "Press P or click Resume to continue flying.",
  pausedBlurBody: "Paused automatically when the canvas lost focus.",
  pausedHiddenBody: "Paused automatically while the tab was hidden.",
  defeatTitle: "Ship destroyed (I3 interim)",
  defeatBody: "All 3 hearts were lost. Dispose the view and initialize again to start a new run.",
  victoryTitle: "All enemies cleared (I3 interim)",
  victoryBody: "Every enemy wave was defeated. Dispose the view and initialize again to play again.",
  controlsHint: "WASD: move · Space: fire · P: pause · Tab: hitboxes · Esc: exit canvas focus",
  enterFullscreen: "Fullscreen",
  exitFullscreen: "Exit fullscreen",
  fullscreenUnavailable: "Fullscreen is not available in this context.",
  fullscreenFailed: "Could not enter fullscreen mode.",
  statusLabel: "Status",
  statusIdle: "Idle (waiting for explicit init)",
  statusInitializing: "Initializing WebGPU view...",
  statusReady: "Ready",
  statusPaused: "Paused",
  statusDefeat: "Defeat (interim)",
  statusVictory: "Victory (interim)",
  statusSuspended: "Suspended (zero drawable size)",
  statusDisposed: "Disposed",
  statusError: "Error",
  viewportLabel: "Logical viewport",
  drawableLabel: "Drawable pixels",
  cssSizeLabel: "Canvas CSS size",
  modeLabel: "Mode",
  modeEmbed: "Embedded",
  modeStandalone: "Standalone",
  probeNote: "Original sprite sheets are bundled under sprites/ and remain untouched.",
  errorCodeLabel: "Error code",
  errorGpuUnavailableTitle: "WebGPU is unavailable",
  errorGpuUnavailableBody: "This browser context could not acquire a WebGPU graphics adapter.",
  errorGpuUnavailableSteps: [
    "Use a current WebGPU-capable browser (Chromium, Edge, Safari or supported Firefox).",
    "Open the page over HTTPS or localhost (play.solmos.dev or local preview).",
    "Check that hardware acceleration is enabled in browser settings.",
  ],
  errorDeviceLostTitle: "Graphics device was lost",
  errorDeviceLostBody: "The GPU context stopped unexpectedly. Retry to mount a fresh view.",
  errorSurfaceTitle: "Canvas surface error",
  errorSurfaceBody: "DEGU could not configure or draw to the WebGPU canvas surface.",
  errorTextureLoadTitle: "Sprite sheets could not be loaded",
  errorTextureLoadBody: "One or more PNG sprite sheets failed to download from sprites/. Check your connection or local server and retry.",
  errorInvalidTextureTitle: "Invalid sprite image data",
  errorInvalidTextureBody: "DEGU could not decode one of the sprite sheets as a valid PNG image. Verify the assets and retry.",
  errorGenericTitle: "View initialization failed",
  errorGenericBody: "An unexpected error occurred while controlling the WebGPU view.",
};

const ES: Messages = {
  htmlTitle: "Space War — Port WebGPU",
  heading: "Space War",
  subtitle: "Oleadas enemigas, proyectiles, colisiones, daño y hitboxes (I3 — fin interino).",
  backToPorts: "Todos los ports",
  projectLink: "Proyecto original",
  languageLabel: "Idioma",
  initButton: "Inicializar WebGPU",
  retryButton: "Reintentar",
  disposeButton: "Liberar vista",
  pauseButton: "Pausar",
  resumeButton: "Reanudar",
  hitboxesButton: "Hitboxes",
  hitboxesOn: "Visibles",
  hitboxesOff: "Ocultas",
  hitboxesLabel: "Hitboxes",
  enemyCountLabel: "Enemigos (N, 1–99)",
  enemyPresetThree: "N = 3",
  enemyCountInvalid: "Ingresa un número entero entre 1 y 99.",
  enemyCountNextRun: "Se aplicará en la próxima partida (libera e inicializa nuevamente).",
  enemiesRemainingLabel: "Enemigos restantes",
  heartsLabel: "Corazones",
  pausedTitle: "En pausa",
  pausedManualBody: "Pulsa P o haz clic en Reanudar para seguir volando.",
  pausedBlurBody: "Pausado automáticamente al perder el foco del canvas.",
  pausedHiddenBody: "Pausado automáticamente mientras la pestaña estuvo oculta.",
  defeatTitle: "Nave destruida (I3 interino)",
  defeatBody: "Se perdieron los 3 corazones. Libera la vista e inicializa nuevamente para otra partida.",
  victoryTitle: "Enemigos eliminados (I3 interino)",
  victoryBody: "Todas las oleadas fueron derrotadas. Libera la vista e inicializa nuevamente para jugar otra vez.",
  controlsHint: "WASD: mover · Espacio: disparar · P: pausar · Tab: hitboxes · Esc: salir del foco",
  enterFullscreen: "Pantalla completa",
  exitFullscreen: "Salir de pantalla completa",
  fullscreenUnavailable: "Pantalla completa no está disponible en este contexto.",
  fullscreenFailed: "No se pudo activar pantalla completa.",
  statusLabel: "Estado",
  statusIdle: "Inactivo (esperando inicialización explícita)",
  statusInitializing: "Inicializando vista WebGPU...",
  statusReady: "Lista",
  statusPaused: "En pausa",
  statusDefeat: "Derrota (interino)",
  statusVictory: "Victoria (interino)",
  statusSuspended: "Suspendida (tamaño de dibujo cero)",
  statusDisposed: "Liberada",
  statusError: "Error",
  viewportLabel: "Vista lógica",
  drawableLabel: "Píxeles dibujables",
  cssSizeLabel: "Tamaño CSS del canvas",
  modeLabel: "Modo",
  modeEmbed: "Incrustado",
  modeStandalone: "Normal",
  probeNote: "Las hojas de sprites originales se incluyen en sprites/ sin modificaciones.",
  errorCodeLabel: "Código de error",
  errorGpuUnavailableTitle: "WebGPU no está disponible",
  errorGpuUnavailableBody: "Este contexto del navegador no pudo obtener un adaptador gráfico WebGPU.",
  errorGpuUnavailableSteps: [
    "Usa un navegador actual compatible con WebGPU (Chromium, Edge, Safari o Firefox compatible).",
    "Abre la página mediante HTTPS o localhost (play.solmos.dev o vista previa local).",
    "Verifica que la aceleración por hardware esté habilitada en la configuración del navegador.",
  ],
  errorDeviceLostTitle: "Se perdió el dispositivo gráfico",
  errorDeviceLostBody: "El contexto GPU se detuvo inesperadamente. Reintenta para montar una nueva vista.",
  errorSurfaceTitle: "Error en la superficie del canvas",
  errorSurfaceBody: "DEGU no pudo configurar ni dibujar en la superficie WebGPU del canvas.",
  errorTextureLoadTitle: "No se pudieron cargar las hojas de sprites",
  errorTextureLoadBody: "Una o más hojas PNG en sprites/ no se pudieron descargar. Revisa la conexión o el servidor local e intenta nuevamente.",
  errorInvalidTextureTitle: "Datos de imagen de sprite inválidos",
  errorInvalidTextureBody: "DEGU no pudo decodificar una de las hojas de sprites como PNG válido. Verifica los archivos e intenta nuevamente.",
  errorGenericTitle: "Falló la inicialización de la vista",
  errorGenericBody: "Ocurrió un error inesperado al controlar la vista WebGPU.",
};

const CATALOG: Readonly<Record<Locale, Messages>> = {
  en: EN,
  es: ES,
};

export function getMessages(locale: Locale): Messages {
  return CATALOG[locale];
}
