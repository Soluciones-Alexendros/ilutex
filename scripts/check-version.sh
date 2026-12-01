#!/usr/bin/env bash
# check-version.sh — Verifica paridad de versión entre ilutex-cli, npm, tag y CHANGELOG.
# Uso: ./scripts/check-version.sh

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cargo_version=$(sed -nE 's/^version *= *"([^"]+)".*/\1/p' \
  "${REPO_DIR}/crates/ilutex-cli/Cargo.toml" | head -1)
npm_version=$(grep '"version"' "${REPO_DIR}/npm/package.json" \
  | sed -E 's/.*"version"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/' | head -1)
latest_tag=$(git -C "${REPO_DIR}" tag --sort=-v:refname | head -1 | sed 's/^v//')
changelog_prepared=$(grep -E '^## \[[0-9]+\.[0-9]+\.[0-9]+\].*preparado' \
  "${REPO_DIR}/CHANGELOG.md" \
  | head -1 | sed -E 's/^## \[([0-9]+\.[0-9]+\.[0-9]+)\].*/\1/')

echo "Cargo (ilutex-cli): ${cargo_version}"
echo "npm/package.json:   ${npm_version}"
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