#!/usr/bin/env bash
# Instala ilutex-gui (Tauri) y la bandeja sin WebKit residente, icono y unidades.
set -euo pipefail

SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/install-common.sh
. "${SCRIPTS_DIR}/install-common.sh"
resolve_install_paths "$SCRIPTS_DIR"

BIN_DST="${HOME}/.local/bin"
UNIT_DST="${HOME}/.config/systemd/user"
DESK_DST="${HOME}/.local/share/applications"
ICON_DST="${HOME}/.local/share/icons/hicolor/scalable/apps"
SCHEMA_DST="${HOME}/.local/share/glib-2.0/schemas"

GUI_BIN="${ILUTEX_TREE}/target/release/ilutex-gui"
TRAY_BIN="${ILUTEX_TREE}/target/release/ilutex-gui-tray"

if [ -n "${ILUTEX_RELEASE_DIR:-}" ]; then
  if [ ! -x "$GUI_BIN" ] || [ ! -x "$TRAY_BIN" ]; then
    echo "error: la release no trae ilutex-gui e ilutex-gui-tray" >&2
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
install -m755 "${GUI_BIN}" "${BIN_DST}/ilutex-gui"
install -m755 "${TRAY_BIN}" "${BIN_DST}/ilutex-gui-tray"

mkdir -p "${ICON_DST}" "${DESK_DST}"
install -m644 "${ILUTEX_TREE}/assets/icons/ilutex.svg" "${ICON_DST}/ilutex.svg"
desk_tmp="$(mktemp)"
sed -e "s|^Exec=ilutex-gui\$|Exec=${BIN_DST}/ilutex-gui|" \
  "${ILUTEX_TREE}/packaging/desktop/ilutex.desktop" >"$desk_tmp"
install_if_changed "$desk_tmp" "${DESK_DST}/ilutex.desktop" 644

mkdir -p "${SCHEMA_DST}"
install -m644 "${ILUTEX_TREE}/packaging/glib/org.alexendros.ilutex.gschema.xml" \
  "${SCHEMA_DST}/org.alexendros.ilutex.gschema.xml"
if command -v glib-compile-schemas >/dev/null 2>&1; then
  glib-compile-schemas "${SCHEMA_DST}" || true
fi

mkdir -p "${UNIT_DST}"
for u in ilutex.service ilutex-animation@.service ilutex-tray.service; do
  install_if_changed \
    "${ILUTEX_TREE}/packaging/systemd/${u}" \
    "${UNIT_DST}/${u}" \
    644
done

# Aparta una barra Waybar propia: en Omarchy la barra es Quickshell y tener
# las dos duplica la barra superior. Se mueve con respaldo (no se borra).
evict_foreign_waybar() {
  if [ -d "${HOME}/.config/waybar" ]; then
    local backup
    backup="${HOME}/.config/waybar.ilutex-backup-$(date +%Y%m%d%H%M%S)"
    mv "${HOME}/.config/waybar" "$backup" 2>/dev/null \
      && echo "    barra waybar apartada en $backup (Omarchy ya tiene la suya)"
  fi
  if pgrep -x waybar >/dev/null 2>&1; then
    pkill -x waybar 2>/dev/null && echo "    proceso waybar detenido (duplicaba la barra)"
  fi
}

if [ -d /usr/share/omarchy ]; then
  echo "==> ilutex: Omarchy detectado — la bandeja la pinta su shell (Quickshell)"
  shell_json="${HOME}/.config/omarchy/shell.json"
  if [ -f "$shell_json" ] && ! grep -q "omarchy.tray" "$shell_json"; then
    if command -v omarchy >/dev/null 2>&1 \
      && omarchy bar add omarchy.tray --section right >/dev/null 2>&1; then
      echo "    widget omarchy.tray añadido a la barra"
    else
      echo "    aviso: la barra no tiene el widget de bandeja" >&2
      echo "    pista: omarchy bar add omarchy.tray --section right" >&2
    fi
  else
    echo "    el icono aparece en el widget omarchy.tray de la barra"
  fi
  evict_foreign_waybar
fi

echo "OK: mesa Tauri instalada. Prueba con: ilutex-gui"