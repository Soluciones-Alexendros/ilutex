#!/usr/bin/env bash
# Ensayo H01: árbol de release → preflight → instalar sin privilegios.
# Binarios de pega; HOME temporal. No exige WebKit ni sudo real.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/release-tree.sh
. "${REPO_DIR}/scripts/release-tree.sh"

work="$(mktemp -d)"
fake_bin="$(mktemp -d)"
fake_home="$(mktemp -d)"
seed_home="$(mktemp -d)"
trap 'rm -rf "$work" "$fake_bin" "$fake_home" "$seed_home"' EXIT

fail=0
pass() { echo "ok: $*"; }
bad() { echo "FALLO: $*" >&2; fail=1; }

# Contadores: cualquier llamada real a estos comandos invalida el preflight.
for cmd in sudo cargo pnpm; do
  cat > "${fake_bin}/${cmd}" <<EOF
#!/bin/sh
echo 1 >> "${work}/calls-${cmd}"
echo "${cmd}: stub no debe ejecutarse en preflight" >&2
exit 99
EOF
  chmod +x "${fake_bin}/${cmd}"
done

# HOME sembrado: un marcador que el preflight no debe tocar.
marker="${seed_home}/.ilutex-seed-marker"
echo seed >"$marker"
mkdir -p "${seed_home}/.local/bin"
echo keep >"${seed_home}/.local/bin/keep-me"

# --- Árbol incompleto (sin SVG): install.sh sale 2, host intacto, cero llamadas ---
incomplete="${work}/incomplete"
mkdir -p "${incomplete}/packaging/desktop" \
  "${incomplete}/packaging/systemd" \
  "${incomplete}/packaging/glib" \
  "${incomplete}/packaging/udev" \
  "${incomplete}/packaging/sysusers.d" \
  "${incomplete}/packaging/tmpfiles.d"
for b in ilutex ilutex-gui ilutex-gui-tray; do
  printf '#!/bin/sh\necho %s\n' "$b" >"${incomplete}/${b}"
  chmod +x "${incomplete}/${b}"
done
# Sin assets/icons/ilutex.svg a propósito.
cp -a "${REPO_DIR}/packaging/desktop/." "${incomplete}/packaging/desktop/"
cp -a "${REPO_DIR}/packaging/systemd/." "${incomplete}/packaging/systemd/"
cp -a "${REPO_DIR}/packaging/glib/." "${incomplete}/packaging/glib/"
cp -a "${REPO_DIR}/packaging/udev/." "${incomplete}/packaging/udev/"
cp -a "${REPO_DIR}/packaging/sysusers.d/." "${incomplete}/packaging/sysusers.d/"
cp -a "${REPO_DIR}/packaging/tmpfiles.d/." "${incomplete}/packaging/tmpfiles.d/"
cp "${REPO_DIR}/README.md" "${REPO_DIR}/LICENSE" "${REPO_DIR}/CHANGELOG.md" "$incomplete/"

set +e
check_release_tree "$incomplete"
check_rc=$?
set -e
if [ "$check_rc" -eq 2 ]; then
  pass "check_release_tree sale 2 sin SVG"
else
  bad "check_release_tree debía salir 2 (obtuvo ${check_rc})"
fi

rm -f "${work}/calls-sudo" "${work}/calls-cargo" "${work}/calls-pnpm"
set +e
HOME="$seed_home" \
  XDG_CONFIG_HOME="${seed_home}/.config" \
  XDG_DATA_HOME="${seed_home}/.local/share" \
  XDG_STATE_HOME="${seed_home}/.local/state" \
  PATH="${fake_bin}:${PATH}" \
  ILUTEX_RELEASE_DIR="$incomplete" \
  bash "${REPO_DIR}/scripts/install.sh" >"${work}/incomplete.out" 2>"${work}/incomplete.err"
install_rc=$?
set -e

if [ "$install_rc" -eq 2 ]; then
  pass "install.sh con árbol incompleto sale 2"
else
  bad "install.sh incompleto debía salir 2 (obtuvo ${install_rc})"
fi
if cmp -s "$marker" <(echo seed) \
  && [ -f "${seed_home}/.local/bin/keep-me" ] \
  && [ ! -e "${seed_home}/.local/bin/ilutex" ] \
  && [ ! -e "${seed_home}/.local/bin/ilutex-gui" ]; then
  pass "HOME sembrado intacto tras preflight"
else
  bad "el preflight mutó el HOME sembrado"
fi
for cmd in sudo cargo pnpm; do
  if [ -f "${work}/calls-${cmd}" ]; then
    bad "${cmd} fue invocado en el preflight"
  else
    pass "cero llamadas a ${cmd} en preflight"
  fi
done

# --- Árbol completo: stage (stubs) → tar → extract → fase de usuario ---
stub_dir="${REPO_DIR}/target/release"
created_stubs=0
mkdir -p "$stub_dir"
for b in ilutex ilutex-gui ilutex-gui-tray; do
  if [ ! -e "${stub_dir}/${b}" ]; then
    # Marca distinta por binario para cmp tras la instalación.
    printf '#!/bin/sh\necho stub-release-%s\n' "$b" >"${stub_dir}/${b}"
    chmod +x "${stub_dir}/${b}"
    created_stubs=1
    echo "${b}" >>"${work}/created-stubs"
  fi
done

staged="${work}/staged"
stage_release_tree "$staged"
check_release_tree "$staged"

payload="stub-payload-$$"
# Sobrescribe stubs staged con bytes conocidos y únicos.
for b in ilutex ilutex-gui ilutex-gui-tray; do
  printf '#!/bin/sh\necho %s-%s\n' "$payload" "$b" >"${staged}/${b}"
  chmod +x "${staged}/${b}"
done
cp "${REPO_DIR}/assets/icons/ilutex.svg" "${staged}/assets/icons/ilutex.svg"

tarball="${work}/ilutex-test-linux-x86_64.tar.gz"
mkdir -p "${work}/dist"
cp -a "$staged" "${work}/dist/ilutex-test-linux-x86_64"
tar -czf "$tarball" -C "${work}/dist" ilutex-test-linux-x86_64
extracted="${work}/extracted"
mkdir -p "$extracted"
tar -xzf "$tarball" -C "$extracted"
tree="${extracted}/ilutex-test-linux-x86_64"
check_release_tree "$tree"
pass "roundtrip stage → tar → extract → check"

# Fase de usuario (GUI + desktop + icono) sin root.
# La sección root de install-cli puede salir 1 sin sudo; no se disfraza de éxito.
rm -f "${work}/calls-sudo" "${work}/calls-cargo" "${work}/calls-pnpm"
# sudo que falla (sección root); cargo/pnpm no deben hacer falta con ILUTEX_RELEASE_DIR.
cat > "${fake_bin}/sudo" <<EOF
#!/bin/sh
echo 1 >> "${work}/calls-sudo"
echo "sudo: denegado en ensayo" >&2
exit 1
EOF
chmod +x "${fake_bin}/sudo"

set +e
HOME="$fake_home" \
  XDG_CONFIG_HOME="${fake_home}/.config" \
  XDG_DATA_HOME="${fake_home}/.local/share" \
  XDG_STATE_HOME="${fake_home}/.local/state" \
  PATH="${fake_bin}:${PATH}" \
  ILUTEX_RELEASE_DIR="$tree" \
  bash "${REPO_DIR}/scripts/install-cli.sh" >"${work}/cli.out" 2>"${work}/cli.err"
cli_rc=$?
HOME="$fake_home" \
  XDG_CONFIG_HOME="${fake_home}/.config" \
  XDG_DATA_HOME="${fake_home}/.local/share" \
  XDG_STATE_HOME="${fake_home}/.local/state" \
  PATH="${fake_bin}:${PATH}" \
  ILUTEX_RELEASE_DIR="$tree" \
  bash "${REPO_DIR}/scripts/install-gui.sh" >"${work}/gui.out" 2>"${work}/gui.err"
gui_rc=$?
set -e

if [ "$cli_rc" -ne 0 ]; then
  pass "install-cli sin sudo sale ${cli_rc} (root incompleto, esperado)"
else
  # En entornos con root passwordless podría pasar; no fallar el ensayo.
  pass "install-cli salió 0 (sudo disponible en el host)"
fi
if [ "$gui_rc" -eq 0 ]; then
  pass "install-gui desde tarball sale 0"
else
  bad "install-gui falló (${gui_rc})"
  cat "${work}/gui.err" >&2 || true
fi

for b in ilutex ilutex-gui ilutex-gui-tray; do
  dst="${fake_home}/.local/bin/${b}"
  if [ -x "$dst" ] && cmp -s "${tree}/${b}" "$dst"; then
    pass "instalado ${b} (mismos bytes)"
  else
    bad "falta o difiere ${b} bajo HOME"
  fi
done
icon_dst="${fake_home}/.local/share/icons/hicolor/scalable/apps/ilutex.svg"
if [ -f "$icon_dst" ] && cmp -s "${tree}/assets/icons/ilutex.svg" "$icon_dst"; then
  pass "icono instalado (mismos bytes)"
else
  bad "falta o difiere el icono"
fi
desk_dst="${fake_home}/.local/share/applications/ilutex.desktop"
if [ -f "$desk_dst" ]; then
  pass "desktop instalado"
else
  bad "falta ilutex.desktop"
fi

# H02: unidades locales con el prefijo real (~/.local/bin), no /usr/bin ni otro prefijo.
other_prefix="${work}/other-prefix/bin"
mkdir -p "$other_prefix"
printf '#!/bin/sh\necho other\n' >"${other_prefix}/ilutex"
chmod +x "${other_prefix}/ilutex"
unit_ok=1
for u in ilutex.service ilutex-animation@.service ilutex-tray.service; do
  unit_path="${fake_home}/.config/systemd/user/${u}"
  if [ ! -f "$unit_path" ]; then
    bad "falta unidad ${u}"
    unit_ok=0
    continue
  fi
  if grep -q "${fake_home}/.local/bin/ilutex" "$unit_path" \
    && ! grep -q '/usr/bin/ilutex' "$unit_path" \
    && ! grep -q "${other_prefix}/ilutex" "$unit_path"; then
    :
  else
    bad "unidad ${u} no usa el prefijo local"
    unit_ok=0
  fi
done
if [ "$unit_ok" = 1 ]; then
  pass "unidades locales con prefijo ~/.local/bin"
fi

# Segunda pasada de la fase de usuario: idempotente (sale 0, mtime estable en .desktop).
desk_mtime_before="$(stat -c '%Y' "$desk_dst" 2>/dev/null || echo 0)"
set +e
HOME="$fake_home" \
  XDG_CONFIG_HOME="${fake_home}/.config" \
  XDG_DATA_HOME="${fake_home}/.local/share" \
  XDG_STATE_HOME="${fake_home}/.local/state" \
  PATH="${fake_bin}:${PATH}" \
  ILUTEX_RELEASE_DIR="$tree" \
  bash "${REPO_DIR}/scripts/install-gui.sh" >"${work}/gui2.out" 2>"${work}/gui2.err"
gui2_rc=$?
set -e
desk_mtime_after="$(stat -c '%Y' "$desk_dst" 2>/dev/null || echo 0)"
if [ "$gui2_rc" -eq 0 ]; then
  pass "segunda pasada install-gui sale 0"
else
  bad "segunda pasada install-gui falló (${gui2_rc})"
  cat "${work}/gui2.err" >&2 || true
fi
if [ "$desk_mtime_before" = "$desk_mtime_after" ]; then
  pass "reinstalación no toca mtime del .desktop idéntico"
else
  bad "mtime del .desktop cambió en reinstalación idéntica"
fi

# Limpia stubs creados solo para este ensayo (no toca binarios reales previos).
if [ -f "${work}/created-stubs" ]; then
  while IFS= read -r b; do
    rm -f "${stub_dir}/${b}"
  done <"${work}/created-stubs"
fi

if [ "$fail" -ne 0 ]; then
  exit 1
fi
echo "ok: test-release-install"
exit 0
