#!/usr/bin/env bash
# sync-product-version.sh — Alinea todas las fuentes de versión del producto.
# Uso: scripts/sync-product-version.sh <versión-antigua> <versión-nueva>
# No toca el Cargo.toml raíz (workspace virtual sin campo version).
set -euo pipefail

OLD="${1:-}"
NEW="${2:-}"
if [ -z "$OLD" ] || [ -z "$NEW" ]; then
  echo "uso: $0 <versión-antigua> <versión-nueva>" >&2
  exit 2
fi
if [ "$OLD" = "$NEW" ]; then
  echo "sin cambios: $OLD == $NEW"
  exit 0
fi

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_DIR"

for manifest in \
  crates/ilutex-cli/Cargo.toml \
  crates/ilutex-core/Cargo.toml \
  crates/ilutex-tray/Cargo.toml \
  apps/desktop/src-tauri/Cargo.toml; do
  if ! grep -q "^version = \"$OLD\"" "$manifest"; then
    echo "FALLO: $manifest no tiene version = \"$OLD\"" >&2
    exit 1
  fi
  sed -i "s/^version = \"$OLD\"/version = \"$NEW\"/" "$manifest"
done

TAURI_CONF=apps/desktop/src-tauri/tauri.conf.json
if ! grep -q "\"version\": \"$OLD\"" "$TAURI_CONF"; then
  echo "FALLO: $TAURI_CONF no tiene \"version\": \"$OLD\"" >&2
  exit 1
fi
sed -i "s/\"version\": \"$OLD\"/\"version\": \"$NEW\"/" "$TAURI_CONF"

for pkgbuild in packaging/aur/PKGBUILD packaging/omarchy-pkgs/ilutex/PKGBUILD; do
  if ! grep -q "^pkgver=$OLD$" "$pkgbuild"; then
    echo "FALLO: $pkgbuild no tiene pkgver=$OLD" >&2
    exit 1
  fi
  sed -i "s/^pkgver=.*/pkgver=$NEW/" "$pkgbuild"
done

export OLD NEW
node <<'NODE'
const fs = require("fs");
const old = process.env.OLD;
const neu = process.env.NEW;
const files = [
  "npm/package.json",
  "npm/platforms/linux-x64/package.json",
  "npm/platforms/linux-arm64/package.json",
];
for (const p of files) {
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  if (j.version !== old) {
    console.error(`FALLO: ${p} version=${j.version} (esperada ${old})`);
    process.exit(1);
  }
  j.version = neu;
  if (j.optionalDependencies) {
    for (const k of Object.keys(j.optionalDependencies)) {
      j.optionalDependencies[k] = neu;
    }
  }
  fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n");
}
NODE

echo "versiones sincronizadas: $OLD -> $NEW"
