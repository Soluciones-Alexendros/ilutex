import { invoke } from "@tauri-apps/api/core";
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
};

let selectedHex = "ff7800";
let firstPaintLogged = false;

function showError(msg: string | null) {
  if (!msg) {
    els.error.hidden = true;
    els.error.textContent = "";
    return;
  }
  els.error.hidden = false;
  els.error.textContent = msg;
}

async function refreshStatus() {
  const s = await invoke<StatusDto>("get_status");
  const locale = resolveLocale();
  els.status.textContent = `${s.base_hex} · ${s.brightness}% · ${t("Power", locale)}: ${s.power} · ${t("Mode", locale)}: ${s.mode} · ${t("Backend", locale)}: ${s.backend}`;
  selectedHex = s.base_hex;
  els.brightness.value = String(s.brightness);
  els.brightnessVal.textContent = String(s.brightness);
  await paintPreview(els.canvas, selectedHex, s.brightness);
  if (!firstPaintLogged) {
    firstPaintLogged = true;
    console.info(`[ilutex-gui] first_status_paint_ms=${performance.now().toFixed(1)}`);
  }
}

async function setColor(hex: string) {
  await invoke("set_color", { hex });
  selectedHex = hex.replace(/^#/, "");
  await refreshStatus();
}

function wireSwatches() {
  PRESETS.forEach((p) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "swatch";
    btn.style.backgroundColor = `#${p.hex}`;
    btn.title = p.name;
    btn.setAttribute("aria-label", p.name);
    btn.addEventListener("click", () => {
      void setColor(p.hex).catch((e) => showError(String(e)));
    });
    els.grid.appendChild(btn);
  });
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
    void paintPreview(els.canvas, selectedHex, v);
    window.clearTimeout(debounce);
    debounce = window.setTimeout(() => {
      void invoke("set_brightness", { pct: v })
        .then(refreshStatus)
        .catch((e) => showError(String(e)));
    }, 150);
  });
}

applyI18n(document);
wireSwatches();
wireActions();
void refreshStatus().catch((e) => showError(String(e)));