export type Preset = { name: string; hex: string };

/** Diez predefinidos con nombre; el negro lo cubre «Apagar». */
export const PRESETS: Preset[] = [
  { name: "White", hex: "ffffff" },
  { name: "Tungsten", hex: "ffb86b" },
  { name: "Orange", hex: "ff7800" },
  { name: "Red", hex: "ff0000" },
  { name: "Pink", hex: "ff50a0" },
  { name: "Purple", hex: "a000ff" },
  { name: "Ultraviolet", hex: "7c6cff" },
  { name: "Blue", hex: "0000ff" },
  { name: "Cyan", hex: "00ffff" },
  { name: "Green", hex: "00ff00" },
];
