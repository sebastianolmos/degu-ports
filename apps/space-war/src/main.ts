import { createCamera2d, createView } from "@degu-gfx/core";
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PROJECT_URL,
  buildModeSearch,
  parsePageOptions,
  resolveAssetUrl,
} from "./config.ts";
import { getMessages } from "./i18n.ts";
import { computePhysicalSize } from "./viewport.ts";
import { createSpaceWarController, type ControllerState } from "./view-controller.ts";
import "./style.css";

function requireElement<T extends Element>(parent: ParentNode, selector: string): T {
  const el = parent.querySelector<T>(selector);
  if (!el) throw new Error(`Missing required element: ${selector}`);
  return el;
}

function formatSize(size: readonly [number, number]): string {
  return `${size[0]}×${size[1]}`;
}

function mountApp(): void {
  const root = document.getElementById("app");
  if (!root) throw new Error("Missing #app mount point.");

  const options = parsePageOptions(window.location.search, navigator.language);
  const messages = getMessages(options.lang);

  document.documentElement.lang = options.lang;
  document.title = messages.htmlTitle;

  const shell = document.createElement("div");
  shell.className = options.embed ? "shell shell--embed" : "shell";
  shell.dataset.mode = options.embed ? "embed" : "standalone";
  shell.dataset.lang = options.lang;

  if (!options.embed) {
    const header = document.createElement("header");
    header.className = "topbar";

    const titleWrap = document.createElement("div");
    titleWrap.className = "topbar__title";
    const h1 = document.createElement("h1");
    h1.textContent = messages.heading;
    const sub = document.createElement("p");
    sub.textContent = messages.subtitle;
    titleWrap.append(h1, sub);

    const nav = document.createElement("nav");
    nav.className = "topbar__nav";
    nav.setAttribute("aria-label", messages.heading);

    const backLink = document.createElement("a");
    backLink.href = "../";
    backLink.textContent = messages.backToPorts;

    const projectLink = document.createElement("a");
    projectLink.href = PROJECT_URL;
    projectLink.rel = "noopener noreferrer";
    projectLink.textContent = messages.projectLink;

    const langSwitch = document.createElement("div");
    langSwitch.className = "lang-switch";
    langSwitch.setAttribute("aria-label", messages.languageLabel);

    for (const locale of ["es", "en"] as const) {
      const link = document.createElement("a");
      link.href = buildModeSearch({ embed: false, lang: locale });
      link.textContent = locale.toUpperCase();
      if (locale === options.lang) {
        link.setAttribute("aria-current", "true");
      }
      langSwitch.append(link);
    }

    nav.append(backLink, projectLink, langSwitch);
    header.append(titleWrap, nav);
    shell.append(header);
  }

  const main = document.createElement("main");
  main.className = "workspace";

  const stageWrap = document.createElement("div");
  stageWrap.className = "stage-wrap";

  const stage = document.createElement("div");
  stage.className = "stage";
  stage.dataset.logicalWidth = String(LOGICAL_WIDTH);
  stage.dataset.logicalHeight = String(LOGICAL_HEIGHT);
  stage.dataset.baseUrl = resolveAssetUrl("");

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-label", `${messages.heading} (${LOGICAL_WIDTH}×${LOGICAL_HEIGHT})`);
  stage.append(canvas);

  const overlay = document.createElement("div");
  overlay.className = "overlay";
  stage.append(overlay);

  let fullscreenButton: HTMLButtonElement | undefined;
  let embedFeedback: HTMLDivElement | undefined;
  if (options.embed) {
    const toolbar = document.createElement("div");
    toolbar.className = "embed-toolbar";

    fullscreenButton = document.createElement("button");
    fullscreenButton.type = "button";
    fullscreenButton.className = "compact";
    fullscreenButton.textContent = messages.enterFullscreen;
    toolbar.append(fullscreenButton);
    stage.append(toolbar);

    embedFeedback = document.createElement("div");
    embedFeedback.className = "embed-feedback";
    embedFeedback.hidden = true;
    stage.append(embedFeedback);
  }

  stageWrap.append(stage);
  main.append(stageWrap);

  let initButton: HTMLButtonElement;
  let disposeButton: HTMLButtonElement;
  let statusValue: HTMLElement | undefined;
  let drawableValue: HTMLElement | undefined;
  let cssSizeValue: HTMLElement | undefined;

  if (!options.embed) {
    const panel = document.createElement("aside");
    panel.className = "panel";

    const actions = document.createElement("div");
    actions.className = "actions";

    initButton = document.createElement("button");
    initButton.type = "button";
    initButton.className = "primary";
    initButton.textContent = messages.initButton;

    disposeButton = document.createElement("button");
    disposeButton.type = "button";
    disposeButton.textContent = messages.disposeButton;
    disposeButton.disabled = true;

    actions.append(initButton, disposeButton);

    const metrics = document.createElement("dl");
    metrics.className = "metrics";
    metrics.innerHTML = `
      <div><dt></dt><dd data-metric="status"></dd></div>
      <div><dt></dt><dd data-metric="viewport">${LOGICAL_WIDTH}×${LOGICAL_HEIGHT}</dd></div>
      <div><dt></dt><dd data-metric="drawable">0×0</dd></div>
      <div><dt></dt><dd data-metric="css">0×0</dd></div>
      <div><dt></dt><dd data-metric="mode"></dd></div>
    `;
    const dts = metrics.querySelectorAll("dt");
    if (dts[0]) dts[0].textContent = messages.statusLabel;
    if (dts[1]) dts[1].textContent = messages.viewportLabel;
    if (dts[2]) dts[2].textContent = messages.drawableLabel;
    if (dts[3]) dts[3].textContent = messages.cssSizeLabel;
    if (dts[4]) dts[4].textContent = messages.modeLabel;

    statusValue = requireElement<HTMLElement>(metrics, '[data-metric="status"]');
    drawableValue = requireElement<HTMLElement>(metrics, '[data-metric="drawable"]');
    cssSizeValue = requireElement<HTMLElement>(metrics, '[data-metric="css"]');
    requireElement<HTMLElement>(metrics, '[data-metric="mode"]').textContent = messages.modeStandalone;

    const note = document.createElement("p");
    note.className = "note";
    note.textContent = messages.probeNote;

    panel.append(actions, metrics, note);
    main.append(panel);
  } else {
    initButton = document.createElement("button");
    initButton.type = "button";
    initButton.className = "primary";
    initButton.textContent = messages.initButton;

    disposeButton = document.createElement("button");
    disposeButton.type = "button";
    disposeButton.hidden = true;
  }

  shell.append(main);
  root.replaceChildren(shell);

  let lastCssSize: readonly [number, number] = [0, 0];

  function renderErrorOverlay(code: string, detail: string): void {
    overlay.className = "overlay overlay--error";
    overlay.hidden = false;

    const heading = document.createElement("h2");
    const body = document.createElement("p");
    const extra: HTMLElement[] = [];

    if (code === "GPU_UNAVAILABLE") {
      heading.textContent = messages.errorGpuUnavailableTitle;
      body.textContent = messages.errorGpuUnavailableBody;
      const list = document.createElement("ul");
      for (const step of messages.errorGpuUnavailableSteps) {
        const item = document.createElement("li");
        item.textContent = step;
        list.append(item);
      }
      extra.push(list);
    } else if (code === "DEVICE_LOST") {
      heading.textContent = messages.errorDeviceLostTitle;
      body.textContent = messages.errorDeviceLostBody;
    } else if (code === "SURFACE_ERROR") {
      heading.textContent = messages.errorSurfaceTitle;
      body.textContent = messages.errorSurfaceBody;
    } else if (code === "TEXTURE_LOAD_FAILED") {
      heading.textContent = messages.errorTextureLoadTitle;
      body.textContent = messages.errorTextureLoadBody;
    } else if (code === "INVALID_TEXTURE") {
      heading.textContent = messages.errorInvalidTextureTitle;
      body.textContent = messages.errorInvalidTextureBody;
    } else {
      heading.textContent = messages.errorGenericTitle;
      body.textContent = messages.errorGenericBody;
    }

    const codeLine = document.createElement("p");
    codeLine.className = "overlay__code";
    codeLine.textContent = `${messages.errorCodeLabel}: ${code}${detail ? ` — ${detail}` : ""}`;

    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "primary";
    retry.textContent = messages.retryButton;
    retry.addEventListener("click", () => {
      syncSize();
      void controller.init();
    });

    overlay.replaceChildren(heading, body, ...extra, codeLine, retry);
  }

  function renderIdleOverlay(label: string): void {
    overlay.className = "overlay";
    overlay.hidden = false;

    const heading = document.createElement("h2");
    heading.textContent = messages.heading;

    const body = document.createElement("p");
    body.textContent = label;

    const start = document.createElement("button");
    start.type = "button";
    start.className = "primary";
    start.textContent = messages.initButton;
    start.addEventListener("click", () => {
      syncSize();
      void controller.init();
    });

    overlay.replaceChildren(heading, body, start);
  }

  function renderState(state: ControllerState): void {
    shell.dataset.state = state.status;
    if (state.error) {
      shell.dataset.errorCode = state.error.code;
    } else {
      delete shell.dataset.errorCode;
    }

    const mounted = state.status === "ready" || state.status === "suspended";
    initButton.disabled = state.status === "initializing" || mounted;
    initButton.textContent = state.status === "error" ? messages.retryButton : messages.initButton;
    disposeButton.disabled = state.status === "idle" || state.status === "disposed";

    if (statusValue) {
      statusValue.className = "";
      switch (state.status) {
        case "idle":
          statusValue.textContent = messages.statusIdle;
          break;
        case "initializing":
          statusValue.textContent = messages.statusInitializing;
          break;
        case "ready":
          statusValue.textContent = messages.statusReady;
          statusValue.className = "status-ready";
          break;
        case "suspended":
          statusValue.textContent = messages.statusSuspended;
          statusValue.className = "status-suspended";
          break;
        case "disposed":
          statusValue.textContent = messages.statusDisposed;
          break;
        case "error":
          statusValue.textContent = messages.statusError;
          statusValue.className = "status-error";
          break;
      }
    }

    if (drawableValue) {
      drawableValue.textContent = formatSize(state.drawableSize);
    }
    if (cssSizeValue) {
      cssSizeValue.textContent = formatSize(lastCssSize);
    }

    switch (state.status) {
      case "idle":
        renderIdleOverlay(messages.subtitle);
        break;
      case "initializing": {
        overlay.className = "overlay";
        overlay.hidden = false;
        const text = document.createElement("p");
        text.textContent = messages.statusInitializing;
        overlay.replaceChildren(text);
        break;
      }
      case "ready":
        overlay.hidden = true;
        break;
      case "suspended": {
        overlay.className = "overlay";
        overlay.hidden = false;
        const text = document.createElement("p");
        text.textContent = messages.statusSuspended;
        overlay.replaceChildren(text);
        break;
      }
      case "disposed":
        renderIdleOverlay(messages.statusDisposed);
        break;
      case "error":
        if (state.error) {
          renderErrorOverlay(state.error.code, state.error.detail);
        }
        break;
    }
  }

  const controller = createSpaceWarController({
    canvas,
    createView: (target, color) => createView(target, color),
    createCamera: () => createCamera2d([LOGICAL_WIDTH, LOGICAL_HEIGHT]),
    onStateChange: renderState,
  });

  function syncSize(): void {
    const rect = canvas.getBoundingClientRect();
    lastCssSize = [Math.round(rect.width), Math.round(rect.height)];
    const [width, height] = computePhysicalSize(rect.width, rect.height, window.devicePixelRatio || 1);
    controller.resize(width, height);
  }

  initButton.addEventListener("click", () => {
    syncSize();
    void controller.init();
  });

  disposeButton.addEventListener("click", () => {
    controller.dispose();
  });

  const resizeObserver = new ResizeObserver(() => {
    syncSize();
  });
  resizeObserver.observe(stage);

  const onWindowResize = (): void => {
    syncSize();
  };
  window.addEventListener("resize", onWindowResize);

  const onFullscreenChange = (): void => {
    if (!fullscreenButton) return;
    const isFullscreen = document.fullscreenElement === stage;
    fullscreenButton.textContent = isFullscreen ? messages.exitFullscreen : messages.enterFullscreen;
  };
  document.addEventListener("fullscreenchange", onFullscreenChange);

  if (fullscreenButton && embedFeedback) {
    const feedbackEl = embedFeedback;
    fullscreenButton.addEventListener("click", () => {
      feedbackEl.hidden = true;
      if (document.fullscreenElement === stage) {
        void document.exitFullscreen().catch(() => {
          feedbackEl.textContent = messages.fullscreenFailed;
          feedbackEl.hidden = false;
        });
        return;
      }
      if (typeof stage.requestFullscreen !== "function") {
        feedbackEl.textContent = messages.fullscreenUnavailable;
        feedbackEl.hidden = false;
        return;
      }
      void stage.requestFullscreen().catch(() => {
        feedbackEl.textContent = messages.fullscreenFailed;
        feedbackEl.hidden = false;
      });
    });
  }

  const teardown = (): void => {
    resizeObserver.disconnect();
    window.removeEventListener("resize", onWindowResize);
    document.removeEventListener("fullscreenchange", onFullscreenChange);
    controller.dispose();
  };
  window.addEventListener("pagehide", teardown, { once: true });

  renderState(controller.getState());
  syncSize();
}

mountApp();
