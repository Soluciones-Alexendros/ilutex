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
  dirty,
  hexSyntaxOk,
  initialState,
  mapBackendCode,
  modeToEffect,
  previewOpacity,
  reduce,
  type DeviceState,
  type Effect,
  type Settings,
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

const els = {
  app: document.getElementById("app")!,
  stage: document.getElementById("stage")!,
  preview: document.getElementById("preview") as unknown as SVGSVGElement,
  keys: document.getElementById("kbd-keys")!,
  chip: document.getElementById("color-chip")!,
  colorValue: document.getElementById("color-value")!,
  previewBrightness: document.getElementById("preview-brightness")!,
  statusWord: document.getElementById("status-word")!,
  dirtyBadge: document.getElementById("dirty-badge") as HTMLElement,
  simBadge: document.getElementById("sim-badge") as HTMLElement,
  deviceDot: document.getElementById("device-dot")!,
  deviceLabel: document.getElementById("device-label")!,
  errorAlert: document.getElementById("error-alert") as HTMLElement,
  errorTitle: document.getElementById("error-title")!,
  errorCause: document.getElementById("error-cause")!,
  errorAction: document.getElementById("error-action")!,
  errorDetail: document.getElementById("error-detail")!,
  retry: document.getElementById("btn-retry") as HTMLButtonElement,
  copyRemedy: document.getElementById("btn-copy-remedy") as HTMLButtonElement,
  conflict: document.getElementById("external-conflict") as HTMLElement,
  takeExternal: document.getElementById("btn-take-external") as HTMLButtonElement,
  keepDraft: document.getElementById("btn-keep-draft") as HTMLButtonElement,
  brightness: document.getElementById("brightness") as HTMLInputElement,
  grid: document.getElementById("swatch-grid")!,
  hex: document.getElementById("hex-input") as HTMLInputElement,
  picker: document.getElementById("color-picker") as HTMLInputElement,
  hexError: document.getElementById("hex-error") as HTMLElement,
  apply: document.getElementById("btn-apply") as HTMLButtonElement,
  off: document.getElementById("btn-off") as HTMLButtonElement,
  reapply: document.getElementById("btn-reapply") as HTMLButtonElement,
  effectGroup: document.getElementById("effect-group")!,
  help: document.getElementById("help-dialog") as HTMLDialogElement,
  helpClose: document.getElementById("help-close")!,
  helpBtn: document.getElementById("btn-help")!,
  effects: document.getElementById("pref-effects") as HTMLInputElement,
  restore: document.getElementById("pref-restore") as HTMLInputElement,
  autostart: document.getElementById("pref-autostart") as HTMLInputElement,
  singleKey: document.getElementById("pref-single-key") as HTMLInputElement,
  theme: document.getElementById("pref-theme") as HTMLSelectElement,
  diagnosisList: document.getElementById("diagnosis-list")!,
  diagnosisBtn: document.getElementById("btn-diagnosis") as HTMLButtonElement,
  copyDiagnosis: document.getElementById("btn-copy-diagnosis") as HTMLButtonElement,
  diagnosisStatus: document.getElementById("diagnosis-status")!,
  version: document.getElementById("app-version")!,
  minus: document.getElementById("bright-minus-1") as HTMLButtonElement,
  plus: document.getElementById("bright-plus-1") as HTMLButtonElement,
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
  const rows = [10, 12, 11, 8];
  let y = 28;
  for (const count of rows) {
    const gap = 4;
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
    return `#${hex.replace(/^#/, "")}`;
  }
}

async function repaint() {
  const hex = state.draft.color.replace(/^#/, "");
  const rgb = await scaledRgb(hex, state.draft.brightness);
  els.stage.style.setProperty("--il-preview-color", rgb);
  els.stage.style.setProperty(
    "--il-preview-opacity",
    String(previewOpacity(state.draft.brightness)),
  );
  els.stage.dataset.effect = state.draft.effect;
  if (reducedMotion.matches) delete els.stage.dataset.effect;
  els.chip.style.setProperty("background-color", `#${hex}`);
  els.colorValue.textContent = `#${hex}`;
  els.previewBrightness.textContent = `${state.draft.brightness} %`;
  els.brightness.setAttribute("aria-valuetext", `${state.draft.brightness} %`);
  const effectLabel = t(
    state.draft.effect === "breathe"
      ? "Breathe"
      : state.draft.effect === "rainbow"
        ? "Rainbow"
        : "Continuous",
  );
  els.preview.setAttribute(
    "aria-label",
    `${t("ScaledPreview")}: #${hex}, ${state.draft.brightness} %, ${effectLabel}`,
  );
}

function deviceFromStatus(s: StatusDto | null, err: string | null): DeviceState {
  if (err) {
    const mapped = mapBackendCode(err);
    if (mapped.code === "NO_DEVICE") return "missing";
    if (mapped.code === "PERMISSION_DENIED") return "no-permission";
  }
  if (!s) return "unknown";
  return "connected";
}

function settingsFromStatus(s: StatusDto): Settings {
  return {
    color: s.base_hex.replace(/^#/, "").toLowerCase(),
    brightness: s.brightness,
    effect: modeToEffect(s.mode, s.power),
  };
}

function render() {
  const isDirty = dirty(state);
  els.dirtyBadge.hidden = !isDirty;
  els.app.setAttribute("aria-busy", state.link === "applying" ? "true" : "false");

  let statusKey = "StateApplied";
  if (state.device === "missing") statusKey = "StateNoKeyboard";
  else if (state.device === "no-permission") statusKey = "StateNoAccess";
  else if (state.link === "applying") statusKey = "StateApplying";
  else if (state.link === "busy-waiting") statusKey = "StateBusy";
  else if (isDirty) statusKey = "StatePending";
  else if (state.draft.effect === "breathe") statusKey = "StateBreathing";
  else if (state.draft.effect === "rainbow") statusKey = "StateRainbow";
  else if (lastStatus?.power === "off") statusKey = "StateOff";
  else if (state.device === "unknown") statusKey = "StateLoading";

  let statusText = t(statusKey);
  if (statusKey === "StateApplied" && state.lastAppliedAt) {
    const d = new Date(state.lastAppliedAt);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    statusText = `${t("StateAppliedAt")} ${hh}:${mm}`;
  }
  els.statusWord.textContent = statusText;

  els.deviceDot.className = "ds-dot";
  if (state.device === "connected") {
    /* default success */
  } else if (state.device === "missing" || state.device === "no-permission") {
    els.deviceDot.classList.add("ds-dot--danger");
  } else {
    els.deviceDot.classList.add("ds-dot--warning");
  }
  els.deviceLabel.textContent =
    state.device === "connected" ? t("DeviceConnected") : t("DeviceUnknown");

  els.simBadge.hidden = lastStatus?.backend !== "mock";
  els.conflict.hidden = !state.externalConflict;

  const blocked =
    state.device === "missing" ||
    state.device === "no-permission" ||
    state.link === "applying";
  [
    els.apply,
    els.off,
    els.reapply,
    els.brightness,
    els.minus,
    els.plus,
    els.hex,
    els.picker,
  ].forEach((el) => {
    el.disabled = blocked;
  });
  swatches.forEach((s) => {
    s.disabled = blocked;
  });
  els.effectGroup.querySelectorAll<HTMLButtonElement>("[role=radio]").forEach((b) => {
    b.disabled = blocked;
  });

  if (state.error) {
    const backendCode =
      state.error.code === "PERMISSION_DENIED"
        ? "acceso.grupo_ausente"
        : state.error.code === "NO_DEVICE"
          ? "teclado.no_encontrado"
          : state.error.code === "WRITER_BUSY"
            ? "escritor.ocupado"
            : "desconocido";
    const copy = errorCopy(backendCode);
    els.errorAlert.hidden = false;
    els.errorTitle.textContent = copy.title;
    els.errorCause.textContent = copy.cause;
    els.errorAction.textContent = copy.action;
    els.retry.hidden = !state.error.retryable;
    els.copyRemedy.hidden = state.error.code !== "PERMISSION_DENIED";
  } else {
    els.errorAlert.hidden = true;
  }

  const hex = state.draft.color.replace(/^#/, "");
  els.hex.value = `#${hex}`;
  els.picker.value = `#${hex}`;
  els.brightness.value = String(state.draft.brightness);
  markSwatches();
  markEffect();
  void repaint();
}

function markSwatches() {
  const hex = state.draft.color.replace(/^#/, "").toLowerCase();
  swatches.forEach((btn) => {
    const on = btn.dataset.hex === hex;
    btn.setAttribute("aria-checked", String(on));
    btn.tabIndex = on ? 0 : -1;
  });
}

function markEffect() {
  els.effectGroup.querySelectorAll<HTMLButtonElement>("[role=radio]").forEach((btn) => {
    const on = btn.dataset.effect === state.draft.effect;
    btn.setAttribute("aria-checked", String(on));
    btn.tabIndex = on ? 0 : -1;
  });
}

function selectPreset(index: number) {
  if (index < 0 || index >= PRESETS.length) return;
  const hex = PRESETS[index].hex;
  setState(reduce(state, { type: "draft", patch: { color: hex } }));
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

async function withBusyRetry(op: () => Promise<void>) {
  lastWrite = op;
  const delays = [200, 400, 800];
  setState(reduce(state, { type: "apply_start" }));
  for (let i = 0; i <= delays.length; i++) {
    try {
      writeInFlight = true;
      await op();
      writeInFlight = false;
      return;
    } catch (e) {
      writeInFlight = false;
      const parsed = parseInvokeError(e);
      const mapped = mapBackendCode(parsed.code);
      els.errorDetail.textContent = parsed.detail;
      if (mapped.code === "WRITER_BUSY" && i < delays.length) {
        setState(reduce(state, { type: "busy_wait" }));
        await new Promise((r) => setTimeout(r, delays[i]));
        continue;
      }
      setState(reduce(state, { type: "apply_err", error: mapped }));
      throw e;
    }
  }
}

async function commitApply() {
  if (els.apply.disabled || writeInFlight) return;
  const wantsSolid = state.draft.effect === "solid";
  const isDirty = dirty(state);
  try {
    await withBusyRetry(async () => {
      if (wantsSolid && !isDirty && (lastStatus?.mode === "breathe" || lastStatus?.mode === "rainbow" || lastStatus?.mode === "animacion")) {
        await invoke("stop_animation");
      } else if (state.draft.effect === "breathe" || state.draft.effect === "rainbow") {
        if (isDirty) {
          await invoke("set_color", { hex: state.draft.color });
          if (state.applied && state.draft.brightness !== state.applied.brightness) {
            await invoke("set_brightness", { pct: state.draft.brightness });
          }
        }
        await invoke("run_animation", { mode: state.draft.effect });
      } else {
        await invoke("set_color", { hex: state.draft.color });
        if (!state.applied || state.draft.brightness !== state.applied.brightness) {
          await invoke("set_brightness", { pct: state.draft.brightness });
        }
      }
      pushRecentColor(state.draft.color);
    });
    await refreshStatus(true);
  } catch {
    /* render already updated */
  }
}

async function refreshStatus(fromApply = false) {
  try {
    const s = await invoke<StatusDto>("get_status");
    lastStatus = s;
    const applied = settingsFromStatus(s);
    if (fromApply) {
      setState(
        reduce(state, {
          type: "apply_ok",
          applied,
          at: Date.now(),
        }),
      );
      return;
    }
    const device = deviceFromStatus(s, null);
    if (state.applied && dirty(state)) {
      const changed =
        applied.color !== state.applied.color ||
        applied.brightness !== state.applied.brightness ||
        applied.effect !== state.applied.effect;
      if (changed) {
        setState(reduce(state, { type: "external", applied }));
        return;
      }
    }
    setState(
      reduce(state, {
        type: "status",
        device,
        applied,
        at: state.lastAppliedAt ?? undefined,
      }),
    );
  } catch (e) {
    const parsed = parseInvokeError(e);
    const mapped = mapBackendCode(parsed.code);
    els.errorDetail.textContent = parsed.detail;
    setState(
      reduce(state, {
        type: "status",
        device: deviceFromStatus(null, parsed.code),
        applied: state.applied ?? state.draft,
      }),
    );
    setState(reduce(state, { type: "apply_err", error: mapped }));
  }
}

function nudge(delta: number) {
  const brightness = Math.max(0, Math.min(100, state.draft.brightness + delta));
  setState(reduce(state, { type: "draft", patch: { brightness } }));
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || target.isContentEditable;
}

function wireEffects() {
  const radios = [...els.effectGroup.querySelectorAll<HTMLButtonElement>("[role=radio]")];
  radios.forEach((btn, i) => {
    btn.addEventListener("click", () => {
      const effect = btn.dataset.effect as Effect;
      setState(reduce(state, { type: "draft", patch: { effect } }));
      if (effect === "breathe" || effect === "rainbow") {
        void commitApply();
      }
    });
    btn.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
        ev.preventDefault();
        radios[(i + 1) % radios.length]?.focus();
        radios[(i + 1) % radios.length]?.click();
      } else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
        ev.preventDefault();
        radios[(i - 1 + radios.length) % radios.length]?.focus();
        radios[(i - 1 + radios.length) % radios.length]?.click();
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
      const parsed = await invoke<{ r: number; g: number; b: number }>("parse_color", {
        input: raw,
      });
      const hex = [parsed.r, parsed.g, parsed.b]
        .map((n) => n.toString(16).padStart(2, "0"))
        .join("");
      setState(reduce(state, { type: "draft", patch: { color: hex } }));
    } catch {
      els.hexError.hidden = false;
    }
  });
  els.picker.addEventListener("input", () => {
    const hex = els.picker.value.replace(/^#/, "").toLowerCase();
    setState(reduce(state, { type: "draft", patch: { color: hex } }));
  });
}

function wireActions() {
  els.apply.addEventListener("click", () => void commitApply());
  els.off.addEventListener("click", () => {
    void withBusyRetry(async () => {
      await invoke("power_off");
    })
      .then(() => refreshStatus(true))
      .catch(() => undefined);
  });
  els.reapply.addEventListener("click", () => {
    void withBusyRetry(async () => {
      await invoke("restore_color");
    })
      .then(() => refreshStatus(true))
      .catch(() => undefined);
  });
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
    const text = 'sudo usermod -aG ilutex "$USER"';
    await navigator.clipboard.writeText(text);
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

function wireDiagnosis() {
  els.diagnosisBtn.addEventListener("click", () => void runDiagnosis());
  els.copyDiagnosis.addEventListener("click", async () => {
    await navigator.clipboard.writeText(diagnosisSafe);
    els.diagnosisStatus.textContent = t("ReportCopied");
  });
}

async function runDiagnosis() {
  els.diagnosisBtn.disabled = true;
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
    await refreshStatus();
  } catch (e) {
    const parsed = parseInvokeError(e);
    setState(reduce(state, { type: "apply_err", error: mapBackendCode(parsed.code) }));
  } finally {
    els.diagnosisBtn.disabled = false;
  }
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
    const brightFocus =
      ev.target instanceof Node &&
      (els.brightness === ev.target ||
        (ev.target instanceof HTMLElement && ev.target.closest(".il-brightness")));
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
  if (dirty(state)) {
    if (!window.confirm(t("QuitConfirm"))) return;
  }
  await getCurrentWindow().close();
}

function startSync() {
  const tick = () => {
    if (document.visibilityState === "visible") void refreshStatus();
  };
  window.addEventListener("focus", tick);
  setInterval(tick, 5000);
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
