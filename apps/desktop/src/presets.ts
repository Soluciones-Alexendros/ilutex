export type Preset = { name: string; hex: string };

/** Diez predefinidos con nombre; el negro lo cubre «Apagar». */
export const PRESETS: Preset[] = [
  { name: "PresetWhite", hex: "ffffff" },
  { name: "PresetTungsten", hex: "ffb86b" },
  { name: "PresetOrange", hex: "ff7800" },
  { name: "PresetRed", hex: "ff0000" },
  { name: "PresetPink", hex: "ff50a0" },
  { name: "PresetPurple", hex: "a000ff" },
  { name: "PresetUltraviolet", hex: "7c6cff" },
  { name: "PresetBlue", hex: "0000ff" },
  { name: "PresetCyan", hex: "00ffff" },
  { name: "PresetGreen", hex: "00ff00" },
];
