#!/usr/bin/env bash
# SBOM CycloneDX del frontend (F5b). Requiere pnpm y @cyclonedx/pnpm opcional.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/apps/desktop"
if pnpm exec --help >/dev/null 2>&1 && pnpm exec cyclonedx-pnpm --help >/dev/null 2>&1; then
  pnpm exec cyclonedx-pnpm --output-file "$ROOT/apps/desktop/sbom.cdx.json"
  echo "sbom-frontend: escrito apps/desktop/sbom.cdx.json"
else
  echo "sbom-frontend: @cyclonedx/pnpm no instalado; skip (instalar en CI F5b)"
  exit 0
fi
