# Desarrollo

Checklist ejecutable (en orden; la fachada es `make validate`):

- [ ] `make lint` — fmt, clippy `--all-targets -D warnings`, rustdoc, `py_compile` de `scripts/*.py`
- [ ] `make test` — `cargo test -- --test-threads=1` (núcleo + mesa Tauri + bandeja)
- [ ] `make i18n` — regenera `po/ilutex.pot` desde `apps/desktop/src/*.ts` y compila `.mo` opcionales en `apps/desktop/locale/`
- [ ] `(cd apps/desktop && pnpm build)` — front de la mesa antes de `cargo build -p ilutex-desktop --release --features ilutex-desktop/custom-protocol` (sin el feature el binario abre `devUrl`)
- [ ] `make check-i18n` — coherencia `.pot`/`.po` y sin cadenas sin traducir
- [ ] `make smoke` — `./scripts/smoke.sh` (binario + GUI + packaging + tests unitarios)
- [ ] `./scripts/install.sh` — orquesta CLI (udev/sudo) + GUI; `--release <tag>` descarga y verifica artefactos

## Calidad

- **Tests de la mesa**: `cargo test -p ilutex-desktop -p ilutex-tray`
  (también dentro de `make test` y, si hay headers WebKit, de `make smoke`).
  El job `desktop` los corre en CI. No hay paquete `gui/` ni unittest Python.
- **Lints**: `Cargo.toml` activa `missing_docs` y el grupo
  `clippy::pedantic`; deben quedar limpios con
  `cargo clippy --all-targets -- -D warnings` (incluidos ejemplos y tests)
  y sin warnings de rustc. Los pocos `#[allow]` puntuales (matemática HSV,
  casts acotados de la animación y despacho del CLI) existen donde un cambio
  de tipos alteraría el comportamiento.
- **Rustdoc**: `RUSTDOCFLAGS="-D warnings" cargo doc --no-deps` valida los
  `//!` de módulo y los `///` de los elementos públicos. Los mensajes del
  **CLI Rust** están en español a propósito (identidad del proyecto); la
  **GUI** sí es traducible: msgids en inglés con catálogos `po/es.po` y
  `po/en.po` (ver ADR 14).
- **Benchmarks (camino puro)**: `cargo bench -p ilutex-core` ejecuta
  `crates/ilutex-core/benches/set_bench.rs` e `info_bench.rs` con
  `criterion` (solo `[dev-dependencies]`, ADR 2/10). Miden
  parseo/escala/construcción de informes y `parse_attrs` / ioctl request
  **sin** abrir el AERO X16. El workflow
  [`.github/workflows/benchmark.yml`](../../.github/workflows/benchmark.yml)
  guarda o compara baselines contra `main` y avisa si no hubo comparación.
  Un resultado ruidoso **no** bloquea el merge. El ejemplo ligero
  `cargo run --release --example bench_colors` (`Instant` + `black_box`)
  se conserva.
- **Sonda de tramos**: con `ILUTEX_TIMING=1` el núcleo escribe a stderr
  microsegundos de `sysfs`, `group`, `lock`/`flock`, `hid_open`, `ioctl` y
  `persist`. Sirve para la línea base en el AERO X16; no sustituye el
  presupuesto de 50 ms.
- **Presupuesto hardware (manual)**: p95 ≤ **50 ms** para `ilutex set`
  contra el teclado real. Procedimiento y muestras en
  [latencia-hardware.md](./latencia-hardware.md). Esa medición **no** entra
  en CI (los runners no tienen el dispositivo) y **no** debe fallar jobs por
  hardware ausente.
- **Property tests**: `src/color.rs` y `src/protocol.rs` incluyen pruebas
  pseudoaleatorias deterministas con un xorshift64 de semilla fija (sin
  `proptest`, ver ADR 10); corren con el resto de `cargo test`.
- **Cobertura**: `cargo tarpaulin --fail-under 70` en el job `quality`
  (versión pinada; excluye `packaging/`/`examples/`/`benches/` y el
  entrypoint `src/main.rs`). Si el porcentaje cae, se añaden tests — no
  se baja el umbral. `proptest` no entra (ADR 10); `criterion` solo vía
  `[dev-dependencies]` en los benches.

Commits convencionales (`feat:`, `fix:`, `docs:`…). El CHANGELOG.md es un
resumen curado a mano por release; las notas del release las genera GitHub
(`generate_release_notes` en `release.yml`).
La versión canónica vive en `crates/ilutex-cli/Cargo.toml`.
`scripts/check-version.sh` la compara con `npm/package.json` y con la
sección preparada del CHANGELOG: un tag distinto es una nota si esa
sección coincide y un fallo si no. En cada push a `main`, `version.yml`
calcula el bump con `git-cliff --bumped-version`. Si hay bump, escribe la
versión en los `Cargo.toml` del workspace, en `npm/package.json` y en
`pkgver` del PKGBUILD, y abre el PR `chore(release): prepara vX.Y.Z` en
auto-merge. Tras el merge, el job `tag-after-merge` crea el tag `vX.Y.Z`.
El push del tag (con el secret `RELEASE_PAT`) dispara Release y NPM por
`on: push: tags: v*` (un push hecho con `GITHUB_TOKEN` no encadenaría
workflows). Si falta `RELEASE_PAT`, el workflow termina en verde con un
notice y no publica. Los commits `chore` no bumpan (`skip` en `cliff.toml`).

## Mesa de luz

El binario es `ilutex-gui` (Tauri). El release embebe `apps/desktop/dist`
solo con `--features ilutex-desktop/custom-protocol` (`make build` ya lo
pasa). Sin ese feature la ventana pide `devUrl`. La bandeja es el binario
aparte `ilutex-gui-tray`; `ilutex-gui --tray` lo ejecuta y no deja WebKit
residente.


## Empaquetado y release

- **Debian/Ubuntu (`.deb`)**: `cargo install cargo-deb --locked && cargo deb`
  produce `target/debian/ilutex_<versión>-1_amd64.deb` a partir de
  `[package.metadata.deb]` en `Cargo.toml`. Los scripts `postinst`/`prerm`
  viven en `packaging/debian/` y recargan udev/systemd; se instala con
  `sudo apt install ./ilutex_*.deb`.
- **Arch Linux (AUR)**: `packaging/aur/PKGBUILD` compila con
  `cargo build --release --locked` e instala binario, GUI, lanzador, icono,
  regla udev, unidades de usuario y licencia. Antes de publicar hay que
  rellenar el mantenedor, calcular `sha256sums` (`updpkgsums`) y regenerar
  `.SRCINFO` (`makepkg --printsrcinfo`); ver `packaging/aur/README.md`.
- **GitHub Releases**: al empujar un tag `vX.Y.Z`,
  `.github/workflows/release.yml` publica el tarball
  `ilutex-vX.Y.Z-linux-x86_64.tar.gz`, el `.deb`, un SBOM CycloneDX
  (`cargo-cyclonedx`), `SHA256SUMS` firmado (`SHA256SUMS.asc`, secret
  `ILUTEX_RELEASE_GPG_KEY`) y attestation de procedencia
  (`actions/attest-build-provenance`). Exporta `SOURCE_DATE_EPOCH` desde
  el commit del tag; el tarball de GitHub no es reproducible bit a bit.
  Clave pública: `packaging/keys/` (ver
  [`packaging/keys/README.md`](../../packaging/keys/README.md)).
  Comprobar un artefacto:

  ```bash
  gpg --import packaging/keys/ilutex-release.asc
  gpg --verify SHA256SUMS.asc SHA256SUMS
  gh attestation verify ilutex-vX.Y.Z-linux-x86_64.tar.gz --repo Soluciones-Alexendros/ilutex
  ```
- **npm**: `.github/workflows/npm.yml` compila x86_64 y arm64 y publica el
  meta-paquete `ilutex` (lanzador + postinstalador de regla udev y
  unidades systemd de usuario) junto a los paquetes de binario por
  plataforma `ilutex-linux-x64` y `ilutex-linux-arm64` (nombres
  planos: la cuenta del token no tiene el scope `@ilutex` y npm
  devuelve E404 al publicar en un scope inexistente). Las fuentes
  viven en `npm/`; el binario se copia en `npm/platforms/*/bin/` solo en CI
  (ignorado por git). Requiere el secret `NPM_TOKEN`. Prueba local con
  `npm pack` en `npm/` y en `npm/platforms/linux-x64/`.

## Variables de entorno para desarrollo/testing (multi-teclado)

Para probar con otros dispositivos LampArray sin recompilar, usa estas
variables de entorno que sobrescriben los valores por defecto del AERO X16:

| Variable | Descripción | Valor por defecto | Formato |
|---|---|---|---|
| `ILUTEX_VID` | Vendor ID USB | `0x0414` | hex u16 (`0414` o `0x0414`) |
| `ILUTEX_PID` | Product ID USB | `0x8104` | hex u16 (`8104` o `0x8104`) |
| `ILUTEX_HID_SIGNATURE` | Firma descriptor HID | `05 59 09 01 A1 01` | hex bytes (`05590901a101` o `0x05590901a101`) |

Ejemplo:
```bash
ILUTEX_VID=0x1234 ILUTEX_PID=0x5678 cargo run -- info
```

`ILUTEX_VID` e `ILUTEX_PID` son contrato de **desarrollo** hasta que un ADR
diga lo contrario. Un cambio incompatible (retirarlas, renombrarlas o alterar
su semántica de forma que rompa scripts existentes) se anuncia en
`CHANGELOG.md` y deja **una release de por medio** antes de aplicarlo, para
dar margen a quien las use en pruebas.

En tests unitarios: `crate::TEST_ENV_LOCK` serializa el acceso a `std::env`.
Ver tests en `src/protocol.rs` (`device_signature_tests`) y `src/lamp.rs`
(`vid_pid_override_tests`).

## Dónde documentar

| Cambio | Documento |
| ------ | --------- |
| Comando CLI o uso | `README.md` |
| Protocolo HID o capas | `ARCHITECTURE.md` + ADR si cambia el contrato |
| Fallo operativo (udev, dispositivo) | runbook en `docs/runbooks/` |
| Empaquetado / CI | `docs/runbooks/empaquetado.md` y `docs/guides/calidad.md` |
