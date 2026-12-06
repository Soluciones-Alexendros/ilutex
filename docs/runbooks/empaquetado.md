# Runbook: empaquetado y release

## Preflight

1. `make validate` verde.
2. Versión en `Cargo.toml` = tag `vX.Y.Z` (el workflow lo exige).
3. CHANGELOG: `git-cliff` es la fuente; no edites a mano en el release.

## Tag

El workflow `version.yml` puede abrir un PR que alinea crates, `tauri.conf.json`,
npm y `pkgver`; **no crea el tag**. Sin `RELEASE_PAT` el job dice
«publicación omitida». El operador etiqueta tras el merge:

```bash
git tag vX.Y.Z
git push origin vX.Y.Z
```

`.github/workflows/release.yml` publica tarball, `.deb`, SBOM CycloneDX,
`SHA256SUMS`, la firma `SHA256SUMS.asc` y attestation de procedencia.
Exporta `SOURCE_DATE_EPOCH` con la fecha del commit del tag (no afirma
builds bit a bit). Permisos del workflow: `contents: write`,
`id-token: write`, `attestations: write`. `npm.yml` queda en
`contents: read` y publica con el token de npm, no con escritura al repo.

### REL-01 — checklist de artefacto

Tras un tag (o en un dry-run de CI):

1. Versiones alineadas: tag = `crates/ilutex-cli` = `tauri.conf.json` = `npm/package.json` = `pkgver` AUR/omarchy (`scripts/check-version.sh`).
2. Builds con lockfile: `pnpm install --frozen-lockfile`, `cargo build --locked`. npm publica solo el CLI (`cargo build -p ilutex --release --locked`).
3. Release y desktop comparten la preparación WebKit/GTK antes de construir la mesa.
4. Sumas y firma: `SHA256SUMS` + `SHA256SUMS.asc` + cosign keyless + attestation + SBOM CycloneDX (el ensayo no publica).
5. Ensayo `.deb` en contenedor desechable: `scripts/test-deb-install.sh` (scripts, ejecutables, grupo, permisos, unidad de sesión). En CI desktop/release exige `PASS`; en smoke local un `not_run:` con motivo (p. ej. sin docker) no es PASS falso.
6. Instalación limpia → actualización → desinstalación → vuelta a la versión anterior: el estado de usuario en XDG se conserva; no quedan udev/sysusers/tmpfiles/autostart huérfanos.
7. El `.deb`/tarball no embebe el servidor Vite de desarrollo (`custom-protocol`).
8. Checksum AUR (`sha256sums`) del tarball fuente del tag: recalcular con `updpkgsums` cuando exista el tag; hasta entonces `SKIP` no acredita el artefacto.

**Antes del primer tag tras merge:** secret `ILUTEX_RELEASE_GPG_KEY` (clave
privada **sin passphrase**; el runner no soporta PIN) **y** commit de
`packaging/keys/ilutex-release.asc`. Sin el secret el job falla; sin la
pública el consumidor no verifica. Detalle:
[`packaging/keys/README.md`](../../packaging/keys/README.md).

Verificación del consumidor:

```bash
gpg --import packaging/keys/ilutex-release.asc
gpg --verify SHA256SUMS.asc SHA256SUMS
gh attestation verify ilutex-vX.Y.Z-linux-x86_64.tar.gz --repo Soluciones-Alexendros/ilutex
```

## Fallos típicos

| Síntoma | Qué mirar |
| --- | --- |
| Tag no coincide con Cargo.toml | El job de release falla a propósito. Alinea versión y retaguea. |
| Falta secret `ILUTEX_RELEASE_GPG_KEY` | El job de firma sale con error explícito. Crear el secret (ASCII-armor de la privada sin passphrase) antes de retaguear. |
| Clave con passphrase / pide PIN | No soportado en CI (`--pinentry-mode loopback` sin passphrase). Regenerar un par dedicado sin passphrase y actualizar el secret. |
| Falta `.mo` en el `.deb` | El workflow corre `msgfmt` antes de `cargo deb` para cada `po/*.po`. En local: `make i18n` (regenera el `.pot` y compila `gui/locale/<idioma>/LC_MESSAGES/ilutex.mo`). |
| `.pot` desincronizado del código | `make check-i18n` compara `.pot` y `.po` (msgids, vacíos, duplicados). `make i18n` regenera con `xgettext` (`--keyword=_ --keyword=N_`). |
| AUR sin `sha256sums` | `updpkgsums` y `makepkg --printsrcinfo` antes de publicar (ver `packaging/aur/README.md`). |
| Unidades systemd en `~/.local` | `install-gui.sh` reescribe `ExecStart`/`ExecStopPost` con `~/.local/bin`. El paquete (`package()`) deja `/usr/bin`. |
| `ilutex --version` viejo tras `install.sh` | Shim mise o `/usr/bin` delante de `~/.local/bin`. El instalador avisa (`AVISO: … sombrea …`). Quita el shim o alinea el paquete de sistema. |
| Menú abre GUI rota | El `.desktop` de usuario usa `Exec` absoluto a `~/.local/bin/ilutex-gui`. El de sistema (`package()`) usa `/usr/bin/ilutex-gui`. |
| Drift versión instalada vs repo | `make check-installed` compara `Cargo.toml` con el CLI que resuelve `PATH`, las copias de usuario y sistema, las unidades y los `.desktop` presentes. Si solo difiere `PATH`, usa `type -a ilutex` para localizar la instalación que tiene prioridad. |

## Precedencia de canales

Orden típico en el shell: shim de mise → `/usr/bin` → `~/.local/bin`. Una
instalación de usuario 3.1.x no surte efecto si un paquete de sistema o un
shim antiguo gana. El instalador avisa cuando las versiones difieren; el
`.desktop` de usuario no depende del `PATH`.

Tras publicar el tag `vX.Y.Z`, recalcula checksums de AUR/omarchy con
`updpkgsums` (el tarball de GitHub no es reproducible).

## Instalación offline (ILUTEX_ROOT)

Para escenificar solo los ficheros root en un root alternativo —imágenes,
chroots, contenedores sin systemd— sin compilar ni tocar la sesión:

```bash
ILUTEX_ROOT=/ruta/al/root ./scripts/install.sh
# equivalente: ILUTEX_ROOT=/ruta/al/root ./scripts/install-cli.sh
```

Deja, bajo `$ILUTEX_ROOT`: `usr/lib/udev/rules.d/70-ilutex.rules` (origen
empaquetado que usa pkexec), `etc/udev/rules.d/70-ilutex.rules` (regla
activa), `usr/lib/sysusers.d/ilutex.conf`, `usr/lib/tmpfiles.d/ilutex.conf` y
el candado `run/ilutex/writer.lock` (modos `0750`/`0660`).

- Sin `ILUTEX_ROOT`, el instalador funciona en vivo como siempre.
- Con `ILUTEX_ROOT` relativa el instalador sale **2** y no toca el host.
- El modo offline **no usa sudo** ni `udevadm` y no depende de systemd: el
  candado se crea directamente. La propiedad `root:ilutex` la fija quien
  instale ese root como root (p. ej. el empaquetador).
- `systemd-sysusers --root` se usa si está disponible para dejar el grupo
  `ilutex` en `$ILUTEX_ROOT/etc/group` (best-effort).
- La GUI (`install-gui.sh`) no participa en `ILUTEX_ROOT`.

## Árbol de release (tarball)

Un solo contrato en `scripts/release-tree.sh`:

| Operación | Qué hace |
| --- | --- |
| `stage_release_tree DEST` / `scripts/release-tree.sh stage DEST` | Copia desde el repo y `target/release/`: `ilutex`, `ilutex-gui`, `ilutex-gui-tray`, `assets/icons/ilutex.svg`, `packaging/{desktop,systemd,glib,udev,sysusers.d,tmpfiles.d}`, `README.md`, `LICENSE`, `CHANGELOG.md`. Falla si falta un origen. |
| `check_release_tree DIR` / `scripts/release-tree.sh check DIR` | Exige esas rutas y que los tres binarios sean ejecutables. Sale **2** si falta algo. |

`release.yml` empaqueta con ese script (no copia a mano). Con
`ILUTEX_RELEASE_DIR`, el instalador resuelve los tres binarios en la **raíz**
del tarball (no en `target/release/`). `install.sh` llama a
`check_release_tree` **antes** de `install-cli.sh`, `sudo`, `cargo` o `pnpm`.

Ensayo local sin privilegios ni WebKit:

```bash
bash scripts/test-release-install.sh
```

Enganchado en `make smoke` / `scripts/smoke.sh`.

## Instaladores separados y `--release`

| Script | Privilegio | Qué instala |
| --- | --- | --- |
| `scripts/install-cli.sh` | sudo (vivo) | binario en `~/.local/bin`, udev en `/usr/lib` + `/etc`, sysusers, tmpfiles |
| `scripts/install-gui.sh` | usuario | GUI, desktop, icono, unidades systemd de usuario |
| `scripts/install.sh` | orquesta ambos | camino documentado; acepta `--release` |

```bash
./scripts/install.sh --release v3.1.1
```

Descarga `ilutex-v3.1.1-linux-x86_64.tar.gz` y `SHA256SUMS`, ejecuta
`sha256sum -c SHA256SUMS --ignore-missing` y, si `gh auth status` es OK,
`gh attestation verify … --repo Soluciones-Alexendros/ilutex`. Sin
`--release` no hay red: se compila el árbol local. El tarball debe cumplir
el contrato de `check_release_tree` o la instalación sale 2 sin copiar.

**udev y pkexec.** El origen privilegiado es siempre
`/usr/lib/udev/rules.d/70-ilutex.rules` (mismo path que el `.deb`). La
instalación local con sudo también lo materializa ahí además de `/etc`.
No se copia la regla a `~/.local` para elevar privilegios. La GUI
(`gui/client.py`) llama a `pkexec` con argv absolutos allowlistados (sin
`sh -c`) y solo si el SHA-256 del origen coincide con
`UDEV_RULES_SHA256` (= `packaging/udev/70-ilutex.rules`).
