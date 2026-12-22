import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const desktop = join(repo, "apps/desktop");
const src = join(desktop, "src/v2/state.ts");
const out = mkdtempSync(join(tmpdir(), "ilutex-state-"));
// tsc del lockfile (5.9.3). `pnpm exec tsc` en paralelo puede enlazar mal el bin
// y caer en otro compilador que rechaza el tsconfig (TS5112).
const tscJs = join(desktop, "node_modules/typescript/lib/tsc.js");

const tsc = spawnSync(
  process.execPath,
  [
    tscJs,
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
  { cwd: desktop, encoding: "utf8" },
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
  mapBackendCode,
  catalogCodeFor,
  clampBrightness,
  settingsEqual,
  normalizeHex,
  isAnimatedEffect,
  isAnimationMode,
  previewOpacity,
  hexSyntaxOk,
} = require(join(out, "state.js"));

test.after(() => {
  rmSync(out, { recursive: true, force: true });
});

test("RETRYABLE exhaustiva", () => {
  assertErrorTableComplete();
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

test("mapBackendCode y catalogCodeFor", () => {
  assert.equal(mapBackendCode("acceso.grupo_ausente").code, "PERMISSION_DENIED");
  assert.equal(mapBackendCode("escritor.ocupado").code, "WRITER_BUSY");
  assert.equal(mapBackendCode("teclado.no_encontrado").code, "NO_DEVICE");
  assert.equal(
    catalogCodeFor(mapBackendCode("escritor.ocupado")),
    "escritor.ocupado",
  );
});

test("settingsEqual y normalizeHex", () => {
  assert.equal(
    settingsEqual(
      { color: "aa", brightness: 1, effect: "solid" },
      { color: "aa", brightness: 1, effect: "solid" },
    ),
    true,
  );
  assert.equal(normalizeHex("#AbCdEf"), "abcdef");
});

test("isAnimationMode", () => {
  assert.equal(isAnimationMode("breathe"), true);
  assert.equal(isAnimationMode("fijar"), false);
});

test("isAnimatedEffect", () => {
  assert.equal(isAnimatedEffect("solid"), false);
  assert.equal(isAnimatedEffect("breathe"), true);
  assert.equal(isAnimatedEffect("rainbow"), true);
});

test("clampBrightness", () => {
  assert.equal(clampBrightness(-5), 0);
  assert.equal(clampBrightness(37), 37);
  assert.equal(clampBrightness(150), 100);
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
