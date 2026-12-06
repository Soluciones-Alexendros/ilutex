#!/usr/bin/env bash
# Instala ilutex-gui (Tauri) y la bandeja sin WebKit residente, icono y unidades.
set -euo pipefail

SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/install-common.sh
. "${SCRIPTS_DIR}/install-common.sh"
resolve_install_paths "$SCRIPTS_DIR" || exit $?

BIN_DST="${HOME}/.local/bin"
UNIT_DST="${HOME}/.config/systemd/user"
DESK_DST="${HOME}/.local/share/applications"
ICON_DST="${HOME}/.local/share/icons/hicolor/scalable/apps"
SCHEMA_DST="${HOME}/.local/share/glib-2.0/schemas"

if [ -n "${ILUTEX_RELEASE_DIR:-}" ]; then
  if [ ! -x "${ILUTEX_GUI_BIN}" ] || [ ! -x "${ILUTEX_TRAY_BIN}" ]; then
    echo "error: la release no trae ilutex-gui e ilutex-gui-tray en la raíz del tarball" >&2
    exit 1
  fi
else
  # Siempre con el feature: un binario previo sin él abre devUrl y no sirve.
  echo "==> ilutex: compilando mesa Tauri (release, front embebido)" >&2
  (cd "${ILUTEX_TREE}/apps/desktop" && pnpm install --frozen-lockfile && pnpm build)
  cargo build -p ilutex-desktop -p ilutex-tray --manifest-path "${ILUTEX_TREE}/Cargo.toml" --release \
    --features ilutex-desktop/custom-protocol
fi

mkdir -p "${BIN_DST}"
install -m755 "${ILUTEX_GUI_BIN}" "${BIN_DST}/ilutex-gui"
install -m755 "${ILUTEX_TRAY_BIN}" "${BIN_DST}/ilutex-gui-tray"

mkdir -p "${ICON_DST}" "${DESK_DST}"
install -m644 "${ILUTEX_TREE}/assets/icons/ilutex.svg" "${ICON_DST}/ilutex.svg"
desk_tmp="$(mktemp)"
sed -e "s|^Exec=ilutex-gui\$|Exec=${BIN_DST}/ilutex-gui|" \
  "${ILUTEX_TREE}/packaging/desktop/ilutex.desktop" >"$desk_tmp"
install_if_changed "$desk_tmp" "${DESK_DST}/ilutex.desktop" 644
rm -f "$desk_tmp"

mkdir -p "${SCHEMA_DST}"
install -m644 "${ILUTEX_TREE}/packaging/glib/org.alexendros.ilutex.gschema.xml" \
  "${SCHEMA_DST}/org.alexendros.ilutex.gschema.xml"
if command -v glib-compile-schemas >/dev/null 2>&1; then
  glib-compile-schemas "${SCHEMA_DST}" || true
fi

# Unidades de usuario: ExecStart/ExecStopPost con el prefijo real (no /usr/bin).
mkdir -p "${UNIT_DST}"
for u in ilutex.service ilutex-animation@.service ilutex-tray.service; do
  unit_tmp="$(mktemp)"
  sed -e "s|/usr/bin/ilutex|${BIN_DST}/ilutex|g" \
    "${ILUTEX_TREE}/packaging/systemd/${u}" >"$unit_tmp"
  install_if_changed "$unit_tmp" "${UNIT_DST}/${u}" 644
  rm -f "$unit_tmp"
done

if command -v systemctl >/dev/null 2>&1; then
  if systemctl --user daemon-reload >/dev/null 2>&1; then
    echo "    systemd --user: daemon-reload"
  fi
fi

# Omarchy: la bandeja la pinta Quickshell. No movemos Waybar ni añadimos
# widgets automáticamente; solo dejamos la pista en texto.
if [ -d /usr/share/omarchy ]; then
  echo "==> ilutex: Omarchy detectado — la bandeja la pinta su shell (Quickshell)"
  echo "    pista: si no ves el icono, omarchy bar add omarchy.tray --section right" >&2
fi

echo "OK: mesa Tauri instalada. Prueba con: ilutex-gui"