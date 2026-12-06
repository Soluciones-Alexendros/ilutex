#!/usr/bin/env bash
set -euo pipefail
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fail=0

say() { printf '%s\n' "$*"; }
ok() { say "  ok: $*"; }
bad() { say "  FALLO: $*"; fail=1; }

say "==> ilutex smoke"
if [ ! -x "${REPO_DIR}/target/release/ilutex" ]; then
  cargo build -p ilutex --locked --release --manifest-path "${REPO_DIR}/Cargo.toml" >/dev/null
fi

if "${REPO_DIR}/target/release/ilutex" --version >/dev/null; then
  ok "--version"
else
  bad "--version"
fi

if { "${REPO_DIR}/target/release/ilutex" --help 2>&1 || true; } | grep -q "brightness"; then
  ok "--help menciona brightness"
else
  bad "--help"
fi

if python3 "${REPO_DIR}/scripts/test_check_installed.py"; then
  ok "check-installed detecta CLI obsoleto o fallido en PATH"
else
  bad "check-installed en PATH"
fi

if [ -x "${REPO_DIR}/target/release/ilutex-gui" ]; then
  ok "ilutex-gui release"
else
  bad "falta target/release/ilutex-gui (ejecuta make build tras pnpm build)"
fi
if [ -x "${REPO_DIR}/target/release/ilutex-gui-tray" ]; then
  ok "ilutex-gui-tray release"
else
  bad "falta ilutex-gui-tray"
fi
if ! rg -q 'pkexec|Command::new\("sudo"\)' "${REPO_DIR}/apps/desktop/src-tauri/src" \
  --glob '!permissions.rs' 2>/dev/null; then
  ok "mesa sin pkexec/sudo"
else
  bad "pkexec/sudo en apps/desktop"
fi

if ! command -v desktop-file-validate >/dev/null 2>&1; then
  ok "desktop-file-validate no disponible, omitido"
elif desktop-file-validate "${REPO_DIR}/packaging/desktop/ilutex.desktop"; then
  ok "desktop válido"
else
  bad "desktop"
fi

if grep -q 'TAG+="uaccess"' "${REPO_DIR}/packaging/udev/70-ilutex.rules"; then
  ok "udev uaccess"
else
  bad "udev"
fi

if grep -q '/run/ilutex/writer.lock' "${REPO_DIR}/packaging/tmpfiles.d/ilutex.conf" \
  && grep -q '^g ilutex' "${REPO_DIR}/packaging/sysusers.d/ilutex.conf"; then
  ok "candado tmpfiles/sysusers"
else
  bad "candado tmpfiles/sysusers"
fi

# Instalar ≠ autorizar (KBC-01/11): no invocar usermod (documentarlo en echo sí vale).
if ! grep -E 'usermod[[:space:]]+-aG[[:space:]]+ilutex' \
      "${REPO_DIR}/scripts/install-cli.sh" "${REPO_DIR}/scripts/install.sh" \
      "${REPO_DIR}/packaging/debian/postinst" \
    | grep -vE 'echo |# ' | grep -q .; then
  ok "install/postinst sin usermod automático"
else
  bad "usermod automático (debe ser preparación explícita)"
fi

if grep -q 'Instalar no te mete en el grupo\|autorización de escritura pendiente' \
     "${REPO_DIR}/scripts/install-cli.sh"; then
  ok "install-cli.sh documenta habilitación explícita"
else
  bad "install-cli.sh sin mensaje de habilitación explícita"
fi

# G-06: instaladores separados + orquestador documentado.
if [ -x "${REPO_DIR}/scripts/install-cli.sh" ] \
  && [ -x "${REPO_DIR}/scripts/install-gui.sh" ] \
  && grep -q 'install-cli.sh' "${REPO_DIR}/scripts/install.sh" \
  && grep -q 'install-gui.sh' "${REPO_DIR}/scripts/install.sh"; then
  ok "install.sh orquesta install-cli + install-gui"
else
  bad "reparto install-cli/install-gui"
fi

# H-07: --release verifica integridad; el camino por defecto no descarga.
if grep -qE -- '--release' "${REPO_DIR}/scripts/install.sh" \
  && grep -q 'sha256sum -c SHA256SUMS --ignore-missing' "${REPO_DIR}/scripts/install.sh" \
  && grep -q 'gh attestation verify' "${REPO_DIR}/scripts/install.sh" \
  && grep -q 'sin flags.*no usa la red\|Compila e instala desde el árbol local' \
       "${REPO_DIR}/scripts/install.sh"; then
  ok "install.sh --release con SHA256SUMS/attestation"
else
  bad "install.sh --release / integridad"
fi

# udev local: origen privilegiado /usr/lib; no copiar a ~/.local para pkexec.
# La tilde es el literal a buscar, no una ruta del shell.
# shellcheck disable=SC2088
if grep -q '/usr/lib/udev/rules.d/70-ilutex.rules' "${REPO_DIR}/scripts/install-cli.sh" \
  && ! grep -qF '~/.local/share/ilutex/70-ilutex.rules' \
    "${REPO_DIR}/scripts/install-cli.sh" "${REPO_DIR}/scripts/install-gui.sh" \
    "${REPO_DIR}/scripts/install.sh"; then
  ok "install no usa ~/.local para regla udev privilegiada"
else
  bad "install udev ~/.local"
fi

if grep -q "ExecStart=/usr/bin/ilutex restore" "${REPO_DIR}/packaging/systemd/ilutex.service"; then
  ok "systemd service (/usr/bin)"
else
  bad "systemd"
fi

if grep -q "ExecStart=/usr/bin/ilutex animation" "${REPO_DIR}/packaging/systemd/ilutex-animation@.service" \
  && grep -q "ExecStopPost=/usr/bin/ilutex stop" "${REPO_DIR}/packaging/systemd/ilutex-animation@.service"; then
  ok "systemd anim (/usr/bin, stop restaura color)"
else
  bad "systemd anim"
fi

# La instalación local reescribe las rutas /usr/bin de las unidades; el
# placeholder __ILUTEX_BIN__ pertenece a las plantillas de npm.
if grep -q 'ilutex-gui-tray' "${REPO_DIR}/scripts/install-gui.sh" \
  && grep -q 'ilutex-tray.service' "${REPO_DIR}/scripts/install-gui.sh" \
  && grep -q '__ILUTEX_BIN__' "${REPO_DIR}/npm/install.js"; then
  ok "install-gui.sh instala mesa Tauri + bandeja"
else
  bad "install-gui.sh Tauri"
fi

# Bandeja: una unidad de usuario y una sola fuente de arranque.
if grep -q 'ExecStart=/usr/bin/ilutex-gui --tray' "${REPO_DIR}/packaging/systemd/ilutex-tray.service" \
  && grep -q 'WantedBy=graphical-session.target' "${REPO_DIR}/packaging/systemd/ilutex-tray.service"; then
  ok "systemd tray (ilutex-gui --tray)"
else
  bad "systemd tray"
fi

if grep -q 'ilutex-tray.service' "${REPO_DIR}/scripts/install-gui.sh" \
  && grep -q 'TRAY_UNIT' "${REPO_DIR}/apps/desktop/src-tauri/src/autostart.rs"; then
  ok "bandeja con una sola fuente de arranque"
else
  bad "bandeja: fuentes de arranque"
fi

# Omarchy: solo pista en texto; no respalda Waybar ni añade el widget solo.
if grep -q 'pista:.*omarchy bar add omarchy.tray' "${REPO_DIR}/scripts/install-gui.sh" \
  && ! grep -qE 'evict_foreign_waybar|waybar\.ilutex-backup|pkill -x waybar' \
       "${REPO_DIR}/scripts/install-gui.sh" \
  && ! grep -q 'omarchy bar add omarchy.tray --section right >/dev/null' \
       "${REPO_DIR}/scripts/install-gui.sh" \
  && ! grep -q 'pacman -S waybar' "${REPO_DIR}/scripts/install-gui.sh" \
  && ! grep -q 'pacman -S waybar' "${REPO_DIR}/scripts/install.sh"; then
  ok "install-gui no muta Waybar ni añade widgets Omarchy"
else
  bad "install bandeja Omarchy"
fi

# Instalación offline (ILUTEX_ROOT): ensayo H14 (relativa/absoluta/mínimo)
# más comprobación del árbol y modos del candado.
if bash "${REPO_DIR}/scripts/test-ilutex-root.sh"; then
  ok "ensayo ILUTEX_ROOT (H14)"
else
  bad "ensayo ILUTEX_ROOT (H14)"
fi
stage_dir="$(mktemp -d)"
ILUTEX_ROOT="$stage_dir" bash "${REPO_DIR}/scripts/install.sh" >/dev/null 2>&1 || true
stage_ok=1
for rel in \
  "etc/udev/rules.d/70-ilutex.rules" \
  "usr/lib/udev/rules.d/70-ilutex.rules" \
  "usr/lib/sysusers.d/ilutex.conf" \
  "usr/lib/tmpfiles.d/ilutex.conf" \
  "run/ilutex/writer.lock"; do
  if [ -e "${stage_dir}/${rel}" ]; then
    ok "offline: ${rel}"
  else
    bad "offline: falta ${rel}"
    stage_ok=0
  fi
done
if [ "$stage_ok" = 1 ] \
  && [ "$(stat -c '%a' "${stage_dir}/run/ilutex" 2>/dev/null)" = "750" ] \
  && [ "$(stat -c '%a' "${stage_dir}/run/ilutex/writer.lock" 2>/dev/null)" = "660" ]; then
  ok "offline: candado 0750/0660"
else
  bad "offline: modos del candado"
fi
rm -rf "$stage_dir"

# Árbol de release (H01): preflight sin WebKit ni privilegios.
if bash "${REPO_DIR}/scripts/test-release-install.sh"; then
  ok "ensayo release-tree → instalar"
else
  bad "ensayo release-tree → instalar"
fi

if ! rg -q 'pkexec|Command::new\("sudo"\)' "${REPO_DIR}/apps/desktop/src-tauri/src" \
  --glob '!permissions.rs' 2>/dev/null; then
  ok "mesa Tauri sin pkexec"
else
  bad "pkexec en apps/desktop"
fi

# Los paquetes de plataforma de npm deben exportar el binario que declaran.
if python3 "${REPO_DIR}/scripts/check-npm-platforms.py"; then
  ok "paquetes npm de plataforma coherentes"
else
  bad "paquetes npm de plataforma"
fi

# El producto se llama ilutex: ningún residuo del nombre anterior fuera de la
# migración heredada (marcada como 'legado:').
if python3 "${REPO_DIR}/scripts/check-legacy-names.py"; then
  ok "sin residuos del nombre anterior"
else
  bad "residuos del nombre anterior"
fi

if [ -f "${REPO_DIR}/assets/icons/ilutex.svg" ]; then
  ok "icono"
else
  bad "icono"
fi

# Inventario AUR/Omarchy (H03): lista compartida + .SRCINFO + MANIFEST.
if bash "${REPO_DIR}/scripts/test-aur-inventory.sh"; then
  ok "ensayo inventario AUR/Omarchy"
else
  bad "ensayo inventario AUR/Omarchy"
fi

# Receta omarchy-pkgs: nombre + inventario común.
OMARCHY_PKGBUILD="${REPO_DIR}/packaging/omarchy-pkgs/ilutex/PKGBUILD"
SYS_INV="${REPO_DIR}/packaging/install-system-files.sh"
if [ ! -f "$OMARCHY_PKGBUILD" ]; then
  bad "receta omarchy-pkgs ausente"
elif ! bash -n "$OMARCHY_PKGBUILD"; then
  bad "receta omarchy-pkgs no parsea"
elif ! grep -qx 'pkgname=ilutex' "$OMARCHY_PKGBUILD"; then
  bad "receta omarchy-pkgs con otro pkgname"
elif ! grep -q 'ilutex_install_system_files' "$OMARCHY_PKGBUILD"; then
  bad "receta omarchy-pkgs sin inventario común"
elif [ ! -f "$SYS_INV" ] || ! grep -q 'tmpfiles.d/ilutex.conf' "$SYS_INV"; then
  bad "inventario común sin tmpfiles"
else
  ok "receta omarchy-pkgs (ilutex)"
fi

PKG_TEST="${REPO_DIR}/packaging/omarchy-pkgs/ilutex/test.sh"
if [ -f "$PKG_TEST" ] && bash -n "$PKG_TEST"; then
  ok "test.sh de la receta parsea"
else
  bad "test.sh de la receta"
fi

if python3 -c 'import sys; from xml.dom import minidom; minidom.parse(sys.argv[1])' \
  "${REPO_DIR}/packaging/glib/org.alexendros.ilutex.gschema.xml"; then
  ok "schema XML válido (minidom)"
else
  bad "schema XML"
fi

if python3 "${REPO_DIR}/scripts/check-i18n.py"; then
  ok "i18n catálogos coherentes (.pot/.po)"
else
  bad "i18n catálogos (.pot/.po)"
fi
if command -v msgfmt >/dev/null 2>&1; then
  i18n_fail=0
  for po in "${REPO_DIR}"/po/*.po; do
    msgfmt -c -o /dev/null "$po" || i18n_fail=1
  done
  if [ "$i18n_fail" -eq 0 ]; then
    ok "i18n msgfmt -c (todos los .po)"
  else
    bad "i18n msgfmt -c"
  fi
else
  ok "msgfmt no disponible, catálogos sin compilar (omitido)"
fi

# ilutex-desktop enlaza WebKit. El job smoke no instala esos headers;
# el job desktop ya ejecutó el mismo cargo test. Con headers, sí corre.
hay_headers_webkit() {
  command -v pkg-config >/dev/null 2>&1 && pkg-config --exists glib-2.0 webkit2gtk-4.1
}
desk_log="$(mktemp)"
if ! hay_headers_webkit; then
  ok "sin headers WebKit; tests de la mesa los corre el job desktop (omitido)"
elif cargo test -p ilutex-desktop -p ilutex-tray --locked --manifest-path "${REPO_DIR}/Cargo.toml" -- --test-threads=1 >"$desk_log" 2>&1; then
  ok "tests unitarios desktop/tray"
else
  bad "tests desktop/tray"
  tail -n 40 "$desk_log" >&2 || true
fi
rm -f "$desk_log"

# Instalador con sudo falso: debe salir 1–2 sin "OK:" (falso positivo root).
if bash "${REPO_DIR}/scripts/test-install-root-fail.sh"; then
  ok "install.sh con sudo falso falla (sin OK:)"
else
  bad "install.sh con sudo falso"
fi

# Versionado: sync + PR sin etiquetar (árbol temporal, gh falso).
if bash "${REPO_DIR}/scripts/test-version-bump.sh"; then
  ok "version bump (sync + PR sin tag)"
else
  bad "version bump"
fi

# Ensayo .deb en contenedor: PASS real o not_run con motivo (nunca PASS falso).
deb_out="$(bash "${REPO_DIR}/scripts/test-deb-install.sh" 2>&1 || true)"
case "$deb_out" in
  PASS:*)
    ok "ensayo .deb en contenedor"
    ;;
  not_run:*)
    ok "ensayo .deb (${deb_out})"
    ;;
  *)
    bad "ensayo .deb (${deb_out:-sin salida})"
    ;;
esac

# npm installWriterLock: sin éxito falso si falla un paso; udev ≠ candado.
if node "${REPO_DIR}/scripts/test-npm-writer-lock.js"; then
  ok "npm writer lock (H17)"
else
  bad "npm writer lock (H17)"
fi

if [ "$fail" -ne 0 ]; then say "SMOKE: fallos detectados"; exit 1; fi
say "SMOKE: todo bien"
