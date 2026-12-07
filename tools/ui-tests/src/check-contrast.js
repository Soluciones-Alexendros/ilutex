#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { contrastRatio } from "./oklch.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pairs = JSON.parse(readFileSync(join(root, "contrast-pairs.json"), "utf8"));

let failed = 0;
for (const [theme, groups] of Object.entries(pairs.themes)) {
  const resolved = pairs.resolved[theme];
  if (!resolved) {
    console.error(`check-contrast: FAIL: tema sin resolved: ${theme}`);
    failed += 1;
    continue;
  }
  for (const kind of ["text", "ui"]) {
    for (const row of groups[kind] || []) {
      const [fgTok, bgTok, min] = row;
      const fg = resolved[fgTok];
      const bg = resolved[bgTok];
      if (!fg || !bg) {
        console.error(
          `check-contrast: FAIL: ${theme} ${kind} token ausente ${fgTok}/${bgTok}`,
        );
        failed += 1;
        continue;
      }
      const ratio = contrastRatio(fg, bg);
      if (ratio + 1e-6 < min) {
        console.error(
          `check-contrast: FAIL: ${theme} ${kind} ${fgTok} sobre ${bgTok}: ${ratio.toFixed(2)} < ${min}`,
        );
        failed += 1;
      } else {
        console.log(
          `ok: ${theme} ${kind} ${fgTok}/${bgTok} ${ratio.toFixed(2)}`,
        );
      }
    }
  }
}

if (failed) {
  process.exit(1);
}
console.log("check-contrast: ok");
