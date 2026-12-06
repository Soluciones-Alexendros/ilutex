#!/usr/bin/env bash
# test-deb-install.sh — Instala el .deb en un contenedor desechable y comprueba
# scripts, ejecutables, grupo, permisos y unidad de sesión.
# Uso: scripts/test-deb-install.sh [ruta.deb]
# Salida: PASS / FAIL / not_run:<motivo>. Nunca declara PASS sin evidencia.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEB="${1:-}"
if [ -z "$DEB" ]; then
  DEB="$(find "$REPO_DIR/target/debian" -maxdepth 1 -name 'ilutex_*.deb' -print 2>/dev/null | sort | head -1 || true)"
fi

not_run() {
  echo "not_run: $*"
  exit 0
}

pass() {
  echo "PASS: $*"
  exit 0
}

if [ -z "$DEB" ] || [ ! -f "$DEB" ]; then
  not_run "no hay .deb (pasa cargo deb -p ilutex o indica la ruta)"
fi

DEB="$(cd "$(dirname "$DEB")" && pwd)/$(basename "$DEB")"

if ! command -v docker >/dev/null 2>&1; then
  not_run "docker no está en PATH"
fi

if ! docker info >/dev/null 2>&1; then
  not_run "docker no usable (¿permiso sobre el socket?)"
fi

IMAGE="${ILUTEX_DEB_TEST_IMAGE:-debian:bookworm-slim}"
NAME="ilutex-deb-test-$$"

# shellcheck disable=SC2329 # invocado vía trap EXIT
cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

# Contenedor privilegiado mínimo: dpkg + systemd files sin arrancar systemd.
docker pull -q "$IMAGE" >/dev/null
docker create --name "$NAME" -v "$DEB:/tmp/ilutex.deb:ro" "$IMAGE" \
  sleep 3600 >/dev/null
docker start "$NAME" >/dev/null

docker exec "$NAME" bash -s <<'INNER'
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
# systemd aporta sysusers/tmpfiles; las libs WebKit/GTK las tira -f del Depends.
apt-get install -y -qq ca-certificates systemd >/dev/null
dpkg -i /tmp/ilutex.deb || apt-get install -y -qq -f >/dev/null
dpkg -i /tmp/ilutex.deb

test -x /usr/bin/ilutex || { echo "falta /usr/bin/ilutex"; exit 1; }
test -x /usr/bin/ilutex-gui || { echo "falta /usr/bin/ilutex-gui"; exit 1; }
test -x /usr/bin/ilutex-gui-tray || { echo "falta /usr/bin/ilutex-gui-tray"; exit 1; }

dpkg-query -W -f='${Package}\n' ilutex >/dev/null
for script in postinst prerm; do
  if [ ! -f "/var/lib/dpkg/info/ilutex.$script" ]; then
    echo "falta script $script"
    exit 1
  fi
done

getent group ilutex >/dev/null || { echo "falta grupo ilutex"; exit 1; }
if [ ! -d /run/ilutex ]; then
  echo "falta /run/ilutex"
  exit 1
fi
mode_dir="$(stat -c '%a' /run/ilutex)"
[ "$mode_dir" = "750" ] || { echo "/run/ilutex modo $mode_dir (esperado 750)"; exit 1; }
if [ ! -e /run/ilutex/writer.lock ]; then
  echo "falta /run/ilutex/writer.lock"
  exit 1
fi
mode_lock="$(stat -c '%a' /run/ilutex/writer.lock)"
[ "$mode_lock" = "660" ] || { echo "writer.lock modo $mode_lock (esperado 660)"; exit 1; }

test -f /usr/lib/systemd/user/ilutex.service \
  || test -f /lib/systemd/user/ilutex.service \
  || { echo "falta unidad de sesión ilutex.service"; exit 1; }

echo "deb-install-ok"
INNER

pass "instalación .deb en contenedor ($IMAGE)"
