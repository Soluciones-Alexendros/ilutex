#!/usr/bin/env bash
# Contrato del árbol de release (tarball linux-x86_64).
#
# Uso (ejecutable):
#   scripts/release-tree.sh stage DEST
#   scripts/release-tree.sh check DIR
#
# Uso (source):
#   . scripts/release-tree.sh
#   stage_release_tree DEST
#   check_release_tree DIR   # sale 2 si falta algo
#
# shellcheck shell=bash
set -euo pipefail

# Origen del repo: directorio que contiene scripts/ y target/release/.
_release_tree_repo_root() {
  local here
  here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  printf '%s\n' "$here"
}

# Rutas relativas exigidas bajo el árbol staged (tras stage_release_tree).
RELEASE_TREE_REQUIRED=(
  ilutex
  ilutex-gui
  ilutex-gui-tray
  assets/icons/ilutex.svg
  packaging/desktop/ilutex.desktop
  packaging/systemd/ilutex.service
  packaging/systemd/ilutex-animation@.service
  packaging/systemd/ilutex-tray.service
  packaging/glib/org.alexendros.ilutex.gschema.xml
  packaging/udev/70-ilutex.rules
  packaging/sysusers.d/ilutex.conf
  packaging/tmpfiles.d/ilutex.conf
  README.md
  LICENSE
  CHANGELOG.md
)

# stage_release_tree DEST — copia desde el repo y target/release/. Falla si
# falta un origen. DEST se crea si no existe.
stage_release_tree() {
  local dest="${1:?DEST requerido}"
  local root bin_dir
  root="$(_release_tree_repo_root)"
  bin_dir="${root}/target/release"

  local missing=0 src
  for src in \
    "${bin_dir}/ilutex" \
    "${bin_dir}/ilutex-gui" \
    "${bin_dir}/ilutex-gui-tray" \
    "${root}/assets/icons/ilutex.svg" \
    "${root}/packaging" \
    "${root}/README.md" \
    "${root}/LICENSE" \
    "${root}/CHANGELOG.md"; do
    if [ ! -e "$src" ]; then
      echo "error: falta origen para el árbol de release: ${src}" >&2
      missing=1
    fi
  done
  if [ "$missing" -ne 0 ]; then
    return 1
  fi

  mkdir -p "$dest"
  install -m755 "${bin_dir}/ilutex" "${dest}/ilutex"
  install -m755 "${bin_dir}/ilutex-gui" "${dest}/ilutex-gui"
  install -m755 "${bin_dir}/ilutex-gui-tray" "${dest}/ilutex-gui-tray"

  mkdir -p "${dest}/assets/icons"
  install -m644 "${root}/assets/icons/ilutex.svg" "${dest}/assets/icons/ilutex.svg"

  # Empaqueta solo las piezas de instalación; no keys/ ni recetas AUR.
  mkdir -p "${dest}/packaging"
  for sub in desktop systemd glib udev sysusers.d tmpfiles.d; do
    if [ ! -d "${root}/packaging/${sub}" ]; then
      echo "error: falta packaging/${sub}" >&2
      return 1
    fi
    rm -rf "${dest}/packaging/${sub}"
    cp -a "${root}/packaging/${sub}" "${dest}/packaging/${sub}"
  done

  install -m644 "${root}/README.md" "${dest}/README.md"
  install -m644 "${root}/LICENSE" "${dest}/LICENSE"
  install -m644 "${root}/CHANGELOG.md" "${dest}/CHANGELOG.md"
}

# check_release_tree DIR — exige las rutas del contrato y binarios ejecutables.
# Sale 2 (o return 2 si está sourced) si falta algo.
check_release_tree() {
  local dir="${1:?DIR requerido}"
  local rel fail=0
  if [ ! -d "$dir" ]; then
    echo "error: no es un directorio de release: ${dir}" >&2
    return 2
  fi
  for rel in "${RELEASE_TREE_REQUIRED[@]}"; do
    if [ ! -e "${dir}/${rel}" ]; then
      echo "error: falta en el árbol de release: ${rel}" >&2
      fail=1
    fi
  done
  for rel in ilutex ilutex-gui ilutex-gui-tray; do
    if [ -e "${dir}/${rel}" ] && [ ! -x "${dir}/${rel}" ]; then
      echo "error: no es ejecutable: ${rel}" >&2
      fail=1
    fi
  done
  if [ "$fail" -ne 0 ]; then
    return 2
  fi
  return 0
}

# Invocación directa (no cuando se hace source).
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
  case "${1:-}" in
    stage)
      shift
      stage_release_tree "${1:?DEST requerido}"
      ;;
    check)
      shift
      check_release_tree "${1:?DIR requerido}"
      ;;
    -h|--help|help)
      cat <<'EOF'
Uso: scripts/release-tree.sh stage DEST
     scripts/release-tree.sh check DIR

stage  Copia binarios, icono, packaging de instalación y docs al DEST.
check  Valida el contrato del árbol; sale 2 si falta algo.
EOF
      ;;
    *)
      echo "error: subcomando desconocido (stage|check)" >&2
      exit 2
      ;;
  esac
fi
