import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { applyI18n, resolveLocale, t } from "./i18n";
import { errorCopy, parseInvokeError } from "./errors";
import {
  applyTheme,
  loadEffects,
  loadSingleKeyShortcuts,
  loadTheme,
  migrateFromLegacy,
  pushRecentColor,
  saveEffects,
  saveSingleKeyShortcuts,
  saveTheme,
  type ThemeChoice,
} from "./prefs-local";
import { paintPreview, setChipColor } from "./preview";
import { PRESETS } from "./presets";
import {
  deriveUiState,
  stateI18nKey,
  type StatusDto,
  type UiState,
} from "./state-machine";

type PrefsDto = {
  theme: string;
  effects: boolean;
  restore_on_login: boolean;
  autostart: boolean;
};

type DiagnosisDto = {
  lines: { id: string; ok: boolean; detail: string }[];
};

const els = {
  app: document.getElementById("app")!,
  stage: document.getElementById("stage")!,
  canvas: document.getElementById("preview") as HTMLCanvasElement,
  chip: document.getElementById("color-chip")!,
  statusWord: document.getElementById("status-word")!,
  simBadge: document.getElementById("sim-badge") as HTMLElement,
  prefNote: document.getElementById("pref-note")!,
  errorAlert: document.getElementById("error-alert") as HTMLElement,
  errorTitle: document.getElementById("error-title")!,
  errorCause: document.getElementById("error-cause")!,
  errorAction: document.getElementById("error-action")!,
  errorDetail: document.getElementById("error-detail")!,
  pendingHint: document.getElementById("pending-anim-hint") as HTMLElement,
  brightness: document.getElementById("brightness") as HTMLInputElement,
  brightnessVal: document.getElementById("brightness-val")!,
  grid: document.getElementById("swatch-grid")!,
  fix: document.getElementById("btn-fix") as HTMLButtonElement,
  breathe: document.getElementById("btn-breathe") as HTMLButtonElement,
  rainbow: document.getElementById("btn-rainbow") as HTMLButtonElement,
  stop: document.getElementById("btn-stop") as HTMLButtonElement,
  reapply: document.getElementById("btn-reapply") as HTMLButtonElement,
  off: document.getElementById("btn-off") as HTMLButtonElement,
  help: document.getElementById("help-dialog") as HTMLDialogElement,
  helpClose: document.getElementById("help-close")!,
  helpBtn: document.getElementById("btn-help")!,
  effects: document.getElementById("pref-effects") as HTMLInputElement,
  restore: document.getElementById("pref-restore") as HTMLInputElement,
  autostart: document.getElementById("pref-autostart") as HTMLInputElement,
  singleKey: document.getElementById("pref-single-key") as HTMLInputElement,
  theme: document.getElementById("pref-theme") as HTMLSelectElement,
  restoreReadback: document.getElementById("restore-readback")!,
  diagnosisList: document.getElementById("diagnosis-list")!,
  diagnosisBtn: document.getElementById("btn-diagnosis") as HTMLButtonElement,
  diagnosisStatus: document.getElementById("diagnosis-status")!,
  copyDiagnosis: document.getElementById("btn-copy-diagnosis")!,
  version: document.getElementById("app-version")!,
  device: document.getElementById("device-label")!,
};

let confirmedHex = "ff7800";
let pendingHex = "ff7800";
let confirmedBrightness = 100;
let pendingBrightness = 100;
let isPending = false;
let isApplying = false;
let lastErrorCode: string | null = null;
let lastStatus: StatusDto | null = null;
let lastAnimation: "breathe" | "rainbow" | null = null;
let presetIndex = Math.max(
  0,
  PRESETS.findIndex((p) => p.hex === pendingHex),
);
let firstPaintLogged = false;
const swatchInputs: HTMLInputElement[] = [];
let lastDiagnosisText = "";

function effectsEnabled(): boolean {
  return els.effects.checked;
}

function singleKeyEnabled(): boolean {
  return els.singleKey.checked;
}

function showError(err: unknown | null) {
  if (!err) {
    els.errorAlert.hidden = true;
    lastErrorCode = null;
    return;
  }
  const parsed = parseInvokeError(err);
  lastErrorCode = parsed.code;
  const copy = errorCopy(parsed.code);
  els.errorTitle.textContent = copy.title;
  els.errorCause.textContent = copy.cause;
  els.errorAction.textContent = copy.action;
  els.errorDetail.textContent = parsed.detail;
  els.errorAlert.hidden = false;
}

function clearError() {
  showError(null);
}

function markSwatches() {
  swatchInputs.forEach((input, i) => {
    input.checked = i === presetIndex;
    input.setAttribute("aria-checked", String(i === presetIndex));
  });
}

function setChip(hex: string) {
  setChipColor(els.chip, hex);
}

async function repaint(hex = pendingHex, brightness = pendingBrightness) {
  setChip(hex);
  const reduce =
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const useEffects = effectsEnabled() && !reduce;
  await paintPreview(els.canvas, hex, brightness, useEffects);
  if (reduce) {
    els.canvas.setAttribute("aria-label", t("ReducedMotionPreview"));
  }
}

function setBrightnessUi(pct: number) {
  els.brightness.value = String(pct);
  els.brightnessVal.textContent = String(pct);
  pendingBrightness = pct;
}

function revertToConfirmed() {
  pendingHex = confirmedHex;
  pendingBrightness = confirmedBrightness;
  isPending = false;
  setBrightnessUi(confirmedBrightness);
  const idx = PRESETS.findIndex((p) => p.hex === confirmedHex);
  if (idx >= 0) presetIndex = idx;
  markSwatches();
  void repaint(confirmedHex, confirmedBrightness);
}

function renderState() {
  let statusForDerive = lastStatus;
  if (statusForDerive && lastAnimation && statusForDerive.mode === "animacion") {
    statusForDerive = { ...statusForDerive, mode: lastAnimation };
  }
  const ui: UiState = deriveUiState({
    status: statusForDerive,
    errorCode: lastErrorCode,
    pending: isPending,
    applying: isApplying,
  });
  els.stage.dataset.uiState = ui;
  els.statusWord.textContent = isApplying ? t("Saving") : t(stateI18nKey(ui));
  els.app.setAttribute("aria-busy", isApplying ? "true" : "false");

  const animating = ui === "breathing" || ui === "rainbow";
  els.stop.hidden = !animating;
  els.breathe.setAttribute("aria-pressed", String(ui === "breathing"));
  els.rainbow.setAttribute("aria-pressed", String(ui === "rainbow"));
  els.pendingHint.hidden = !(isPending && animating);

  const simulated = lastStatus?.backend === "mock";
  els.simBadge.hidden = !simulated;

  const blocked = ui === "no_keyboard" || ui === "no_access";
  [
    els.fix,
    els.breathe,
    els.rainbow,
    els.reapply,
    els.off,
    els.brightness,
  ].forEach((el) => {
    el.disabled = blocked || isApplying;
  });
  swatchInputs.forEach((i) => {
    i.disabled = blocked || isApplying;
  });
}

async function refreshStatus() {
  const s = await invoke<StatusDto>("get_status");
  lastStatus = s;
  lastErrorCode = null;
  clearError();
  confirmedHex = s.base_hex;
  confirmedBrightness = s.brightness;
  if (!isPending) {
    pendingHex = s.base_hex;
    pendingBrightness = s.brightness;
    setBrightnessUi(s.brightness);
    const idx = PRESETS.findIndex((p) => p.hex === pendingHex);
    if (idx >= 0) presetIndex = idx;
    markSwatches();
  }
  if (s.mode === "breathe" || s.mode === "rainbow") {
    lastAnimation = s.mode;
  } else if (s.mode === "fijar" || s.power === "off") {
    lastAnimation = null;
  }
  els.device.textContent = t("DeviceConnected");
  await repaint(pendingHex, pendingBrightness);
  renderState();
  if (!firstPaintLogged) {
    firstPaintLogged = true;
    console.info(
      `[ilutex-gui] first_status_paint_ms=${performance.now().toFixed(1)}`,
    );
  }
}

function selectPreset(index: number, pendingOnly = true) {
  if (index < 0 || index >= PRESETS.length) return;
  presetIndex = index;
  pendingHex = PRESETS[index].hex;
  isPending = true;
  markSwatches();
  void repaint(pendingHex, pendingBrightness);
  renderState();
  if (!pendingOnly) {
    void commitFix();
  }
}

async function commitFix() {
  isApplying = true;
  renderState();
  try {
    await invoke("set_color", { hex: pendingHex });
    if (pendingBrightness !== confirmedBrightness) {
      await invoke("set_brightness", { pct: pendingBrightness });
    }
    pushRecentColor(pendingHex);
    isPending = false;
    await refreshStatus();
  } catch (e) {
    revertToConfirmed();
    showError(e);
    renderState();
  } finally {
    isApplying = false;
    renderState();
  }
}

function nudgeBrightness(delta: number) {
  const next = Math.max(0, Math.min(100, pendingBrightness + delta));
  setBrightnessUi(next);
  isPending = true;
  void repaint(pendingHex, next);
  renderState();
}

function wireSwatches() {
  PRESETS.forEach((p, i) => {
    const label = document.createElement("label");
    label.className = "il-swatch-label";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "preset";
    input.className = "il-swatch";
    input.value = p.hex;
    input.title = p.name;
    input.setAttribute("aria-label", p.name);
    input.style.setProperty("background-color", `#${p.hex}`);
    input.addEventListener("change", () => selectPreset(i));
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Home") {
        ev.preventDefault();
        selectPreset(0);
        swatchInputs[0]?.focus();
      } else if (ev.key === "End") {
        ev.preventDefault();
        selectPreset(PRESETS.length - 1);
        swatchInputs[PRESETS.length - 1]?.focus();
      } else if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
        ev.preventDefault();
        const next = (i + 1) % PRESETS.length;
        selectPreset(next);
        swatchInputs[next]?.focus();
      } else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
        ev.preventDefault();
        const next = (i - 1 + PRESETS.length) % PRESETS.length;
        selectPreset(next);
        swatchInputs[next]?.focus();
      }
    });
    label.appendChild(input);
    els.grid.appendChild(label);
    swatchInputs.push(input);
  });
  markSwatches();
}

function wireActions() {
  els.fix.addEventListener("click", () => {
    void commitFix();
  });
  els.breathe.addEventListener("click", () => {
    if (isPending) els.pendingHint.hidden = false;
    lastAnimation = "breathe";
    void invoke("run_animation", { mode: "breathe" })
      .then(() => refreshStatus())
      .catch((e) => {
        showError(e);
        renderState();
      });
  });
  els.rainbow.addEventListener("click", () => {
    if (isPending) els.pendingHint.hidden = false;
    lastAnimation = "rainbow";
    void invoke("run_animation", { mode: "rainbow" })
      .then(() => refreshStatus())
      .catch((e) => {
        showError(e);
        renderState();
      });
  });
  els.stop.addEventListener("click", () => {
    void invoke("stop_animation")
      .then(() => {
        lastAnimation = null;
        return refreshStatus();
      })
      .catch((e) => {
        showError(e);
        renderState();
      });
  });
  els.reapply.addEventListener("click", () => {
    isApplying = true;
    renderState();
    void invoke("restore_color")
      .then(() => refreshStatus())
      .catch((e) => {
        revertToConfirmed();
        showError(e);
      })
      .finally(() => {
        isApplying = false;
        renderState();
      });
  });
  els.off.addEventListener("click", () => {
    isApplying = true;
    renderState();
    void invoke("power_off")
      .then(() => {
        isPending = false;
        return refreshStatus();
      })
      .catch((e) => {
        showError(e);
      })
      .finally(() => {
        isApplying = false;
        renderState();
      });
  });
  els.brightness.addEventListener("input", () => {
    const v = Number(els.brightness.value);
    els.brightnessVal.textContent = String(v);
    pendingBrightness = v;
    isPending = true;
    void repaint(pendingHex, v);
    renderState();
  });
  document.getElementById("bright-minus-1")?.addEventListener("click", () => {
    nudgeBrightness(-1);
  });
  document.getElementById("bright-plus-1")?.addEventListener("click", () => {
    nudgeBrightness(1);
  });
  document.getElementById("bright-minus-10")?.addEventListener("click", () => {
    nudgeBrightness(-10);
  });
  document.getElementById("bright-plus-10")?.addEventListener("click", () => {
    nudgeBrightness(10);
  });
}

async function saveSessionPrefs() {
  const dto: PrefsDto = {
    theme: loadTheme(),
    effects: els.effects.checked,
    restore_on_login: els.restore.checked,
    autostart: els.autostart.checked,
  };
  try {
    const saved = await invoke<PrefsDto>("set_prefs", dto);
    els.restore.checked = saved.restore_on_login;
    els.autostart.checked = saved.autostart;
    els.restoreReadback.textContent = `restore_policy → ${
      saved.restore_on_login ? "user" : "never"
    }`;
  } catch (e) {
    const parsed = parseInvokeError(e);
    if (parsed.code === "sistema.sin_systemd" || /systemd/i.test(parsed.detail)) {
      els.autostart.disabled = true;
      els.autostart.checked = false;
      document.getElementById("help-autostart")!.textContent = t("AutostartDisabled");
    }
    showError(e);
  }
}

async function loadPrefs() {
  const p = await invoke<PrefsDto>("get_prefs");
  migrateFromLegacy(p.theme, p.effects);
  const theme = loadTheme();
  applyTheme(theme);
  els.theme.value = theme;
  els.effects.checked = loadEffects(p.effects);
  els.singleKey.checked = loadSingleKeyShortcuts(true);
  els.restore.checked = p.restore_on_login;
  els.autostart.checked = p.autostart;
  els.restoreReadback.textContent = `restore_policy → ${
    p.restore_on_login ? "user" : "never"
  }`;
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "SELECT" ||
    tag === "TEXTAREA" ||
    el.isContentEditable
  );
}

function showHelp() {
  applyI18n(els.help);
  if (!els.help.open) els.help.showModal();
}

async function quitApp() {
  if (isPending) {
    if (!window.confirm(t("QuitConfirm"))) return;
  }
  await getCurrentWindow().close();
}

function brightnessFocusOk(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) return false;
  return (
    els.stage.contains(target) ||
    els.brightness === target ||
    els.brightness.contains?.(target as never) ||
    (target instanceof HTMLElement &&
      target.closest(".il-brightness") !== null)
  );
}

function wireShortcuts() {
  els.helpClose.addEventListener("click", () => els.help.close());
  els.helpBtn.addEventListener("click", () => showHelp());
  els.help.addEventListener("cancel", () => els.help.close());

  window.addEventListener("keydown", (ev) => {
    if (els.help.open) {
      if (ev.key === "Escape") return;
      if (ev.key === "?" || ev.key === "F1") {
        ev.preventDefault();
        els.help.close();
      }
      return;
    }

    const typing = isTypingTarget(ev.target);
    if (typing && ev.key !== "F1") {
      if (!(ev.ctrlKey && (ev.key === "q" || ev.key === "Q"))) return;
    }

    if (ev.key === "F1" || (ev.key === "?" && !typing)) {
      ev.preventDefault();
      showHelp();
      return;
    }

    if ((ev.key === "q" || ev.key === "Q") && ev.ctrlKey) {
      ev.preventDefault();
      void quitApp().catch((e) => showError(e));
      return;
    }

    if (
      singleKeyEnabled() &&
      (ev.key === "q" || ev.key === "Q") &&
      !ev.ctrlKey &&
      !ev.metaKey &&
      !ev.altKey &&
      !typing
    ) {
      ev.preventDefault();
      void quitApp().catch((e) => showError(e));
      return;
    }

    if (ev.ctrlKey && !ev.altKey && !ev.metaKey && /^[0-9]$/.test(ev.key)) {
      ev.preventDefault();
      const n = Number(ev.key);
      selectPreset(n === 0 ? 9 : n - 1);
      return;
    }

    if ((ev.key === "Enter" || ev.key === " ") && !typing) {
      ev.preventDefault();
      void commitFix();
      return;
    }

    if (ev.ctrlKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
      ev.preventDefault();
      nudgeBrightness(ev.key === "ArrowUp" ? 1 : -1);
      return;
    }

    if (
      (ev.key === "+" || ev.key === "=" || ev.key === "-" || ev.key === "_") &&
      brightnessFocusOk(ev.target)
    ) {
      ev.preventDefault();
      nudgeBrightness(ev.key === "-" || ev.key === "_" ? -1 : 1);
    }
  });
}

function wirePrefs() {
  els.effects.addEventListener("change", () => {
    saveEffects(els.effects.checked);
    void repaint();
  });
  els.singleKey.addEventListener("change", () => {
    saveSingleKeyShortcuts(els.singleKey.checked);
  });
  els.theme.addEventListener("change", () => {
    const v = els.theme.value as ThemeChoice;
    saveTheme(v);
  });
  els.restore.addEventListener("change", () => {
    void saveSessionPrefs();
  });
  els.autostart.addEventListener("change", () => {
    void saveSessionPrefs();
  });
}

function setDiagnosisStatus(key: "Checking" | "DiagnosisEmpty" | "ReportCopied" | "ReportCopyFailed" | "") {
  els.diagnosisStatus.textContent = key ? t(key) : "";
}

async function runDiagnosis() {
  els.diagnosisBtn.disabled = true;
  setDiagnosisStatus("Checking");
  try {
    const d = await invoke<DiagnosisDto>("run_diagnosis");
    els.diagnosisList.replaceChildren();
    const lines: string[] = [];
    for (const line of d.lines) {
      const li = document.createElement("li");
      const word = document.createElement("span");
      word.className = `ds-badge ${line.ok ? "ds-badge--success" : "ds-badge--danger"}`;
      word.textContent = line.ok ? "ok" : "fail";
      const label = document.createElement("span");
      label.textContent = `${t(`Diag_${line.id}`)} — ${line.detail}`;
      li.append(word, label);
      els.diagnosisList.appendChild(li);
      lines.push(`${line.id}: ${line.ok ? "ok" : "fail"} — ${line.detail}`);
    }
    lastDiagnosisText = lines.join("\n");
    setDiagnosisStatus(lastDiagnosisText ? "" : "DiagnosisEmpty");
  } catch (e) {
    showError(e);
    if (!lastDiagnosisText) setDiagnosisStatus("DiagnosisEmpty");
  } finally {
    els.diagnosisBtn.disabled = false;
  }
}

function wireDiagnosis() {
  els.diagnosisBtn.addEventListener("click", () => {
    void runDiagnosis();
  });
  els.copyDiagnosis.addEventListener("click", async () => {
    if (!lastDiagnosisText) await runDiagnosis();
    if (!lastDiagnosisText) {
      setDiagnosisStatus("ReportCopyFailed");
      return;
    }
    try {
      await navigator.clipboard.writeText(lastDiagnosisText);
      setDiagnosisStatus("ReportCopied");
    } catch {
      setDiagnosisStatus("ReportCopyFailed");
    }
  });
}

applyI18n(document);
applyTheme(loadTheme());
wireSwatches();
wireActions();
wirePrefs();
wireShortcuts();
wireDiagnosis();

void invoke<string>("app_version")
  .then((v) => {
    els.version.textContent = `v${v}`;
  })
  .catch(() => {
    els.version.textContent = "";
  });

void loadPrefs()
  .then(() => refreshStatus())
  .catch((e) => {
    showError(e);
    renderState();
  });
