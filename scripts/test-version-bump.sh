#!/usr/bin/env bash
# test-version-bump.sh — Ensayo de sync-product-version y open-release-pr.
# Usa un árbol temporal y un gh falso. Sin red ni etiquetado.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail=0
ok() { echo "OK: $*"; }
bad() { echo "FALLO: $*" >&2; fail=1; }

# --- sync-product-version sobre copia mínima ---
SEED="$TMP/seed"
mkdir -p "$SEED"/{crates/ilutex-cli,crates/ilutex-core,crates/ilutex-tray} \
  "$SEED/apps/desktop/src-tauri" \
  "$SEED/packaging/aur" \
  "$SEED/packaging/omarchy-pkgs/ilutex" \
  "$SEED/npm/platforms/linux-x64" \
  "$SEED/npm/platforms/linux-arm64" \
  "$SEED/scripts"

for crate in ilutex-cli ilutex-core ilutex-tray; do
  printf 'version = "4.0.0"\nname = "%s"\n' "$crate" \
    >"$SEED/crates/$crate/Cargo.toml"
done
printf 'version = "4.0.0"\nname = "ilutex-desktop"\n' \
  >"$SEED/apps/desktop/src-tauri/Cargo.toml"
printf '{\n  "version": "4.0.0"\n}\n' \
  >"$SEED/apps/desktop/src-tauri/tauri.conf.json"
printf 'pkgver=4.0.0\n' >"$SEED/packaging/aur/PKGBUILD"
printf 'pkgver=4.0.0\n' >"$SEED/packaging/omarchy-pkgs/ilutex/PKGBUILD"
for p in npm/package.json npm/platforms/linux-x64/package.json npm/platforms/linux-arm64/package.json; do
  if [[ "$p" == "npm/package.json" ]]; then
    printf '{\n  "version": "4.0.0",\n  "optionalDependencies": {\n    "ilutex-linux-x64": "4.0.0"\n  }\n}\n' >"$SEED/$p"
  else
    printf '{\n  "version": "4.0.0"\n}\n' >"$SEED/$p"
  fi
done
cp "$ROOT/scripts/sync-product-version.sh" "$SEED/scripts/"
cp "$ROOT/scripts/open-release-pr.sh" "$SEED/scripts/"
chmod +x "$SEED/scripts/"*.sh

(
  cd "$SEED"
  bash scripts/sync-product-version.sh 4.0.0 4.1.0
)
for f in \
  crates/ilutex-cli/Cargo.toml \
  crates/ilutex-core/Cargo.toml \
  crates/ilutex-tray/Cargo.toml \
  apps/desktop/src-tauri/Cargo.toml; do
  grep -q '^version = "4.1.0"' "$SEED/$f" || bad "sync cargo $f"
done
grep -q '"version": "4.1.0"' "$SEED/apps/desktop/src-tauri/tauri.conf.json" \
  || bad "sync tauri.conf.json"
grep -q '^pkgver=4.1.0$' "$SEED/packaging/aur/PKGBUILD" || bad "sync aur pkgver"
grep -q '^pkgver=4.1.0$' "$SEED/packaging/omarchy-pkgs/ilutex/PKGBUILD" \
  || bad "sync omarchy pkgver"
grep -q '"version": "4.1.0"' "$SEED/npm/package.json" || bad "sync npm"
grep -q '"ilutex-linux-x64": "4.1.0"' "$SEED/npm/package.json" \
  || bad "sync npm optionalDependencies"
ok "sync-product-version alinea crates, tauri, pkgver y npm"

# --- open-release-pr: PR ausente ---
FAKE_BIN="$TMP/bin"
mkdir -p "$FAKE_BIN"
STATE="$TMP/gh-state"
mkdir -p "$STATE"
printf 'absent\n' >"$STATE/mode"
cat >"$FAKE_BIN/gh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
STATE_DIR="${ILUTEX_TEST_GH_STATE:?}"
MODE="$(cat "$STATE_DIR/mode")"
echo "$*" >>"$STATE_DIR/calls.log"
case "$1 $2" in
  "pr list")
    if [ "$MODE" = "absent" ]; then
      echo ""
      exit 0
    fi
    if [ "$MODE" = "existing" ]; then
      echo "42"
      exit 0
    fi
    echo "simulated gh failure" >&2
    exit 1
    ;;
  "pr create")
    echo "https://github.com/example/ilutex/pull/99"
    exit 0
    ;;
  "pr merge"|"pr update-branch")
    exit 0
    ;;
  *)
    echo "comando gh no simulado: $*" >&2
    exit 1
    ;;
esac
EOF
chmod +x "$FAKE_BIN/gh"

# git push falso
cat >"$FAKE_BIN/git" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
STATE_DIR="${ILUTEX_TEST_GH_STATE:?}"
echo "git $*" >>"$STATE_DIR/git.log"
if [ "${1:-}" = "push" ]; then
  exit 0
fi
# delegar al git real para el resto (no debería llamarse)
exec /usr/bin/git "$@"
EOF
chmod +x "$FAKE_BIN/git"

export ILUTEX_TEST_GH_STATE="$STATE"
export GH_BIN="$FAKE_BIN/gh"
# PATH solo para open-release-pr (git push falso); no contaminar git real después.
OPEN_PATH="$FAKE_BIN:$PATH"

cd "$SEED"
rm -f "$STATE/calls.log" "$STATE/git.log"
printf 'absent\n' >"$STATE/mode"
out="$(PATH="$OPEN_PATH" bash scripts/open-release-pr.sh 4.1.0)"
echo "$out" | grep -q 'PR #99 abierto' || bad "PR ausente: mensaje ($out)"
grep -q 'pr create' "$STATE/calls.log" || bad "PR ausente: no llamó pr create"
grep -q 'pr merge .* --auto --squash' "$STATE/calls.log" \
  || bad "PR ausente: no usó auto squash"
# No debe invocar git tag ni push de refs/tags (el cuerpo del PR puede mencionar «tag»).
if grep -qE '^git tag |git push origin v[0-9]|git push .* refs/tags/' "$STATE/git.log" 2>/dev/null; then
  bad "PR ausente: git etiquetó"
fi
ok "open-release-pr crea PR y auto-merge squash sin tag"

# --- PR existente ---
rm -f "$STATE/calls.log" "$STATE/git.log"
printf 'existing\n' >"$STATE/mode"
out="$(PATH="$OPEN_PATH" bash scripts/open-release-pr.sh 4.1.0)"
echo "$out" | grep -q 'PR existente #42' || bad "PR existente: mensaje ($out)"
grep -q 'pr update-branch' "$STATE/calls.log" || bad "PR existente: no refresca"
if grep -q 'pr create' "$STATE/calls.log"; then
  bad "PR existente: no debe crear"
fi
ok "open-release-pr refresca PR existente sin recrear"

# --- fallo de gh ---
rm -f "$STATE/calls.log"
printf 'fail\n' >"$STATE/mode"
if PATH="$OPEN_PATH" bash scripts/open-release-pr.sh 4.1.0 >/dev/null 2>"$STATE/err.log"; then
  bad "fallo de gh debió salir ≠0"
else
  grep -qi 'falló\|FALLO\|failure' "$STATE/err.log" \
    || bad "fallo de gh sin mensaje claro"
  ok "open-release-pr propaga fallo de gh"
fi

# --- check-version rechaza tauri desalineado ---
LIGHT="$TMP/light"
mkdir -p "$LIGHT/crates/ilutex-cli" "$LIGHT/npm" "$LIGHT/scripts" \
  "$LIGHT/apps/desktop/src-tauri" \
  "$LIGHT/packaging/aur" "$LIGHT/packaging/omarchy-pkgs/ilutex"
printf 'version = "4.0.0"\n' >"$LIGHT/crates/ilutex-cli/Cargo.toml"
printf '{\n  "version": "4.0.0"\n}\n' >"$LIGHT/npm/package.json"
printf '{\n  "version": "0.1.0-spike"\n}\n' \
  >"$LIGHT/apps/desktop/src-tauri/tauri.conf.json"
printf 'pkgver=4.0.0\n' >"$LIGHT/packaging/aur/PKGBUILD"
printf 'pkgver=4.0.0\n' >"$LIGHT/packaging/omarchy-pkgs/ilutex/PKGBUILD"
printf '# Changelog\n\n## [Unreleased]\n' >"$LIGHT/CHANGELOG.md"
cp "$ROOT/scripts/check-version.sh" "$LIGHT/scripts/"
/usr/bin/git -C "$LIGHT" init -q
/usr/bin/git -C "$LIGHT" config user.email "test@example.com"
/usr/bin/git -C "$LIGHT" config user.name "test"
/usr/bin/git -C "$LIGHT" add -A
/usr/bin/git -C "$LIGHT" commit -qm "seed"
if bash "$LIGHT/scripts/check-version.sh" >"$STATE/check.out" 2>"$STATE/check.err"; then
  bad "check-version debió fallar con tauri desalineado"
elif grep -qi 'tauri' "$STATE/check.err" "$STATE/check.out"; then
  ok "check-version detecta tauri.conf.json desalineado"
else
  bad "check-version sin mención a tauri"
  cat "$STATE/check.out" "$STATE/check.err" >&2 || true
fi

if [ "$fail" -ne 0 ]; then
  echo "test-version-bump: fallos detectados" >&2
  exit 1
fi
echo "test-version-bump: todo bien"
