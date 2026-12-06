import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { applyI18n, resolveLocale, t } from "./i18n";
import { paintPreview } from "./preview";
import { PRESETS } from "./presets";

type StatusDto = {
  base_hex: string;
  brightness: number;
  power: string;
  mode: string;
  backend: string;
};

const els = {
  canvas: document.getElementById("preview") as HTMLCanvasElement,
  status: document.getElementById("status-line")!,
  error: document.getElementById("error") as HTMLElement,
  brightness: document.getElementById("brightness") as HTMLInputElement,
  brightnessVal: document.getElementById("brightness-val")!,
  grid: document.getElementById("swatch-grid")!,
  fix: document.getElementById("btn-fix")!,
  breathe: document.getElementById("btn-breathe")!,
  rainbow: document.getElementById("btn-rainbow")!,
  restore: document.getElementById("btn-restore")!,
  off: document.getElementById("btn-off")!,
  help: document.getElementById("help-dialog") as HTMLDialogElement,
  helpClose: document.getElementById("help-close")!,
  effects: document.getElementById("pref-effects") as HTMLInputElement,
};

let selectedHex = "ff7800";
let confirmedBrightness = 100;
let brightnessPending = false;
let presetIndex = Math.max(
  0,
  PRESETS.findIndex((p) => p.hex === selectedHex),
);
let firstPaintLogged = false;
const swatchButtons: HTMLButtonElement[] = [];

function effectsEnabled(): boolean {
  return els.effects.checked;
}

function showError(msg: string | null) {
  if (!msg) {
    els.error.hidden = true;
    els.error.textContent = "";
    return;
  }
  els.error.hidden = false;
  els.error.textContent = msg;
}

function markCurrentSwatch() {
  swatchButtons.forEach((btn, i) => {
    if (i === presetIndex) btn.setAttribute("aria-current", "true");
    else btn.removeAttribute("aria-current");
  });
}

async function repaint(hex = selectedHex, brightness = Number(els.brightness.value)) {
  await paintPreview(els.canvas, hex, brightness, effectsEnabled());
}

function setBrightnessUi(pct: number) {
  els.brightness.value = String(pct);
  els.brightnessVal.textContent = String(pct);
}

function revertBrightnessUi() {
  setBrightnessUi(confirmedBrightness);
  void repaint(selectedHex, confirmedBrightness);
}

async function refreshStatus() {
  const s = await invoke<StatusDto>("get_status");
  const locale = resolveLocale();
  els.status.textContent = `${s.base_hex} · ${s.brightness}% · ${t("Power", locale)}: ${s.power} · ${t("Mode", locale)}: ${s.mode} · ${t("Backend", locale)}: ${s.backend}`;
  selectedHex = s.base_hex;
  confirmedBrightness = s.brightness;
  brightnessPending = false;
  setBrightnessUi(s.brightness);
  const idx = PRESETS.findIndex((p) => p.hex === selectedHex);
  if (idx >= 0) presetIndex = idx;
  markCurrentSwatch();
  await repaint(selectedHex, s.brightness);
  if (!firstPaintLogged) {
    firstPaintLogged = true;
    console.info(`[ilutex-gui] first_status_paint_ms=${performance.now().toFixed(1)}`);
  }
}

async function setColor(hex: string) {
  await invoke("set_color", { hex });
  selectedHex = hex.replace(/^#/, "");
  const idx = PRESETS.findIndex((p) => p.hex === selectedHex);
  if (idx >= 0) presetIndex = idx;
  markCurrentSwatch();
  await refreshStatus();
}

function commitBrightness(pct: number) {
  brightnessPending = true;
  void invoke("set_brightness", { pct })
    .then(() => refreshStatus())
    .catch((e) => {
      brightnessPending = false;
      revertBrightnessUi();
      showError(String(e));
    });
}

function nudgeBrightness(delta: number) {
  const next = Math.max(0, Math.min(100, confirmedBrightness + delta));
  setBrightnessUi(next);
  void repaint(selectedHex, next);
  commitBrightness(next);
}

function wireSwatches() {
  PRESETS.forEach((p, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "swatch";
    btn.style.backgroundColor = `#${p.hex}`;
    btn.title = p.name;
    btn.setAttribute("aria-label", p.name);
    btn.addEventListener("click", () => {
      presetIndex = i;
      markCurrentSwatch();
      void setColor(p.hex).catch((e) => showError(String(e)));
    });
    els.grid.appendChild(btn);
    swatchButtons.push(btn);
  });
  markCurrentSwatch();
}

function wireActions() {
  els.fix.addEventListener("click", () => {
    void setColor(selectedHex).catch((e) => showError(String(e)));
  });
  els.breathe.addEventListener("click", () => {
    void invoke("run_animation", { mode: "breathe" })
      .then(refreshStatus)
      .catch((e) => showError(String(e)));
  });
  els.rainbow.addEventListener("click", () => {
    void invoke("run_animation", { mode: "rainbow" })
      .then(refreshStatus)
      .catch((e) => showError(String(e)));
  });
  els.restore.addEventListener("click", () => {
    void invoke("restore_color")
      .then(refreshStatus)
      .catch((e) => showError(String(e)));
  });
  els.off.addEventListener("click", () => {
    void invoke("power_off")
      .then(refreshStatus)
      .catch((e) => showError(String(e)));
  });
  let debounce: number | undefined;
  els.brightness.addEventListener("input", () => {
    const v = Number(els.brightness.value);
    els.brightnessVal.textContent = String(v);
    void repaint(selectedHex, v);
    window.clearTimeout(debounce);
    debounce = window.setTimeout(() => commitBrightness(v), 150);
  });
}

type PrefsDto = {
  theme: string;
  effects: boolean;
  restore_on_login: boolean;
  autostart: boolean;
};

function applyTheme(theme: string) {
  document.documentElement.dataset.theme =
    theme === "light" || theme === "dark" ? theme : "";
}

async function loadPrefs() {
  const p = await invoke<PrefsDto>("get_prefs");
  applyTheme(p.theme);
  els.effects.checked = p.effects;
  (document.getElementById("pref-restore") as HTMLInputElement).checked =
    p.restore_on_login;
  (document.getElementById("pref-autostart") as HTMLInputElement).checked = p.autostart;
  (document.getElementById("pref-theme") as HTMLSelectElement).value = p.theme;
}

async function savePrefsFromUi() {
  const dto: PrefsDto = {
    theme: (document.getElementById("pref-theme") as HTMLSelectElement).value,
    effects: els.effects.checked,
    restore_on_login: (document.getElementById("pref-restore") as HTMLInputElement)
      .checked,
    autostart: (document.getElementById("pref-autostart") as HTMLInputElement).checked,
  };
  const saved = await invoke<PrefsDto>("set_prefs", dto);
  applyTheme(saved.theme);
  els.effects.checked = saved.effects;
  await repaint();
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || el.isContentEditable;
}

function showHelp() {
  applyI18n(els.help);
  if (!els.help.open) els.help.showModal();
}

async function quitApp() {
  if (brightnessPending || Number(els.brightness.value) !== confirmedBrightness) {
    if (!window.confirm(t("QuitConfirm"))) return;
  }
  await getCurrentWindow().close();
}

function selectPresetByIndex(index: number) {
  if (index < 0 || index >= PRESETS.length) return;
  presetIndex = index;
  markCurrentSwatch();
  void setColor(PRESETS[index].hex).catch((e) => showError(String(e)));
}

function wireShortcuts() {
  els.helpClose.addEventListener("click", () => els.help.close());
  els.help.addEventListener("cancel", () => els.help.close());

  window.addEventListener("keydown", (ev) => {
    if (els.help.open) {
      if (ev.key === "?" || (ev.key === "/" && ev.shiftKey) || ev.key === "Escape") {
        if (ev.key !== "Escape") {
          ev.preventDefault();
          els.help.close();
        }
      }
      return;
    }

    if (isTypingTarget(ev.target) && ev.key !== "?" && !(ev.key === "/" && ev.shiftKey)) {
      // Range/select keep their keys; still allow help and quit.
      if (ev.key !== "q" && ev.key !== "Q" && ev.key !== "?" && !(ev.key === "/" && ev.shiftKey)) {
        return;
      }
    }

    if (ev.key === "?" || (ev.key === "/" && ev.shiftKey)) {
      ev.preventDefault();
      showHelp();
      return;
    }

    if (ev.key === "q" || ev.key === "Q") {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      ev.preventDefault();
      void quitApp().catch((e) => showError(String(e)));
      return;
    }

    if (ev.ctrlKey && !ev.altKey && !ev.metaKey && /^[1-9]$/.test(ev.key)) {
      ev.preventDefault();
      selectPresetByIndex(Number(ev.key) - 1);
      return;
    }

    if (ev.key === "Enter" || ev.key === " ") {
      if (isTypingTarget(ev.target)) return;
      ev.preventDefault();
      void setColor(selectedHex).catch((e) => showError(String(e)));
      return;
    }

    if (ev.key === "+" || ev.key === "=") {
      ev.preventDefault();
      nudgeBrightness(5);
      return;
    }
    if (ev.key === "-" || ev.key === "_") {
      ev.preventDefault();
      nudgeBrightness(-5);
      return;
    }

    if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
      if (isTypingTarget(ev.target)) return;
      ev.preventDefault();
      selectPresetByIndex((presetIndex + 1) % PRESETS.length);
      return;
    }
    if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
      if (isTypingTarget(ev.target)) return;
      ev.preventDefault();
      selectPresetByIndex((presetIndex - 1 + PRESETS.length) % PRESETS.length);
    }
  });
}

function wirePrefs() {
  ["pref-effects", "pref-restore", "pref-autostart", "pref-theme"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => {
      void savePrefsFromUi().catch((e) => showError(String(e)));
    });
  });
  document.getElementById("btn-perm-help")?.addEventListener("click", () => {
    void invoke<string>("permission_help").then((text) => showError(text));
  });
}

applyI18n(document);
wireSwatches();
wireActions();
wirePrefs();
wireShortcuts();
void loadPrefs()
  .then(() => refreshStatus())
  .catch((e) => showError(String(e)));
