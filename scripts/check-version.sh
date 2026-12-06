#!/usr/bin/env bash
# check-version.sh — Verifica paridad de versión entre fuentes del producto.
# Uso: ./scripts/check-version.sh
# Fuentes: crates (ilutex-cli), tauri.conf.json, npm, pkgver AUR/omarchy,
# tag y CHANGELOG «preparado». No lee el Cargo.toml raíz (workspace virtual).

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cargo_version=$(sed -nE 's/^version *= *"([^"]+)".*/\1/p' \
  "${REPO_DIR}/crates/ilutex-cli/Cargo.toml" | head -1)
npm_version=$(grep '"version"' "${REPO_DIR}/npm/package.json" \
  | sed -E 's/.*"version"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/' | head -1)
tauri_version=$(grep '"version"' "${REPO_DIR}/apps/desktop/src-tauri/tauri.conf.json" \
  | sed -E 's/.*"version"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/' | head -1)
aur_pkgver=$(grep -m1 '^pkgver=' "${REPO_DIR}/packaging/aur/PKGBUILD" | sed 's/^pkgver=//')
omarchy_pkgver=$(grep -m1 '^pkgver=' "${REPO_DIR}/packaging/omarchy-pkgs/ilutex/PKGBUILD" | sed 's/^pkgver=//')
latest_tag=$(git -C "${REPO_DIR}" tag --sort=-v:refname 2>/dev/null | head -1 | sed 's/^v//' || true)
changelog_prepared=$(grep -E '^## \[[0-9]+\.[0-9]+\.[0-9]+\].*preparado' \
  "${REPO_DIR}/CHANGELOG.md" 2>/dev/null \
  | head -1 | sed -E 's/^## \[([0-9]+\.[0-9]+\.[0-9]+)\].*/\1/' || true)

echo "Cargo (ilutex-cli): ${cargo_version}"
echo "tauri.conf.json:    ${tauri_version}"
echo "npm/package.json:   ${npm_version}"
echo "AUR pkgver:         ${aur_pkgver}"
echo "omarchy pkgver:     ${omarchy_pkgver}"
echo "Git tag:            ${latest_tag:-(ninguno)}"
echo "CHANGELOG preparado: ${changelog_prepared:-(ninguno)}"

failed=0
if [ -z "$cargo_version" ]; then
  echo "FALLO: crates/ilutex-cli/Cargo.toml sin versión" >&2
  failed=1
fi
if [ "${cargo_version}" != "${npm_version}" ]; then
  echo "FALLO: Cargo (${cargo_version}) ≠ npm (${npm_version})" >&2
  failed=1
fi
if [ "${cargo_version}" != "${tauri_version}" ]; then
  echo "FALLO: Cargo (${cargo_version}) ≠ tauri.conf.json (${tauri_version})" >&2
  failed=1
fi
if [ "${cargo_version}" != "${aur_pkgver}" ]; then
  echo "FALLO: Cargo (${cargo_version}) ≠ AUR pkgver (${aur_pkgver})" >&2
  failed=1
fi
if [ "${cargo_version}" != "${omarchy_pkgver}" ]; then
  echo "FALLO: Cargo (${cargo_version}) ≠ omarchy pkgver (${omarchy_pkgver})" >&2
  failed=1
fi
if [ -n "${changelog_prepared}" ] && [ "${cargo_version}" != "${changelog_prepared}" ]; then
  echo "FALLO: Cargo (${cargo_version}) ≠ CHANGELOG preparado (${changelog_prepared})" >&2
  failed=1
fi
if [ "${cargo_version}" != "${latest_tag}" ]; then
  if [ -n "${changelog_prepared}" ] && [ "${cargo_version}" = "${changelog_prepared}" ]; then
    echo "nota: tag v${latest_tag:-?} pendiente de publicar v${cargo_version}"
  else
    echo "FALLO: Cargo (${cargo_version}) ≠ tag (${latest_tag})" >&2
    failed=1
  fi
fi

if [ "${failed}" -eq 0 ]; then
  echo "OK: versiones alineadas (producto ${cargo_version})"
  exit 0
fi
exit 1
