#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const roots = [
  join(repo, "apps/desktop/src"),
];

const BAD = /\.innerHTML\s*=/;
let failed = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === "vendor" || name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      walk(p);
      continue;
    }
    if (!/\.(ts|js|html)$/.test(name)) continue;
    const text = readFileSync(p, "utf8");
    if (BAD.test(text)) {
      console.error(`check-no-innerhtml: FAIL: ${relative(repo, p)}`);
      failed += 1;
    }
  }
}

for (const r of roots) walk(r);
if (failed) process.exit(1);
console.log("check-no-innerhtml: ok");
