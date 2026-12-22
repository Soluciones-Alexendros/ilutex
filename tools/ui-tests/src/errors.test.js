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
const out = mkdtempSync(join(tmpdir(), "ilutex-errors-"));
const tscJs = join(desktop, "node_modules/typescript/lib/tsc.js");

const tsc = spawnSync(
  process.execPath,
  [
    tscJs,
    join(desktop, "src/errors.ts"),
    join(desktop, "src/i18n.ts"),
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
    "--lib",
    "ES2022,DOM",
  ],
  { cwd: desktop, encoding: "utf8" },
);

if (tsc.status !== 0) {
  console.error(tsc.stdout, tsc.stderr);
  throw new Error("tsc errors.ts falló");
}

const require = createRequire(import.meta.url);
const { parseInvokeError, errorCopy } = require(join(out, "errors.js"));

test.after(() => {
  rmSync(out, { recursive: true, force: true });
});

test("parseInvokeError acepta objeto, JSON y prefijo estable", () => {
  assert.deepEqual(parseInvokeError({ code: "escritor.ocupado", detail: "lock" }), {
    code: "escritor.ocupado",
    detail: "lock",
  });
  assert.equal(
    parseInvokeError('{"code":"teclado.no_encontrado","detail":"usb"}').code,
    "teclado.no_encontrado",
  );
  assert.deepEqual(parseInvokeError("acceso.grupo_ausente: falta el grupo"), {
    code: "acceso.grupo_ausente",
    detail: "falta el grupo",
  });
});

test("parseInvokeError no scrapea texto libre", () => {
  assert.equal(parseInvokeError("foo: bar").code, "desconocido");
  assert.equal(parseInvokeError("Permission denied").code, "desconocido");
  assert.equal(parseInvokeError(null).code, "desconocido");
  assert.equal(parseInvokeError(undefined).detail, "");
});

test("errorCopy usa el catálogo, no el detalle crudo", () => {
  const es = errorCopy("teclado.no_encontrado", "es");
  assert.equal(es.title, "No encuentro el teclado");
  assert.equal(errorCopy("no-existe", "en").title, "Something went wrong");
  assert.equal(errorCopy("estado.esquema_futuro", "es").title.includes("versión"), true);
});
