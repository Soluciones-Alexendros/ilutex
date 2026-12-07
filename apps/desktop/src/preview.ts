import { invoke } from "@tauri-apps/api/core";

type RgbDto = { r: number; g: number; b: number };

/** Pinta la vista previa escalada; el chip usa color base al 100 % vía CSSOM. */
export async function paintPreview(
  canvas: HTMLCanvasElement,
  hex: string,
  brightness: number,
  effects = true,
): Promise<void> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const rgb = await invoke<RgbDto>("preview_scaled", { hex, brightness });
  const { r, g, b } = rgb;
  // Fondo del escenario: sin literales en CSS de producto; canvas sí necesita RGB.
  ctx.fillStyle = effects
    ? "rgb(26, 26, 26)"
    : `rgb(${Math.floor(r * 0.08)},${Math.floor(g * 0.08)},${Math.floor(b * 0.08)})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!effects) {
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    const padX = canvas.width * 0.12;
    const padY = canvas.height * 0.22;
    ctx.fillRect(padX, padY, canvas.width - padX * 2, canvas.height - padY * 2);
    return;
  }
  const grd = ctx.createRadialGradient(
    canvas.width * 0.5,
    canvas.height * 0.55,
    8,
    canvas.width * 0.5,
    canvas.height * 0.55,
    canvas.width * 0.48,
  );
  grd.addColorStop(0, `rgb(${r},${g},${b})`);
  grd.addColorStop(
    1,
    `rgb(${Math.floor(r * 0.15)},${Math.floor(g * 0.15)},${Math.floor(b * 0.15)})`,
  );
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

/** Color base al 100 % en el chip (CSSOM; CSP sin estilo en línea). */
export function setChipColor(el: HTMLElement, hex: string): void {
  const h = hex.replace(/^#/, "");
  el.style.setProperty("background-color", `#${h}`);
}
