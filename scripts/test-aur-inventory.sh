#!/usr/bin/env bash
# Ensayo H03: inventario compartido AUR/Omarchy + .SRCINFO 4.0.0.
# Chroot limpio: not_run si no hay devtools (no se reporta como pase).
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fail=0
pass() { echo "ok: $*"; }
bad() { echo "FALLO: $*" >&2; fail=1; }
note() { echo "not_run: $*"; }

inv="${REPO_DIR}/packaging/install-system-files.sh"
aur="${REPO_DIR}/packaging/aur/PKGBUILD"
oma="${REPO_DIR}/packaging/omarchy-pkgs/ilutex/PKGBUILD"
srcinfo="${REPO_DIR}/packaging/aur/.SRCINFO"
manifest="${REPO_DIR}/packaging/MANIFEST.txt"

if [ -f "$inv" ] && bash -n "$inv"; then
  pass "install-system-files.sh parsea"
else
  bad "install-system-files.sh"
fi

for f in "$aur" "$oma"; do
  if grep -q 'install-system-files.sh' "$f" \
    && grep -q 'ilutex_install_system_files' "$f"; then
    pass "$(basename "$(dirname "$f")")/$(basename "$f") usa inventario común"
  else
    bad "$f no usa el inventario común"
  fi
done

if grep -q 'sysusers.d/ilutex.conf' "$inv" \
  && grep -q 'tmpfiles.d/ilutex.conf' "$inv"; then
  pass "inventario incluye sysusers y tmpfiles"
else
  bad "inventario sin sysusers/tmpfiles"
fi

if grep -qE '^[[:space:]]*pkgver = 4\.0\.0$' "$srcinfo" \
  && grep -q 'depends = webkit2gtk-4.1' "$srcinfo" \
  && grep -q 'depends = gtk3' "$srcinfo" \
  && grep -qE '^[[:space:]]*sha256sums = [a-f0-9]{64}$' "$srcinfo" \
  && grep -qE "^sha256sums=\\('[a-f0-9]{64}'\\)\$" "$aur"; then
  pass ".SRCINFO/.PKGBUILD 4.0.0 con WebKitGTK/GTK3 y sha256 del tag"
else
  bad ".SRCINFO desalineado"
fi

# Omarchy puede seguir en SKIP + nota hasta su propio canal; AUR ya no.
if ! grep -q "sha256sums=('SKIP')" "$aur" \
  && ! grep -qi 'checksum.*pendiente' "$aur" \
  && grep -q 'Checksum del tarball del tag: pendiente' "$oma" \
  && grep -q "sha256sums=('SKIP')" "$oma"; then
  pass "AUR con checksum real; Omarchy aún SKIP pendiente"
else
  bad "estado de checksum AUR/Omarchy inconsistente"
fi

if ! grep -q 'usr/share/ilutex/gui/' "$manifest" \
  && ! grep -q 'LC_MESSAGES/ilutex.mo' "$manifest" \
  && grep -qx 'usr/bin/ilutex-gui-tray' "$manifest" \
  && grep -qx 'usr/lib/sysusers.d/ilutex.conf' "$manifest"; then
  pass "MANIFEST.txt alineado al producto real"
else
  bad "MANIFEST.txt desfasado"
fi

# Chroot limpio: sin devtools → not_run (nunca ok/pase).
if command -v extra-x86_64-build >/dev/null 2>&1 \
  || command -v makechrootpkg >/dev/null 2>&1; then
  note "devtools presente; chroot AUR no ejecutado en este ensayo (coste)"
else
  note "chroot AUR sin devtools en la sesión"
fi

if [ "$fail" -ne 0 ]; then
  exit 1
fi
echo "ok: test-aur-inventory"
exit 0
