import { invoke } from "@tauri-apps/api/core";

type RgbDto = { r: number; g: number; b: number };

export async function paintPreview(
  canvas: HTMLCanvasElement,
  hex: string,
  brightness: number,
): Promise<void> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const rgb = await invoke<RgbDto>("preview_scaled", { hex, brightness });
  const { r, g, b } = rgb;
  const grd = ctx.createRadialGradient(
    canvas.width * 0.5,
    canvas.height * 0.55,
    8,
    canvas.width * 0.5,
    canvas.height * 0.55,
    canvas.width * 0.48,
  );
  grd.addColorStop(0, `rgb(${r},${g},${b})`);
  grd.addColorStop(1, `rgb(${Math.floor(r * 0.15)},${Math.floor(g * 0.15)},${Math.floor(b * 0.15)})`);
  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}