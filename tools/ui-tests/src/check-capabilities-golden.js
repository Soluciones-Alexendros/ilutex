#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "../../..");
const actualPath = join(
  repo,
  "apps/desktop/src-tauri/capabilities/default.json",
);
const goldenPath = join(here, "../goldens/capabilities.default.json");

const actual = JSON.parse(readFileSync(actualPath, "utf8"));
const golden = JSON.parse(readFileSync(goldenPath, "utf8"));

function normalize(doc) {
  const { $schema: _s, ...rest } = doc;
  return {
    ...rest,
    permissions: [...(rest.permissions || [])].sort(),
  };
}

const a = JSON.stringify(normalize(actual));
const g = JSON.stringify(normalize(golden));
if (a !== g) {
  console.error("check-capabilities: FAIL: capabilities/default.json ≠ golden");
  console.error("actual:", a);
  console.error("golden:", g);
  process.exit(1);
}
console.log("check-capabilities: ok");
