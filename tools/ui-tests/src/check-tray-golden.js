#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const src = readFileSync(join(repo, "crates/ilutex-tray/src/main.rs"), "utf8");
const golden = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../goldens/tray-menu.txt"),
  "utf8",
)
  .trim()
  .split("\n")
  .filter(Boolean);

for (const label of golden) {
  if (!src.includes(`"${label}"`)) {
    console.error(`check-tray-golden: FAIL: falta etiqueta ${label}`);
    process.exit(1);
  }
}
console.log("check-tray-golden: ok");
