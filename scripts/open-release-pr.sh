#!/usr/bin/env bash
# open-release-pr.sh — Abre o refresca el PR de preparación de release.
# No crea tags: el operador etiqueta tras el merge.
# Uso: scripts/open-release-pr.sh <versión-nueva>
# Variables: GH_BIN (default gh), GH_TOKEN
set -euo pipefail

NEW="${1:-}"
if [ -z "$NEW" ]; then
  echo "uso: $0 <versión-nueva>" >&2
  exit 2
fi

GH_BIN="${GH_BIN:-gh}"
BRANCH="chore/release-v$NEW"

if [ ! -x "$GH_BIN" ] && ! command -v "$GH_BIN" >/dev/null 2>&1; then
  echo "FALLO: no se encuentra GH_BIN=$GH_BIN" >&2
  exit 1
fi

EXISTING=""
if EXISTING="$("$GH_BIN" pr list --base main --head "$BRANCH" --state open --json number -q '.[0].number' 2>/dev/null)"; then
  :
else
  echo "FALLO: gh pr list falló al consultar PRs abiertos" >&2
  exit 1
fi

if [ -n "$EXISTING" ] && [ "$EXISTING" != "null" ]; then
  echo "PR de release #$EXISTING ya existe para v$NEW; refrescando rama."
  "$GH_BIN" pr update-branch "$EXISTING" 2>/dev/null || true
  echo "publicación: PR existente #$EXISTING (sin etiquetar)"
  exit 0
fi

git push origin "HEAD:$BRANCH"
PR_URL="$("$GH_BIN" pr create --base main --head "$BRANCH" \
  --title "chore(release): v$NEW" \
  --body "Sincroniza versiones a v$NEW. Tras el merge, el operador publica la etiqueta; este workflow no la crea.")"
PR_NUM="${PR_URL##*/}"
# Auto-merge con squash (norma de flota). Sin rebase. Sin tag.
"$GH_BIN" pr merge "$PR_NUM" --auto --squash --delete-branch
echo "publicación: PR #$PR_NUM abierto con auto-merge squash (sin etiquetar)"
