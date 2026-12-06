#!/usr/bin/env node
// H17: installWriterLock no anuncia éxito si falla un paso; omisiones udev≠candado.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const INSTALL_JS = path.join(ROOT, 'npm', 'install.js');

let fail = 0;
function ok(msg) {
  console.log(`OK: ${msg}`);
}
function bad(msg) {
  console.error(`FALLO: ${msg}`);
  fail = 1;
}

function withEnv(env, fn) {
  const prev = {};
  for (const [k, v] of Object.entries(env)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    try {
      delete require.cache[require.resolve(INSTALL_JS)];
    } catch {
      // ignore
    }
  }
}

function writeFakes(binDir, lockPath, failAt) {
  // failAt: 0=none, 1=install sysusers, 2=install tmpfiles, 3=sysusers, 4=tmpfiles
  const state = path.join(binDir, 'state');
  fs.writeFileSync(state, '0');
  const sudo = path.join(binDir, 'sudo');
  fs.writeFileSync(
    sudo,
    `#!/bin/sh
set -eu
STATE="${state}"
LOCK="${lockPath}"
n=$(cat "$STATE")
n=$((n + 1))
echo "$n" > "$STATE"
# argv: -n <cmd> ...
shift
cmd="$1"
shift
case "$cmd" in
  install)
    if [ "$failAt" = "$n" ]; then exit 1; fi
    # -D -m644 src dest — no tocamos dest real; solo contamos
    exit 0
    ;;
  systemd-sysusers)
    if [ "$failAt" = "$n" ]; then exit 1; fi
    exit 0
    ;;
  systemd-tmpfiles)
    if [ "$failAt" = "$n" ]; then exit 1; fi
    mkdir -p "$(dirname "$LOCK")"
    : > "$LOCK"
    exit 0
    ;;
  *)
    exit 1
    ;;
esac
`.replaceAll('$failAt', String(failAt)),
    { mode: 0o755 }
  );
  // El script anterior no expandió failAt bien; reescribir con valor concreto.
  fs.writeFileSync(
    sudo,
    `#!/bin/sh
set -eu
STATE="${state}"
LOCK="${lockPath}"
FAIL_AT=${failAt}
n=$(cat "$STATE")
n=$((n + 1))
echo "$n" > "$STATE"
shift
cmd="$1"
shift
case "$cmd" in
  install)
    if [ "$FAIL_AT" -eq "$n" ]; then exit 1; fi
    exit 0
    ;;
  systemd-sysusers)
    if [ "$FAIL_AT" -eq "$n" ]; then exit 1; fi
    exit 0
    ;;
  systemd-tmpfiles)
    if [ "$FAIL_AT" -eq "$n" ]; then exit 1; fi
    mkdir -p "$(dirname "$LOCK")"
    : > "$LOCK"
    exit 0
    ;;
  *)
    exit 1
    ;;
esac
`,
    { mode: 0o755 }
  );
}

function captureInstallWriterLock(binDir, lockPath, extraEnv = {}) {
  const logs = { out: [], err: [] };
  const origLog = console.log;
  const origWarn = console.warn;
  console.log = (msg) => {
    logs.out.push(String(msg));
  };
  console.warn = (msg) => {
    logs.err.push(String(msg));
  };
  try {
    return withEnv(
      {
        PATH: `${binDir}${path.delimiter}${process.env.PATH || ''}`,
        ILUTEX_SKIP_UDEV: undefined,
        ILUTEX_SKIP_WRITER_LOCK: undefined,
        ILUTEX_WRITER_LOCK_PATH: lockPath,
        ...extraEnv,
      },
      () => {
        const mod = require(INSTALL_JS);
        mod.installWriterLock();
        return logs;
      }
    );
  } finally {
    console.log = origLog;
    console.warn = origWarn;
  }
}

const labels = [
  null,
  'instalar sysusers.d',
  'instalar tmpfiles.d',
  'systemd-sysusers',
  'systemd-tmpfiles',
];

for (let failAt = 1; failAt <= 4; failAt++) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ilutex-h17-'));
  const binDir = path.join(tmp, 'bin');
  const lockPath = path.join(tmp, 'run', 'ilutex', 'writer.lock');
  fs.mkdirSync(binDir, { recursive: true });
  writeFakes(binDir, lockPath, failAt);
  const logs = captureInstallWriterLock(binDir, lockPath);
  const success = logs.out.some((l) => l.includes('candado de escritura instalado'));
  const named = logs.err.some((l) => l.includes(`«${labels[failAt]}»`));
  if (success) bad(`failAt=${failAt}: anunció éxito`);
  else if (!named) bad(`failAt=${failAt}: no nombró el paso (${logs.err.join(' | ')})`);
  else ok(`fallo en paso ${failAt} (${labels[failAt]}) sin éxito falso`);
  fs.rmSync(tmp, { recursive: true, force: true });
}

// Éxito real: los cuatro comandos pasan y el candado existe.
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ilutex-h17-'));
  const binDir = path.join(tmp, 'bin');
  const lockPath = path.join(tmp, 'run', 'ilutex', 'writer.lock');
  fs.mkdirSync(binDir, { recursive: true });
  writeFakes(binDir, lockPath, 0);
  const logs = captureInstallWriterLock(binDir, lockPath);
  const success = logs.out.some((l) => l.includes('candado de escritura instalado'));
  if (!success) bad(`éxito esperado no anunciado (${logs.out} / ${logs.err})`);
  else if (!fs.existsSync(lockPath)) bad('éxito sin fichero de candado');
  else ok('éxito solo si los cuatro pasos pasan y el candado existe');
  fs.rmSync(tmp, { recursive: true, force: true });
}

// Comandos «ok» pero sin candado → no éxito.
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ilutex-h17-'));
  const binDir = path.join(tmp, 'bin');
  const lockPath = path.join(tmp, 'run', 'ilutex', 'writer.lock');
  fs.mkdirSync(binDir, { recursive: true });
  // tmpfiles no crea el lock
  fs.writeFileSync(
    path.join(binDir, 'sudo'),
    `#!/bin/sh
shift
exit 0
`,
    { mode: 0o755 }
  );
  const logs = captureInstallWriterLock(binDir, lockPath);
  const success = logs.out.some((l) => l.includes('candado de escritura instalado'));
  const missing = logs.err.some((l) => l.includes('falta') && l.includes(lockPath));
  if (success) bad('anunció éxito sin candado');
  else if (!missing) bad(`no avisó de candado ausente (${logs.err.join(' | ')})`);
  else ok('sin fichero de candado no hay éxito');
  fs.rmSync(tmp, { recursive: true, force: true });
}

// Omisiones independientes.
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ilutex-h17-'));
  const binDir = path.join(tmp, 'bin');
  const lockPath = path.join(tmp, 'run', 'ilutex', 'writer.lock');
  fs.mkdirSync(binDir, { recursive: true });
  writeFakes(binDir, lockPath, 1); // fallaría si se intentara
  const skipLock = captureInstallWriterLock(binDir, lockPath, {
    ILUTEX_SKIP_WRITER_LOCK: '1',
  });
  if (!skipLock.out.some((l) => l.includes('ILUTEX_SKIP_WRITER_LOCK=1'))) {
    bad('SKIP_WRITER_LOCK no documentado en log');
  } else if (skipLock.out.some((l) => l.includes('instalado'))) {
    bad('SKIP_WRITER_LOCK anunció instalación');
  } else ok('ILUTEX_SKIP_WRITER_LOCK omite solo el candado');

  // SKIP_UDEV ya no omite el candado: con failAt=1 debe intentar y fallar.
  const skipUdev = captureInstallWriterLock(binDir, lockPath, {
    ILUTEX_SKIP_UDEV: '1',
  });
  if (skipUdev.out.some((l) => l.includes('candado de escritura omitido'))) {
    bad('ILUTEX_SKIP_UDEV no debe omitir el candado');
  } else if (!skipUdev.err.some((l) => l.includes('instalar sysusers.d'))) {
    bad('con SKIP_UDEV el candado debería intentarse');
  } else ok('ILUTEX_SKIP_UDEV no omite el candado');
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (fail !== 0) {
  console.error('test-npm-writer-lock: fallos detectados');
  process.exit(1);
}
console.log('test-npm-writer-lock: todo bien');
