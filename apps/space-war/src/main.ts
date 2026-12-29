import { createCamera2d, createInput, createTimeStepper, createView } from "@degu-gfx/core";
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PROJECT_URL,
  buildModeSearch,
  parsePageOptions,
  resolveAssetUrl,
} from "./config.ts";
import {
  DEFAULT_ENEMY_COUNT,
  MAX_ENEMY_COUNT,
  MIN_ENEMY_COUNT,
  QUICK_ENEMY_COUNT,
} from "./enemies.ts";
import { detectDefaultTouchControls } from "./gamepad.ts";
import { getMessages } from "./i18n.ts";
import { bindCanvasInputHost } from "./input-host.ts";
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
  const defaultTouchControls = detectDefaultTouchControls();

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
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", `${messages.heading} (${LOGICAL_WIDTH}×${LOGICAL_HEIGHT})`);
  stage.append(canvas);

  const overlay = document.createElement("div");
  overlay.className = "overlay";
  stage.append(overlay);

  let fullscreenButton: HTMLButtonElement | undefined;
  let embedFeedback: HTMLDivElement | undefined;
  let pauseButton: HTMLButtonElement;
  let restartButton: HTMLButtonElement;
  let hitboxesButton: HTMLButtonElement;
  let touchButton: HTMLButtonElement;
  let enemyCountInput: HTMLInputElement | undefined;
  let enemyPresetButton: HTMLButtonElement | undefined;
  let enemyCountFeedback: HTMLParagraphElement | undefined;

  if (options.embed) {
    const toolbar = document.createElement("div");
    toolbar.className = "embed-toolbar";

    hitboxesButton = document.createElement("button");
    hitboxesButton.type = "button";
    hitboxesButton.className = "compact";
    hitboxesButton.dataset.action = "hitboxes";
    hitboxesButton.textContent = messages.hitboxesButton;
    hitboxesButton.setAttribute("aria-pressed", "false");
    hitboxesButton.disabled = true;

    touchButton = document.createElement("button");
    touchButton.type = "button";
    touchButton.className = "compact";
    touchButton.dataset.action = "touch-controls";
    touchButton.textContent = messages.touchControlsButton;
    touchButton.setAttribute("aria-pressed", String(defaultTouchControls));

    pauseButton = document.createElement("button");
    pauseButton.type = "button";
    pauseButton.className = "compact";
    pauseButton.dataset.action = "pause";
    pauseButton.textContent = messages.pauseButton;
    pauseButton.disabled = true;

    restartButton = document.createElement("button");
    restartButton.type = "button";
    restartButton.className = "compact";
    restartButton.dataset.action = "restart";
    restartButton.textContent = messages.restartButton;
    restartButton.disabled = true;

    const enemyWrap = document.createElement("div");
    enemyWrap.className = "embed-enemy-controls";

    const enemyLabel = document.createElement("label");
    enemyLabel.htmlFor = "enemy-count-input";
    enemyLabel.textContent = "N";

    enemyCountInput = document.createElement("input");
    enemyCountInput.id = "enemy-count-input";
    enemyCountInput.type = "number";
    enemyCountInput.min = String(MIN_ENEMY_COUNT);
    enemyCountInput.max = String(MAX_ENEMY_COUNT);
    enemyCountInput.step = "1";
    enemyCountInput.inputMode = "numeric";
    enemyCountInput.value = String(DEFAULT_ENEMY_COUNT);
    enemyCountInput.setAttribute("aria-label", messages.enemyCountLabel);

    enemyPresetButton = document.createElement("button");
    enemyPresetButton.type = "button";
    enemyPresetButton.className = "compact";
    enemyPresetButton.dataset.action = "preset-n3";
    enemyPresetButton.textContent = messages.enemyPresetThree;

    enemyWrap.append(enemyLabel, enemyCountInput, enemyPresetButton);

    fullscreenButton = document.createElement("button");
    fullscreenButton.type = "button";
    fullscreenButton.className = "compact";
    fullscreenButton.dataset.action = "fullscreen";
    fullscreenButton.textContent = messages.enterFullscreen;

    toolbar.append(
      pauseButton,
      restartButton,
      hitboxesButton,
      touchButton,
      enemyWrap,
      fullscreenButton,
    );
    shell.append(toolbar);

    enemyCountFeedback = document.createElement("p");
    enemyCountFeedback.className = "embed-feedback";
    enemyCountFeedback.hidden = true;
    shell.append(enemyCountFeedback);

    embedFeedback = document.createElement("div");
    embedFeedback.className = "embed-feedback";
    embedFeedback.hidden = true;
    shell.append(embedFeedback);
  } else {
    hitboxesButton = document.createElement("button");
    hitboxesButton.type = "button";
    hitboxesButton.dataset.action = "hitboxes";
    hitboxesButton.textContent = messages.hitboxesButton;
    hitboxesButton.setAttribute("aria-pressed", "false");
    hitboxesButton.disabled = true;

    touchButton = document.createElement("button");
    touchButton.type = "button";
    touchButton.dataset.action = "touch-controls";
    touchButton.textContent = messages.touchControlsButton;
    touchButton.setAttribute("aria-pressed", String(defaultTouchControls));

    pauseButton = document.createElement("button");
    pauseButton.type = "button";
    pauseButton.dataset.action = "pause";
    pauseButton.textContent = messages.pauseButton;
    pauseButton.disabled = true;

    restartButton = document.createElement("button");
    restartButton.type = "button";
    restartButton.dataset.action = "restart";
    restartButton.textContent = messages.restartButton;
    restartButton.disabled = true;
  }

  stageWrap.append(stage);
  main.append(stageWrap);

  let initButton: HTMLButtonElement;
  let disposeButton: HTMLButtonElement;
  let statusValue: HTMLElement | undefined;
  let drawableValue: HTMLElement | undefined;
  let cssSizeValue: HTMLElement | undefined;
  let enemiesValue: HTMLElement | undefined;
  let heartsValue: HTMLElement | undefined;
  let hitboxesValue: HTMLElement | undefined;
  let touchValue: HTMLElement | undefined;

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

    actions.append(initButton, pauseButton, restartButton, hitboxesButton, touchButton, disposeButton);

    const configWrap = document.createElement("div");
    configWrap.className = "config-row";

    const enemyLabel = document.createElement("label");
    enemyLabel.htmlFor = "enemy-count-input";
    enemyLabel.textContent = messages.enemyCountLabel;

    const enemyControls = document.createElement("div");
    enemyControls.className = "config-controls";

    enemyCountInput = document.createElement("input");
    enemyCountInput.id = "enemy-count-input";
    enemyCountInput.type = "number";
    enemyCountInput.min = String(MIN_ENEMY_COUNT);
    enemyCountInput.max = String(MAX_ENEMY_COUNT);
    enemyCountInput.step = "1";
    enemyCountInput.inputMode = "numeric";
    enemyCountInput.value = String(DEFAULT_ENEMY_COUNT);

    enemyPresetButton = document.createElement("button");
    enemyPresetButton.type = "button";
    enemyPresetButton.dataset.action = "preset-n3";
    enemyPresetButton.textContent = messages.enemyPresetThree;

    enemyControls.append(enemyCountInput, enemyPresetButton);

    enemyCountFeedback = document.createElement("p");
    enemyCountFeedback.className = "config-feedback";
    enemyCountFeedback.hidden = true;

    configWrap.append(enemyLabel, enemyControls, enemyCountFeedback);

    const metrics = document.createElement("dl");
    metrics.className = "metrics";
    metrics.innerHTML = `
      <div><dt></dt><dd data-metric="status"></dd></div>
      <div><dt></dt><dd data-metric="enemies">0</dd></div>
      <div><dt></dt><dd data-metric="hearts">3</dd></div>
      <div><dt></dt><dd data-metric="hitboxes"></dd></div>
      <div><dt></dt><dd data-metric="touch"></dd></div>
      <div><dt></dt><dd data-metric="viewport">${LOGICAL_WIDTH}×${LOGICAL_HEIGHT}</dd></div>
      <div><dt></dt><dd data-metric="drawable">0×0</dd></div>
      <div><dt></dt><dd data-metric="css">0×0</dd></div>
      <div><dt></dt><dd data-metric="mode"></dd></div>
    `;
    const dts = metrics.querySelectorAll("dt");
    if (dts[0]) dts[0].textContent = messages.statusLabel;
    if (dts[1]) dts[1].textContent = messages.enemiesRemainingLabel;
    if (dts[2]) dts[2].textContent = messages.heartsLabel;
    if (dts[3]) dts[3].textContent = messages.hitboxesLabel;
    if (dts[4]) dts[4].textContent = messages.touchControlsLabel;
    if (dts[5]) dts[5].textContent = messages.viewportLabel;
    if (dts[6]) dts[6].textContent = messages.drawableLabel;
    if (dts[7]) dts[7].textContent = messages.cssSizeLabel;
    if (dts[8]) dts[8].textContent = messages.modeLabel;

    statusValue = requireElement<HTMLElement>(metrics, '[data-metric="status"]');
    enemiesValue = requireElement<HTMLElement>(metrics, '[data-metric="enemies"]');
    heartsValue = requireElement<HTMLElement>(metrics, '[data-metric="hearts"]');
    hitboxesValue = requireElement<HTMLElement>(metrics, '[data-metric="hitboxes"]');
    touchValue = requireElement<HTMLElement>(metrics, '[data-metric="touch"]');
    drawableValue = requireElement<HTMLElement>(metrics, '[data-metric="drawable"]');
    cssSizeValue = requireElement<HTMLElement>(metrics, '[data-metric="css"]');
    requireElement<HTMLElement>(metrics, '[data-metric="mode"]').textContent = messages.modeStandalone;

    const controls = document.createElement("p");
    controls.className = "note";
    controls.textContent = messages.controlsHint;

    const note = document.createElement("p");
    note.className = "note";
    note.textContent = messages.probeNote;

    panel.append(actions, configWrap, metrics, controls, note);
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
  let previousTouchVisible = defaultTouchControls;
  let previousPaused = false;

  function startAndFocus(): void {
    inputHost.syncSize();
    void controller.init().then(() => {
      if (controller.getState().status === "ready" && !controller.getState().paused) {
        inputHost.focusCanvas();
      }
    });
  }

  function resumePlay(): void {
    controller.setPaused(false);
    inputHost.focusCanvas();
  }

  function restartPlay(): void {
    if (enemyCountFeedback && enemyCountInput?.getAttribute("aria-invalid") !== "true") {
      enemyCountFeedback.hidden = true;
    }
    inputHost.releaseTouches();
    if (controller.restart() && controller.getState().status === "ready") {
      inputHost.focusCanvas();
    }
  }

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
    retry.addEventListener("click", startAndFocus);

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
    start.addEventListener("click", startAndFocus);

    overlay.replaceChildren(heading, body, start);
  }

  function renderPausedOverlay(state: ControllerState): void {
    overlay.className = "overlay overlay--paused";
    overlay.hidden = false;

    const heading = document.createElement("h2");
    heading.textContent = messages.pausedTitle;

    const body = document.createElement("p");
    if (state.pauseReason === "hidden") {
      body.textContent = messages.pausedHiddenBody;
    } else if (state.pauseReason === "blur") {
      body.textContent = messages.pausedBlurBody;
    } else {
      body.textContent = messages.pausedManualBody;
    }

    const hint = document.createElement("p");
    hint.className = "note";
    hint.textContent = messages.controlsHint;

    const overlayActions = document.createElement("div");
    overlayActions.className = "overlay__actions";

    const resume = document.createElement("button");
    resume.type = "button";
    resume.className = "primary";
    resume.textContent = messages.resumeButton;
    resume.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    resume.addEventListener("click", resumePlay);

    const restart = document.createElement("button");
    restart.type = "button";
    restart.dataset.action = "restart";
    restart.textContent = messages.restartButton;
    restart.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    restart.addEventListener("click", restartPlay);

    overlayActions.append(resume, restart);
    overlay.replaceChildren(heading, body, hint, overlayActions);
  }

  function renderState(state: ControllerState): void {
    const mounted = state.status === "ready" || state.status === "suspended";
    shell.dataset.state = state.status;
    shell.dataset.phase = state.phase;
    shell.dataset.paused = String(state.paused);
    shell.dataset.hitboxes = String(state.showHitboxes);
    shell.dataset.touchControls = String(state.touchControlsVisible);
    if (state.pauseReason) {
      shell.dataset.pauseReason = state.pauseReason;
    } else {
      delete shell.dataset.pauseReason;
    }
    if (state.error) {
      shell.dataset.errorCode = state.error.code;
    } else {
      delete shell.dataset.errorCode;
    }

    if ((previousTouchVisible && !state.touchControlsVisible) || (!previousPaused && state.paused)) {
      inputHost.releaseTouches();
    }
    previousTouchVisible = state.touchControlsVisible;
    previousPaused = state.paused;
    canvas.toggleAttribute(
      "data-gamepad-visible",
      mounted && !state.paused && state.touchControlsVisible,
    );

    initButton.disabled = state.status === "initializing" || mounted;
    initButton.textContent = state.status === "error" ? messages.retryButton : messages.initButton;
    pauseButton.disabled = !mounted;
    pauseButton.textContent = state.paused ? messages.resumeButton : messages.pauseButton;
    restartButton.disabled = !mounted;
    hitboxesButton.disabled = !mounted;
    hitboxesButton.setAttribute("aria-pressed", String(state.showHitboxes));
    touchButton.setAttribute("aria-pressed", String(state.touchControlsVisible));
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
          if (state.paused) {
            statusValue.textContent = messages.statusPaused;
            statusValue.className = "status-suspended";
          } else if (state.phase === "victory") {
            statusValue.textContent = messages.statusVictory;
            statusValue.className = "status-ready";
          } else if (state.phase === "defeat") {
            statusValue.textContent = messages.statusDefeat;
            statusValue.className = "status-error";
          } else {
            statusValue.textContent = messages.statusReady;
            statusValue.className = "status-ready";
          }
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

    if (enemiesValue) {
      enemiesValue.textContent = String(state.remainingEnemies);
    }
    if (heartsValue) {
      heartsValue.textContent = String(state.playerHealth);
    }
    if (hitboxesValue) {
      hitboxesValue.textContent = state.showHitboxes ? messages.hitboxesOn : messages.hitboxesOff;
    }
    if (touchValue) {
      touchValue.textContent = state.touchControlsVisible
        ? messages.touchControlsOn
        : messages.touchControlsOff;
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
        if (state.paused) {
          renderPausedOverlay(state);
        } else {
          overlay.hidden = true;
        }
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
    createTimeStepper: () => createTimeStepper(),
    createInput: () => createInput(),
    enemyCount: DEFAULT_ENEMY_COUNT,
    initialTouchControlsVisible: defaultTouchControls,
    onStateChange: renderState,
  });

  const fullscreenTarget = options.embed ? shell : stage;
  const onFullscreenChange = (): void => {
    if (!fullscreenButton) return;
    const isFullscreen = document.fullscreenElement === fullscreenTarget;
    fullscreenButton.textContent = isFullscreen ? messages.exitFullscreen : messages.enterFullscreen;
  };
  document.addEventListener("fullscreenchange", onFullscreenChange);

  const inputHost = bindCanvasInputHost({
    canvas,
    stage,
    sink: {
      pushInput: (event) => controller.pushInput(event),
      pushTouch: (event) => controller.pushTouch(event),
      resetPointer: () => controller.resetPointer(),
      resetTouches: () => controller.resetTouches(),
      canvasPosition: (client, metrics) => controller.canvasPosition(client, metrics),
      getDrawableSize: () => controller.getState().drawableSize,
      resize: (width, height) => controller.resize(width, height),
      pauseForInterruption: (reason) => controller.setPaused(true, reason),
      resetClock: () => controller.resetClock(),
    },
    shouldCaptureTab: () => {
      const current = controller.getState();
      return current.status === "ready" && !current.paused && current.phase === "playing";
    },
    isTouchEnabled: () => {
      const current = controller.getState();
      return current.status === "ready" && !current.paused && current.touchControlsVisible;
    },
    onEscapeFocusExit: () => {
      if (!pauseButton.disabled) {
        pauseButton.focus();
      } else if (!hitboxesButton.disabled) {
        hitboxesButton.focus();
      } else if (!restartButton.disabled) {
        restartButton.focus();
      } else if (!touchButton.disabled) {
        touchButton.focus();
      } else if (fullscreenButton) {
        fullscreenButton.focus();
      } else if (!initButton.disabled) {
        initButton.focus();
      }
    },
    onCssSizeChange: (cssSize) => {
      lastCssSize = cssSize;
      if (cssSizeValue) {
        cssSizeValue.textContent = formatSize(lastCssSize);
      }
    },
    onPageHideDispose: () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      controller.dispose();
    },
  });

  function applyEnemyCountFromValue(raw: string | number): void {
    const valid = controller.setEnemyCount(raw);
    if (!enemyCountInput || !enemyCountFeedback) return;
    if (!valid) {
      enemyCountInput.setAttribute("aria-invalid", "true");
      enemyCountFeedback.className = options.embed
        ? "embed-feedback embed-feedback--error"
        : "config-feedback config-feedback--error";
      enemyCountFeedback.textContent = messages.enemyCountInvalid;
      enemyCountFeedback.hidden = false;
      return;
    }
    enemyCountInput.removeAttribute("aria-invalid");
    const currentStatus = controller.getState().status;
    if (currentStatus === "ready" || currentStatus === "suspended") {
      enemyCountFeedback.className = options.embed ? "embed-feedback" : "config-feedback";
      enemyCountFeedback.textContent = messages.enemyCountNextRun;
      enemyCountFeedback.hidden = false;
    } else {
      enemyCountFeedback.hidden = true;
    }
  }

  enemyCountInput?.addEventListener("input", () => {
    if (enemyCountInput) {
      applyEnemyCountFromValue(enemyCountInput.value);
    }
  });

  function bindControlButton(button: HTMLButtonElement, onActivate: () => void): void {
    let wasRunningBeforeTap: boolean | null = null;
    button.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    button.addEventListener("pointerdown", () => {
      const current = controller.getState();
      wasRunningBeforeTap = current.status === "ready" && !current.paused;
    });
    button.addEventListener("pointercancel", () => {
      wasRunningBeforeTap = null;
    });
    button.addEventListener("click", () => {
      const shouldRestorePlay = wasRunningBeforeTap === true;
      wasRunningBeforeTap = null;
      onActivate();
      const after = controller.getState();
      if (shouldRestorePlay && after.status === "ready" && after.paused && after.pauseReason === "blur") {
        resumePlay();
      }
    });
  }

  if (enemyPresetButton) {
    bindControlButton(enemyPresetButton, () => {
      if (enemyCountInput) {
        enemyCountInput.value = String(QUICK_ENEMY_COUNT);
      }
      applyEnemyCountFromValue(QUICK_ENEMY_COUNT);
    });
  }

  initButton.addEventListener("click", () => {
    if (enemyCountFeedback && enemyCountInput?.getAttribute("aria-invalid") !== "true") {
      enemyCountFeedback.hidden = true;
    }
    startAndFocus();
  });

  // Prevent mouse click or pre-click mobile blur from flipping pause state before click runs.
  let pauseStateAtPointerDown: boolean | null = null;
  pauseButton.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
  pauseButton.addEventListener("pointerdown", () => {
    pauseStateAtPointerDown = controller.getState().paused;
  });
  pauseButton.addEventListener("pointercancel", () => {
    pauseStateAtPointerDown = null;
  });
  pauseButton.addEventListener("click", () => {
    const wasPaused = pauseStateAtPointerDown ?? controller.getState().paused;
    pauseStateAtPointerDown = null;
    if (wasPaused) {
      resumePlay();
    } else {
      inputHost.releaseTouches();
      controller.setPaused(true, "manual");
    }
  });

  bindControlButton(hitboxesButton, () => {
    controller.toggleHitboxes();
  });

  bindControlButton(touchButton, () => {
    const nextVisible = !controller.getState().touchControlsVisible;
    if (!nextVisible) {
      inputHost.releaseTouches();
    }
    controller.setTouchControlsVisible(nextVisible);
  });

  restartButton.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
  restartButton.addEventListener("click", restartPlay);

  disposeButton.addEventListener("click", () => {
    if (enemyCountFeedback && enemyCountInput?.getAttribute("aria-invalid") !== "true") {
      enemyCountFeedback.hidden = true;
    }
    controller.dispose();
  });

  if (fullscreenButton && embedFeedback) {
    const feedbackEl = embedFeedback;
    bindControlButton(fullscreenButton, () => {
      feedbackEl.hidden = true;
      if (document.fullscreenElement === fullscreenTarget) {
        void document.exitFullscreen().catch(() => {
          feedbackEl.textContent = messages.fullscreenFailed;
          feedbackEl.hidden = false;
        });
        return;
      }
      if (typeof fullscreenTarget.requestFullscreen !== "function") {
        feedbackEl.textContent = messages.fullscreenUnavailable;
        feedbackEl.hidden = false;
        return;
      }
      void fullscreenTarget.requestFullscreen().catch(() => {
        feedbackEl.textContent = messages.fullscreenFailed;
        feedbackEl.hidden = false;
      });
    });
  }

  renderState(controller.getState());
  inputHost.syncSize();
}

mountApp();
