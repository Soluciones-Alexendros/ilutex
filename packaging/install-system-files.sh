# shellcheck shell=bash
# Inventario común de ficheros de sistema para AUR y Omarchy.
# Uso (desde package(), cwd = raíz del source):
#   . packaging/install-system-files.sh
#   ilutex_install_system_files . "$pkgdir"
#
# Lista: tres binarios, icono SVG, desktop, gschema, udev, sysusers,
# tmpfiles, tres unidades de usuario, LICENSE.

ilutex_install_system_files() {
  local src="${1:?src}"
  local dest="${2:?pkgdir}"

  install -Dm755 "${src}/target/release/ilutex" "${dest}/usr/bin/ilutex"
  install -Dm755 "${src}/target/release/ilutex-gui" "${dest}/usr/bin/ilutex-gui"
  install -Dm755 "${src}/target/release/ilutex-gui-tray" "${dest}/usr/bin/ilutex-gui-tray"

  install -d "${dest}/usr/share/applications"
  sed 's|^Exec=ilutex-gui$|Exec=/usr/bin/ilutex-gui|' \
    "${src}/packaging/desktop/ilutex.desktop" \
    > "${dest}/usr/share/applications/ilutex.desktop"

  install -Dm644 "${src}/assets/icons/ilutex.svg" \
    "${dest}/usr/share/icons/hicolor/scalable/apps/ilutex.svg"

  install -Dm644 "${src}/packaging/glib/org.alexendros.ilutex.gschema.xml" \
    "${dest}/usr/share/glib-2.0/schemas/org.alexendros.ilutex.gschema.xml"

  install -Dm644 "${src}/packaging/udev/70-ilutex.rules" \
    "${dest}/usr/lib/udev/rules.d/70-ilutex.rules"
  install -Dm644 "${src}/packaging/sysusers.d/ilutex.conf" \
    "${dest}/usr/lib/sysusers.d/ilutex.conf"
  install -Dm644 "${src}/packaging/tmpfiles.d/ilutex.conf" \
    "${dest}/usr/lib/tmpfiles.d/ilutex.conf"

  install -Dm644 "${src}/packaging/systemd/ilutex.service" \
    "${dest}/usr/lib/systemd/user/ilutex.service"
  install -Dm644 "${src}/packaging/systemd/ilutex-animation@.service" \
    "${dest}/usr/lib/systemd/user/ilutex-animation@.service"
  install -Dm644 "${src}/packaging/systemd/ilutex-tray.service" \
    "${dest}/usr/lib/systemd/user/ilutex-tray.service"

  install -Dm644 "${src}/LICENSE" "${dest}/usr/share/licenses/ilutex/LICENSE"
}
