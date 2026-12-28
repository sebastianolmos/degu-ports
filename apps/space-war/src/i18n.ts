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
  readonly enterFullscreen: string;
  readonly exitFullscreen: string;
  readonly fullscreenUnavailable: string;
  readonly fullscreenFailed: string;
  readonly statusLabel: string;
  readonly statusIdle: string;
  readonly statusInitializing: string;
  readonly statusReady: string;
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
  readonly errorGenericTitle: string;
  readonly errorGenericBody: string;
}

const EN: Messages = {
  htmlTitle: "Space War — WebGPU Integration Probe",
  heading: "Space War",
  subtitle: "WebGPU + DEGU integration probe (no gameplay yet).",
  backToPorts: "All ports",
  projectLink: "Original project",
  languageLabel: "Language",
  initButton: "Initialize WebGPU",
  retryButton: "Retry",
  disposeButton: "Dispose view",
  enterFullscreen: "Fullscreen",
  exitFullscreen: "Exit fullscreen",
  fullscreenUnavailable: "Fullscreen is not available in this context.",
  fullscreenFailed: "Could not enter fullscreen mode.",
  statusLabel: "Status",
  statusIdle: "Idle (waiting for explicit init)",
  statusInitializing: "Initializing WebGPU view...",
  statusReady: "Ready",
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
  errorGenericTitle: "View initialization failed",
  errorGenericBody: "An unexpected error occurred while controlling the WebGPU view.",
};

const ES: Messages = {
  htmlTitle: "Space War — Prueba de integración WebGPU",
  heading: "Space War",
  subtitle: "Prueba de integración WebGPU + DEGU (sin jugabilidad todavía).",
  backToPorts: "Todos los ports",
  projectLink: "Proyecto original",
  languageLabel: "Idioma",
  initButton: "Inicializar WebGPU",
  retryButton: "Reintentar",
  disposeButton: "Liberar vista",
  enterFullscreen: "Pantalla completa",
  exitFullscreen: "Salir de pantalla completa",
  fullscreenUnavailable: "Pantalla completa no está disponible en este contexto.",
  fullscreenFailed: "No se pudo activar pantalla completa.",
  statusLabel: "Estado",
  statusIdle: "Inactivo (esperando inicialización explícita)",
  statusInitializing: "Inicializando vista WebGPU...",
  statusReady: "Lista",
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
