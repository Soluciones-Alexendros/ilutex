#!/usr/bin/env bash
# Ensayo H14: ILUTEX_ROOT relativa sale 2; absoluta y entorno mínimo funcionan.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
work="$(mktemp -d)"
fake_bin="$(mktemp -d)"
trap 'rm -rf "$work" "$fake_bin"' EXIT

fail=0
pass() { echo "ok: $*"; }
bad() { echo "FALLO: $*" >&2; fail=1; }

for cmd in cargo pnpm; do
  cat > "${fake_bin}/${cmd}" <<EOF
#!/bin/sh
echo 1 >> "${work}/calls-${cmd}"
echo "${cmd}: no debe ejecutarse" >&2
exit 99
EOF
  chmod +x "${fake_bin}/${cmd}"
done
# Marcador de privilegio elevado: el preflight relativo no debe invocarlo.
cat > "${fake_bin}/sudo" <<EOF
#!/bin/sh
echo 1 >> "${work}/calls-elevated"
echo "elevated: no debe ejecutarse" >&2
exit 99
EOF
chmod +x "${fake_bin}/sudo"

# --- Relativa: sale 2, cero llamadas, sin tocar rutas reales del host ---
host_marker="/tmp/ai-ilutex-root-marker-$$"
echo marker >"$host_marker"
rel="relative-root-$$"
rm -f "${work}/calls-cargo" "${work}/calls-pnpm" "${work}/calls-elevated"
set +e
HOME="$work/home-rel" \
  PATH="${fake_bin}:${PATH}" \
  ILUTEX_ROOT="$rel" \
  bash "${REPO_DIR}/scripts/install.sh" >"${work}/rel.out" 2>"${work}/rel.err"
rel_rc=$?
set -e
if [ "$rel_rc" -eq 2 ]; then
  pass "ILUTEX_ROOT relativa sale 2"
else
  bad "relativa debía salir 2 (obtuvo ${rel_rc})"
fi
if [ ! -d "${work}/home-rel/.local" ] && [ ! -d "$rel" ] && [ -f "$host_marker" ]; then
  pass "relativa no toca host ni crea el root relativo"
else
  bad "relativa mutó el entorno"
fi
for f in calls-cargo calls-pnpm calls-elevated; do
  if [ -f "${work}/${f}" ]; then
    bad "relativa invocó ${f#calls-}"
  else
    pass "relativa: cero ${f#calls-}"
  fi
done
rm -f "$host_marker"

# --- Absoluta: sale 0 y materializa el árbol offline ---
abs="${work}/root-abs"
set +e
ILUTEX_ROOT="$abs" bash "${REPO_DIR}/scripts/install.sh" >"${work}/abs.out" 2>"${work}/abs.err"
abs_rc=$?
set -e
if [ "$abs_rc" -eq 0 ] && [ -e "${abs}/run/ilutex/writer.lock" ]; then
  pass "ILUTEX_ROOT absoluta sale 0"
else
  bad "absoluta falló (rc=${abs_rc})"
  cat "${work}/abs.err" >&2 || true
fi

# --- Entorno mínimo: sin USER, PATH reducido, root absoluto ---
min_root="${work}/root-min"
set +e
env -i \
  PATH="${fake_bin}:/usr/bin:/bin" \
  HOME="${work}/home-min" \
  ILUTEX_ROOT="$min_root" \
  bash "${REPO_DIR}/scripts/install.sh" >"${work}/min.out" 2>"${work}/min.err"
min_rc=$?
set -e
if [ "$min_rc" -eq 0 ] && [ -e "${min_root}/run/ilutex/writer.lock" ]; then
  pass "entorno mínimo (sin USER) sale 0"
else
  bad "entorno mínimo falló (rc=${min_rc})"
  cat "${work}/min.err" >&2 || true
fi
if grep -qE 'USER|usermod' "${work}/min.out" "${work}/min.err" 2>/dev/null; then
  bad "offline mínimo aún menciona USER/usermod"
else
  pass "mensaje offline sin depender de USER"
fi

if [ "$fail" -ne 0 ]; then
  exit 1
fi
echo "ok: test-ilutex-root"
exit 0
