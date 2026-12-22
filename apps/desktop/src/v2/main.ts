import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { applyI18n, t } from "../i18n";
import { errorCopy, parseInvokeError } from "../errors";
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
} from "../prefs-local";
import { PRESETS } from "../presets";
import {
  catalogCodeFor,
  clampBrightness,
  dirty,
  hexSyntaxOk,
  initialState,
  isAnimatedEffect,
  isAnimationMode,
  mapBackendCode,
  modeToEffect,
  normalizeHex,
  previewOpacity,
  reduce,
  settingsEqual,
  type DeviceState,
  type Effect,
  type Settings,
  type UiError,
  type UiState,
} from "./state";

type StatusDto = {
  base_hex: string;
  brightness: number;
  power: string;
  mode: string;
  backend: string;
};

type PrefsDto = {
  theme: string;
  effects: boolean;
  restore_on_login: boolean;
  autostart: boolean;
};

type RgbDto = { r: number; g: number; b: number };
type DiagnosisDto = { lines: { id: string; ok: boolean; detail: string }[] };

const BUSY_RETRY_MS = [200, 400, 800] as const;
const SYNC_INTERVAL_MS = 5000;
const KBD_ROWS = [10, 12, 11, 8] as const;

function requireEl<T extends Element = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`falta #${id}`);
  return el as unknown as T;
}

const els = {
  app: requireEl("app"),
  stage: requireEl("stage"),
  preview: requireEl<SVGSVGElement>("preview"),
  keys: requireEl("kbd-keys"),
  chip: requireEl("color-chip"),
  colorValue: requireEl("color-value"),
  previewBrightness: requireEl("preview-brightness"),
  statusWord: requireEl("status-word"),
  dirtyBadge: requireEl("dirty-badge"),
  simBadge: requireEl("sim-badge"),
  deviceDot: requireEl("device-dot"),
  deviceLabel: requireEl("device-label"),
  errorAlert: requireEl("error-alert"),
  errorTitle: requireEl("error-title"),
  errorCause: requireEl("error-cause"),
  errorAction: requireEl("error-action"),
  errorDetail: requireEl("error-detail"),
  retry: requireEl<HTMLButtonElement>("btn-retry"),
  copyRemedy: requireEl<HTMLButtonElement>("btn-copy-remedy"),
  conflict: requireEl("external-conflict"),
  takeExternal: requireEl<HTMLButtonElement>("btn-take-external"),
  keepDraft: requireEl<HTMLButtonElement>("btn-keep-draft"),
  brightness: requireEl<HTMLInputElement>("brightness"),
  grid: requireEl("swatch-grid"),
  hex: requireEl<HTMLInputElement>("hex-input"),
  picker: requireEl<HTMLInputElement>("color-picker"),
  hexError: requireEl("hex-error"),
  apply: requireEl<HTMLButtonElement>("btn-apply"),
  off: requireEl<HTMLButtonElement>("btn-off"),
  reapply: requireEl<HTMLButtonElement>("btn-reapply"),
  effectGroup: requireEl("effect-group"),
  help: requireEl<HTMLDialogElement>("help-dialog"),
  helpClose: requireEl("help-close"),
  helpBtn: requireEl("btn-help"),
  effects: requireEl<HTMLInputElement>("pref-effects"),
  restore: requireEl<HTMLInputElement>("pref-restore"),
  autostart: requireEl<HTMLInputElement>("pref-autostart"),
  singleKey: requireEl<HTMLInputElement>("pref-single-key"),
  theme: requireEl<HTMLSelectElement>("pref-theme"),
  diagnosisList: requireEl("diagnosis-list"),
  diagnosisBtn: requireEl<HTMLButtonElement>("btn-diagnosis"),
  copyDiagnosis: requireEl<HTMLButtonElement>("btn-copy-diagnosis"),
  diagnosisStatus: requireEl("diagnosis-status"),
  version: requireEl("app-version"),
  minus: requireEl<HTMLButtonElement>("bright-minus-1"),
  plus: requireEl<HTMLButtonElement>("bright-plus-1"),
};

let state: UiState = initialState();
let lastStatus: StatusDto | null = null;
let writeInFlight = false;
let lastWrite: (() => Promise<void>) | null = null;
let diagnosisSafe = "";
const swatches: HTMLButtonElement[] = [];
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function setState(next: UiState) {
  state = next;
  render();
}

function buildKeys() {
  els.keys.replaceChildren();
  const gap = 4;
  let y = 28;
  for (const count of KBD_ROWS) {
    const w = (288 - gap * (count - 1)) / count;
    let x = 16;
    for (let i = 0; i < count; i++) {
      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("class", "il-kbd-key");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(w));
      rect.setAttribute("height", "14");
      rect.setAttribute("rx", "2");
      els.keys.appendChild(rect);
      x += w + gap;
    }
    y += 18;
  }
}

async function scaledRgb(hex: string, brightness: number): Promise<string> {
  try {
    const { r, g, b } = await invoke<RgbDto>("preview_scaled", { hex, brightness });
    return `rgb(${r}, ${g}, ${b})`;
  } catch {
    return `#${normalizeHex(hex)}`;
  }
}

function effectLabel(effect: Effect): string {
  if (effect === "breathe") return t("Breathe");
  if (effect === "rainbow") return t("Rainbow");
  return t("Continuous");
}

async function repaint() {
  const hex = normalizeHex(state.draft.color);
  const rgb = await scaledRgb(hex, state.draft.brightness);
  els.stage.style.setProperty("--il-preview-color", rgb);
  els.stage.style.setProperty(
    "--il-preview-opacity",
    String(previewOpacity(state.draft.brightness)),
  );
  if (reducedMotion.matches) delete els.stage.dataset.effect;
  else els.stage.dataset.effect = state.draft.effect;
  els.chip.style.setProperty("background-color", `#${hex}`);
  els.colorValue.textContent = `#${hex}`;
  els.previewBrightness.textContent = `${state.draft.brightness} %`;
  els.brightness.setAttribute("aria-valuetext", `${state.draft.brightness} %`);
  els.preview.setAttribute(
    "aria-label",
    `${t("ScaledPreview")}: #${hex}, ${state.draft.brightness} %, ${effectLabel(state.draft.effect)}`,
  );
}

function deviceFromStatus(s: StatusDto | null, err: string | null): DeviceState {
  if (err) {
    const mapped = mapBackendCode(err);
    if (mapped.code === "NO_DEVICE") return "missing";
    if (mapped.code === "PERMISSION_DENIED") return "no-permission";
  }
  return s ? "connected" : "unknown";
}

function settingsFromStatus(s: StatusDto): Settings {
  return {
    color: normalizeHex(s.base_hex),
    brightness: s.brightness,
    effect: modeToEffect(s.mode, s.power),
  };
}

function statusI18nKey(isDirty: boolean): string {
  if (state.device === "missing") return "StateNoKeyboard";
  if (state.device === "no-permission") return "StateNoAccess";
  if (state.link === "applying") return "StateApplying";
  if (state.link === "busy-waiting") return "StateBusy";
  if (isDirty) return "StatePending";
  if (state.draft.effect === "breathe") return "StateBreathing";
  if (state.draft.effect === "rainbow") return "StateRainbow";
  if (lastStatus?.power === "off") return "StateOff";
  if (state.device === "unknown") return "StateLoading";
  return "StateApplied";
}

function formatStatusText(key: string): string {
  if (key === "StateApplied" && state.lastAppliedAt) {
    const d = new Date(state.lastAppliedAt);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${t("StateAppliedAt")} ${hh}:${mm}`;
  }
  return t(key);
}

function deviceDotModifier(device: DeviceState): string {
  if (device === "connected") return "";
  if (device === "missing" || device === "no-permission") return "ds-dot--danger";
  return "ds-dot--warning";
}

function setControlsDisabled(blocked: boolean) {
  const controls: Array<HTMLButtonElement | HTMLInputElement> = [
    els.apply,
    els.off,
    els.reapply,
    els.brightness,
    els.minus,
    els.plus,
    els.hex,
    els.picker,
  ];
  for (const el of controls) el.disabled = blocked;
  for (const s of swatches) s.disabled = blocked;
  for (const b of effectRadios()) b.disabled = blocked;
}

function effectRadios(): HTMLButtonElement[] {
  return [...els.effectGroup.querySelectorAll<HTMLButtonElement>("[role=radio]")];
}

function markRadioGroup(
  buttons: HTMLButtonElement[],
  isOn: (btn: HTMLButtonElement) => boolean,
) {
  for (const btn of buttons) {
    const on = isOn(btn);
    btn.setAttribute("aria-checked", String(on));
    btn.tabIndex = on ? 0 : -1;
  }
}

function showErrorAlert() {
  if (!state.error) {
    els.errorAlert.hidden = true;
    return;
  }
  const copy = errorCopy(catalogCodeFor(state.error));
  els.errorAlert.hidden = false;
  els.errorTitle.textContent = copy.title;
  els.errorCause.textContent = copy.cause;
  els.errorAction.textContent = copy.action;
  els.retry.hidden = !state.error.retryable;
  els.copyRemedy.hidden = state.error.code !== "PERMISSION_DENIED";
}

function render() {
  const isDirty = dirty(state);
  els.dirtyBadge.hidden = !isDirty;
  els.app.setAttribute("aria-busy", state.link === "applying" ? "true" : "false");

  const statusKey = statusI18nKey(isDirty);
  els.statusWord.textContent = formatStatusText(statusKey);

  const mod = deviceDotModifier(state.device);
  els.deviceDot.className = mod ? `ds-dot ${mod}` : "ds-dot";
  els.deviceLabel.textContent =
    state.device === "connected" ? t("DeviceConnected") : t("DeviceUnknown");

  els.simBadge.hidden = lastStatus?.backend !== "mock";
  els.conflict.hidden = !state.externalConflict;

  const blocked =
    state.device === "missing" ||
    state.device === "no-permission" ||
    state.link === "applying";
  setControlsDisabled(blocked);
  showErrorAlert();

  const hex = normalizeHex(state.draft.color);
  els.hex.value = `#${hex}`;
  els.picker.value = `#${hex}`;
  els.brightness.value = String(state.draft.brightness);
  markRadioGroup(swatches, (btn) => btn.dataset.hex === hex);
  markRadioGroup(effectRadios(), (btn) => btn.dataset.effect === state.draft.effect);
  void repaint();
}

function selectPreset(index: number) {
  if (index < 0 || index >= PRESETS.length) return;
  setState(reduce(state, { type: "draft", patch: { color: PRESETS[index].hex } }));
  swatches[index]?.focus();
}

function wireSwatches() {
  PRESETS.forEach((p, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "il-swatch";
    btn.role = "radio";
    btn.dataset.hex = p.hex;
    btn.setAttribute("aria-label", t(p.name));
    btn.style.setProperty("background-color", `#${p.hex}`);
    btn.addEventListener("click", () => selectPreset(i));
    btn.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
        ev.preventDefault();
        selectPreset((i + 1) % PRESETS.length);
      } else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
        ev.preventDefault();
        selectPreset((i - 1 + PRESETS.length) % PRESETS.length);
      } else if (ev.key === "Home") {
        ev.preventDefault();
        selectPreset(0);
      } else if (ev.key === "End") {
        ev.preventDefault();
        selectPreset(PRESETS.length - 1);
      }
    });
    els.grid.appendChild(btn);
    swatches.push(btn);
  });
}

/** Estado del backend → UiError, dejando el detalle técnico en el panel. */
function showInvokeError(e: unknown): { error: UiError; backendCode: string } {
  const parsed = parseInvokeError(e);
  els.errorDetail.textContent = parsed.detail;
  return { error: mapBackendCode(parsed.code), backendCode: parsed.code };
}

/** Serializa escrituras al dispositivo: `true` mientras dura la operación. */
async function withWriteLock<T>(op: () => Promise<T>): Promise<T> {
  writeInFlight = true;
  try {
    return await op();
  } finally {
    writeInFlight = false;
  }
}

async function withBusyRetry(op: () => Promise<void>) {
  lastWrite = op;
  setState(reduce(state, { type: "apply_start" }));
  for (let i = 0; i <= BUSY_RETRY_MS.length; i++) {
    try {
      await withWriteLock(op);
      return;
    } catch (e) {
      const { error } = showInvokeError(e);
      if (error.code === "WRITER_BUSY" && i < BUSY_RETRY_MS.length) {
        setState(reduce(state, { type: "busy_wait" }));
        await new Promise((r) => setTimeout(r, BUSY_RETRY_MS[i]));
        continue;
      }
      setState(reduce(state, { type: "apply_err", error }));
      throw e;
    }
  }
}

async function writeDraftColor() {
  await invoke("set_color", { hex: state.draft.color });
}

/** `writeWhenNoApplied`: en modo continuo, escribe brillo aunque no haya applied. */
async function writeBrightnessIfNeeded(writeWhenNoApplied: boolean) {
  const need = state.applied
    ? state.draft.brightness !== state.applied.brightness
    : writeWhenNoApplied;
  if (need) await invoke("set_brightness", { pct: state.draft.brightness });
}

async function applyDraftToDevice() {
  const changed = dirty(state);
  const animating = isAnimationMode(lastStatus?.mode);

  if (state.draft.effect === "solid") {
    if (!changed && animating) {
      await invoke("stop_animation");
    } else {
      await writeDraftColor();
      await writeBrightnessIfNeeded(true);
    }
  } else {
    if (changed) {
      await writeDraftColor();
      await writeBrightnessIfNeeded(false);
    }
    await invoke("run_animation", { mode: state.draft.effect });
  }
  pushRecentColor(state.draft.color);
}

async function commitApply() {
  if (els.apply.disabled || writeInFlight) return;
  await runWriteAction(applyDraftToDevice);
}

async function refreshStatus(fromApply = false) {
  try {
    const s = await invoke<StatusDto>("get_status");
    lastStatus = s;
    const applied = settingsFromStatus(s);
    if (fromApply) {
      setState(reduce(state, { type: "apply_ok", applied, at: Date.now() }));
      return;
    }
    if (state.applied && dirty(state) && !settingsEqual(applied, state.applied)) {
      setState(reduce(state, { type: "external", applied }));
      return;
    }
    setState(
      reduce(state, {
        type: "status",
        device: deviceFromStatus(s, null),
        applied,
        at: state.lastAppliedAt ?? undefined,
      }),
    );
  } catch (e) {
    const { error, backendCode } = showInvokeError(e);
    const statusState = reduce(state, {
      type: "status",
      device: deviceFromStatus(null, backendCode),
      applied: state.applied ?? state.draft,
    });
    setState(reduce(statusState, { type: "apply_err", error }));
  }
}

function nudge(delta: number) {
  const brightness = clampBrightness(state.draft.brightness + delta);
  setState(reduce(state, { type: "draft", patch: { brightness } }));
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || target.isContentEditable;
}

function wireEffects() {
  const radios = effectRadios();
  radios.forEach((btn, i) => {
    btn.addEventListener("click", () => {
      const effect = btn.dataset.effect as Effect;
      setState(reduce(state, { type: "draft", patch: { effect } }));
      if (isAnimatedEffect(effect)) void commitApply();
    });
    btn.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
        ev.preventDefault();
        const next = radios[(i + 1) % radios.length];
        next?.focus();
        next?.click();
      } else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
        ev.preventDefault();
        const prev = radios[(i - 1 + radios.length) % radios.length];
        prev?.focus();
        prev?.click();
      }
    });
  });
}

function wireColor() {
  els.hex.addEventListener("change", async () => {
    const raw = els.hex.value.trim();
    if (!hexSyntaxOk(raw)) {
      els.hexError.hidden = false;
      return;
    }
    els.hexError.hidden = true;
    try {
      const parsed = await invoke<RgbDto>("parse_color", { input: raw });
      const hex = [parsed.r, parsed.g, parsed.b]
        .map((n) => n.toString(16).padStart(2, "0"))
        .join("");
      setState(reduce(state, { type: "draft", patch: { color: hex } }));
    } catch {
      els.hexError.hidden = false;
    }
  });
  els.picker.addEventListener("input", () => {
    setState(
      reduce(state, {
        type: "draft",
        patch: { color: normalizeHex(els.picker.value) },
      }),
    );
  });
}

function runWriteAction(op: () => Promise<void>) {
  void withBusyRetry(op)
    .then(() => refreshStatus(true))
    .catch(() => undefined);
}

function wireActions() {
  els.apply.addEventListener("click", () => void commitApply());
  els.off.addEventListener("click", () =>
    runWriteAction(async () => {
      await invoke("power_off");
    }),
  );
  els.reapply.addEventListener("click", () =>
    runWriteAction(async () => {
      await invoke("restore_color");
    }),
  );
  els.minus.addEventListener("click", () => nudge(-1));
  els.plus.addEventListener("click", () => nudge(1));
  els.brightness.addEventListener("input", () => {
    setState(
      reduce(state, {
        type: "draft",
        patch: { brightness: Number(els.brightness.value) },
      }),
    );
  });
  els.retry.addEventListener("click", () => {
    if (lastWrite) void lastWrite().then(() => refreshStatus(true));
    else void refreshStatus();
  });
  els.copyRemedy.addEventListener("click", async () => {
    await navigator.clipboard.writeText('sudo usermod -aG ilutex "$USER"');
  });
  els.takeExternal.addEventListener("click", () =>
    setState(reduce(state, { type: "take_external" })),
  );
  els.keepDraft.addEventListener("click", () =>
    setState(reduce(state, { type: "keep_draft" })),
  );
}

function wirePrefs() {
  els.effects.checked = loadEffects();
  els.singleKey.checked = loadSingleKeyShortcuts();
  els.theme.value = loadTheme();
  els.effects.addEventListener("change", () => {
    saveEffects(els.effects.checked);
    setState(reduce(state, { type: "prefs", prefs: { glow: els.effects.checked } }));
  });
  els.singleKey.addEventListener("change", () => {
    saveSingleKeyShortcuts(els.singleKey.checked);
  });
  els.theme.addEventListener("change", () => {
    saveTheme(els.theme.value as ThemeChoice);
  });
  systemTheme.addEventListener("change", () => {
    if (loadTheme() === "system") applyTheme("system");
  });
  els.restore.addEventListener("change", () => void saveSessionPrefs());
  els.autostart.addEventListener("change", () => void saveSessionPrefs());
}

async function saveSessionPrefs() {
  try {
    await invoke("set_prefs", {
      dto: {
        theme: els.theme.value,
        effects: els.effects.checked,
        restore_on_login: els.restore.checked,
        autostart: els.autostart.checked,
      },
    });
  } catch (e) {
    const parsed = parseInvokeError(e);
    setState(reduce(state, { type: "apply_err", error: mapBackendCode(parsed.code) }));
  }
}

async function loadSessionPrefs() {
  try {
    const p = await invoke<PrefsDto>("get_prefs");
    els.restore.checked = p.restore_on_login;
    els.autostart.checked = p.autostart;
    if (p.theme) {
      els.theme.value = p.theme;
      applyTheme(p.theme as ThemeChoice);
    }
  } catch {
    /* prefs opcionales al arrancar */
  }
}

function wireHelp() {
  els.helpBtn.addEventListener("click", () => {
    applyI18n(els.help);
    els.help.showModal();
  });
  els.helpClose.addEventListener("click", () => els.help.close());
}

function setDiagnosisStatus(key: "Checking" | "DiagnosisEmpty" | "ReportCopied" | "ReportCopyFailed" | "") {
  els.diagnosisStatus.textContent = key ? t(key) : "";
}

function wireDiagnosis() {
  els.diagnosisBtn.addEventListener("click", () => void runDiagnosis());
  els.copyDiagnosis.addEventListener("click", async () => {
    if (!diagnosisSafe) {
      setDiagnosisStatus("ReportCopyFailed");
      return;
    }
    try {
      await navigator.clipboard.writeText(diagnosisSafe);
      setDiagnosisStatus("ReportCopied");
    } catch {
      setDiagnosisStatus("ReportCopyFailed");
    }
  });
}

async function runDiagnosis() {
  els.diagnosisBtn.disabled = true;
  setDiagnosisStatus("Checking");
  try {
    const d = await invoke<DiagnosisDto>("run_diagnosis");
    const version = await invoke<string>("app_version");
    els.diagnosisList.replaceChildren();
    const allowed: string[] = [`version=${version}`];
    for (const line of d.lines) {
      const li = document.createElement("li");
      li.textContent = `${line.id}: ${line.ok ? "ok" : "fail"}`;
      els.diagnosisList.appendChild(li);
      if (["hid_access", "group", "lock"].includes(line.id)) {
        allowed.push(`${line.id}=${line.ok ? "ok" : "fail"}`);
      }
    }
    if (state.error) allowed.push(`UiErrorCode=${state.error.code}`);
    diagnosisSafe = allowed.join("\n");
    els.copyDiagnosis.disabled = !diagnosisSafe;
    setDiagnosisStatus(d.lines.length === 0 ? "DiagnosisEmpty" : "");
    await refreshStatus();
  } catch (e) {
    const parsed = parseInvokeError(e);
    setState(reduce(state, { type: "apply_err", error: mapBackendCode(parsed.code) }));
    if (!diagnosisSafe) setDiagnosisStatus("DiagnosisEmpty");
  } finally {
    els.diagnosisBtn.disabled = false;
  }
}

function brightnessFocused(target: EventTarget | null): boolean {
  return (
    target instanceof Node &&
    (els.brightness === target ||
      (target instanceof HTMLElement && target.closest(".il-brightness") !== null))
  );
}

function wireShortcuts() {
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
    if (ev.key === "F1" || (ev.key === "?" && !typing && els.singleKey.checked)) {
      ev.preventDefault();
      els.helpBtn.click();
      return;
    }
    if ((ev.key === "q" || ev.key === "Q") && ev.ctrlKey) {
      ev.preventDefault();
      void quitApp();
      return;
    }
    if (!ev.repeat && ev.ctrlKey && /^[0-9]$/.test(ev.key)) {
      ev.preventDefault();
      const n = Number(ev.key);
      selectPreset(n === 0 ? 9 : n - 1);
      return;
    }
    const onButton = ev.target instanceof HTMLElement && ev.target.closest("button");
    if (ev.key === "Enter" && !typing && !onButton && !els.apply.disabled) {
      ev.preventDefault();
      void commitApply();
      return;
    }
    if (ev.ctrlKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
      ev.preventDefault();
      nudge(ev.key === "ArrowUp" ? 1 : -1);
      return;
    }
    const brightFocus = brightnessFocused(ev.target);
    if (brightFocus && (ev.key === "PageUp" || ev.key === "PageDown")) {
      ev.preventDefault();
      nudge(ev.key === "PageUp" ? 10 : -10);
      return;
    }
    if (
      !typing &&
      els.singleKey.checked &&
      brightFocus &&
      (ev.key === "+" || ev.key === "=" || ev.key === "-" || ev.key === "_")
    ) {
      ev.preventDefault();
      nudge(ev.key === "-" || ev.key === "_" ? -1 : 1);
    }
  });
}

async function quitApp() {
  if (dirty(state) && !window.confirm(t("QuitConfirm"))) return;
  await getCurrentWindow().close();
}

function startSync() {
  const tick = () => {
    if (document.visibilityState === "visible") void refreshStatus();
  };
  window.addEventListener("focus", tick);
  setInterval(tick, SYNC_INTERVAL_MS);
}

migrateFromLegacy(loadTheme(), loadEffects());
applyI18n(document);
applyTheme(loadTheme());
buildKeys();
wireSwatches();
wireEffects();
wireColor();
wireActions();
wirePrefs();
wireHelp();
wireDiagnosis();
wireShortcuts();
void loadSessionPrefs();
void invoke<string>("app_version")
  .then((v) => {
    els.version.textContent = v;
  })
  .catch(() => undefined);
void refreshStatus();
startSync();
