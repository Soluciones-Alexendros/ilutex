import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const src = join(repo, "apps/desktop/src/v2/state.ts");
const out = mkdtempSync(join(tmpdir(), "ilutex-state-"));

const tsc = spawnSync(
  "pnpm",
  [
    "exec",
    "tsc",
    src,
    "--outDir",
    out,
    "--module",
    "commonjs",
    "--target",
    "ES2022",
    "--moduleResolution",
    "node",
    "--esModuleInterop",
    "--skipLibCheck",
  ],
  { cwd: join(repo, "apps/desktop"), encoding: "utf8" },
);

if (tsc.status !== 0) {
  console.error(tsc.stdout, tsc.stderr);
  throw new Error("tsc state.ts falló");
}

const require = createRequire(import.meta.url);
const {
  reduce,
  initialState,
  dirty,
  assertErrorTableComplete,
  ERROR_TABLE,
  mapBackendCode,
  previewOpacity,
  hexSyntaxOk,
} = require(join(out, "state.js"));

test.after(() => {
  rmSync(out, { recursive: true, force: true });
});

test("ERROR_TABLE exhaustiva", () => {
  assertErrorTableComplete();
  assert.equal(Object.keys(ERROR_TABLE).length, 6);
});

test("draft marca dirty hasta apply_ok", () => {
  let s = initialState();
  s = reduce(s, {
    type: "status",
    device: "connected",
    applied: { color: "ff0000", brightness: 50, effect: "solid" },
  });
  assert.equal(dirty(s), false);
  s = reduce(s, { type: "draft", patch: { brightness: 60 } });
  assert.equal(dirty(s), true);
  s = reduce(s, {
    type: "apply_ok",
    applied: { color: "ff0000", brightness: 60, effect: "solid" },
    at: 1,
  });
  assert.equal(dirty(s), false);
});

test("conflicto externo con dirty", () => {
  let s = initialState();
  s = reduce(s, {
    type: "status",
    device: "connected",
    applied: { color: "00ff00", brightness: 100, effect: "solid" },
  });
  s = reduce(s, { type: "draft", patch: { color: "0000ff" } });
  s = reduce(s, {
    type: "external",
    applied: { color: "ffffff", brightness: 10, effect: "solid" },
  });
  assert.ok(s.externalConflict);
  s = reduce(s, { type: "take_external" });
  assert.equal(s.draft.color, "ffffff");
  assert.equal(s.externalConflict, null);
});

test("mapBackendCode", () => {
  assert.equal(mapBackendCode("acceso.grupo_ausente").code, "PERMISSION_DENIED");
  assert.equal(mapBackendCode("escritor.ocupado").code, "WRITER_BUSY");
  assert.equal(mapBackendCode("teclado.no_encontrado").code, "NO_DEVICE");
});

test("previewOpacity suelo y techo", () => {
  assert.ok(previewOpacity(0) >= 0.15);
  assert.ok(previewOpacity(100) <= 1.0001);
  assert.ok(previewOpacity(19) < previewOpacity(50));
});

test("hexSyntaxOk", () => {
  assert.equal(hexSyntaxOk("#7C6CFF"), true);
  assert.equal(hexSyntaxOk("7c6cff"), true);
  assert.equal(hexSyntaxOk("red"), false);
  assert.equal(hexSyntaxOk(""), false);
});
