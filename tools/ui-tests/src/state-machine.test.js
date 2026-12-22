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
const src = join(desktop, "src/state-machine.ts");
const out = mkdtempSync(join(tmpdir(), "ilutex-state-machine-"));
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
  throw new Error("tsc state-machine.ts falló");
}

const require = createRequire(import.meta.url);
const { deriveUiState, stateI18nKey } = require(join(out, "state-machine.js"));

test.after(() => {
  rmSync(out, { recursive: true, force: true });
});

const hid = {
  base_hex: "ff0000",
  brightness: 40,
  power: "on",
  mode: "fijar",
  backend: "hid",
};

test("sin status: teclado ausente o acceso si hay otro código", () => {
  const base = { pending: false, applying: false };
  assert.equal(
    deriveUiState({ status: null, errorCode: null, ...base }),
    "no_keyboard",
  );
  assert.equal(
    deriveUiState({ status: null, errorCode: "desconocido", ...base }),
    "no_access",
  );
});

test("códigos de teclado y acceso ganan al status", () => {
  const flags = { pending: true, applying: true };
  assert.equal(
    deriveUiState({ status: hid, errorCode: "teclado.no_encontrado", ...flags }),
    "no_keyboard",
  );
  assert.equal(
    deriveUiState({
      status: hid,
      errorCode: "dispositivo.desconectado",
      pending: false,
      applying: false,
    }),
    "no_keyboard",
  );
  for (const code of [
    "acceso.hidraw_denegado",
    "acceso.grupo_ausente",
    "acceso.directorio_modo",
  ]) {
    assert.equal(
      deriveUiState({ status: hid, errorCode: code, pending: false, applying: false }),
      "no_access",
    );
  }
});

test("simulación antes que pendiente o aplicando", () => {
  assert.equal(
    deriveUiState({
      status: { ...hid, backend: "mock" },
      errorCode: null,
      pending: true,
      applying: true,
    }),
    "simulation",
  );
});

test("prioridad aplicar, pendiente, apagado y modo", () => {
  assert.equal(
    deriveUiState({ status: hid, errorCode: null, pending: true, applying: true }),
    "applying",
  );
  assert.equal(
    deriveUiState({
      status: { ...hid, power: "off", mode: "breathe" },
      errorCode: null,
      pending: true,
      applying: false,
    }),
    "pending",
  );
  assert.equal(
    deriveUiState({
      status: { ...hid, power: "off" },
      errorCode: null,
      pending: false,
      applying: false,
    }),
    "off",
  );
  assert.equal(
    deriveUiState({
      status: { ...hid, mode: "rainbow" },
      errorCode: "desconocido",
      pending: false,
      applying: false,
    }),
    "rainbow",
  );
  for (const mode of ["breathe", "breathing", "animacion"]) {
    assert.equal(
      deriveUiState({
        status: { ...hid, mode },
        errorCode: null,
        pending: false,
        applying: false,
      }),
      "breathing",
    );
  }
  assert.equal(
    deriveUiState({
      status: hid,
      errorCode: "desconocido",
      pending: false,
      applying: false,
    }),
    "applied",
  );
});

test("stateI18nKey cubre cada estado visible", () => {
  const expected = {
    no_keyboard: "StateNoKeyboard",
    no_access: "StateNoAccess",
    applied: "StateApplied",
    pending: "StatePending",
    applying: "StateApplying",
    breathing: "StateBreathing",
    rainbow: "StateRainbow",
    off: "StateOff",
    simulation: "StateSimulation",
  };
  for (const [state, key] of Object.entries(expected)) {
    assert.equal(stateI18nKey(state), key);
  }
});
