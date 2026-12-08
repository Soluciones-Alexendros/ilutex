# AGENTS.md

**Destinatarios:** agentes de código y el rol Mantenedor que trabajen en este repositorio.  
**Propósito:** contrato operativo. Homogeneizamos **nombres y contratos**, no el lenguaje ni la API del producto.

## Fuentes de verdad (orden)

1. [README.md](./README.md) — uso de la CLI y la mesa de luz
2. Este archivo
3. [ARCHITECTURE.md](./ARCHITECTURE.md)
4. [docs/architecture/decisions/DECISIONS.md](./docs/architecture/decisions/DECISIONS.md)
5. [CONTRIBUTING.md](./CONTRIBUTING.md)
6. [SECURITY.md](./SECURITY.md)

No reinventes requisitos. Si falta ancla, paras y preguntas.

## Unidad de trabajo

```
Objetivo: <resultado verificable>
Traza: <ADR / issue / comando CLI>
Alcance: <archivos>
Exclusiones: <qué no harás>
Pruebas: make test / make smoke
Criterio de cierre: CI quality + test + build + smoke verdes
```

Una sesión = una unidad cohesiva. PR pequeño. Mensajes al humano y commits en español (Conventional Commits).

## Autonomía

**Puedes sin preguntar**

- Tests que fijan comportamiento ya aceptado
- Corregir fmt/clippy/rustdoc/py_compile causados por tu cambio
- Docs de guía/runbook en español
- Refactors locales que no cambien la CLI pública ni `crates/ilutex-core/src/protocol.rs`

**Requiere confirmación**

- Dependencia Cargo de producción (ADR 2: `[dependencies]` vacío; `criterion` solo en `[dev-dependencies]`)
- Cambiar informes HID, ioctl o `protocol.rs` → ADR previo
- Publicar tags o el AUR (el humano lanza el tag `vX.Y.Z`)
- Exponer el CLI como cdylib/FFI (ADR 9, aplazada)

## Stack y comandos

- Rust workspace: núcleo+CLI MSRV 1.87 (`crates/ilutex-core`, `crates/ilutex-cli`); desktop MSRV 1.92 (`apps/desktop`)
- CLI sin crates externos en producción; mesa Tauri (`apps/desktop`, WebKitGTK)
- Empaquetado: `cargo-deb`, AUR (`packaging/aur/`), udev/systemd

```bash
make lint
make test
make build
make smoke
make check-ui
make validate
```

**UI (mesa):** tokens VisualManual/`--il-*` (ADR 17–18), un solo botón principal
(v1 «Fijar»; v2 «Aplicar al teclado»), literales y catálogos vía `make check-ui`;
no scrapear textos de error en el frontend (códigos estables desde Rust).

CI principal (`.github/workflows/ci.yml`): `quality`, `test`, `test-arm64`, `msrv`, `build`, `smoke`, `desktop` y `ci-gate`. El clippy de `quality` excluye `ilutex-desktop` (WebKit); ese crate se comprueba en `desktop`. Release queda en `release.yml`.

## Convenciones

- Ramas `feat/` `fix/` `docs/` `chore/` (los agentes Cloud usan `cursor/…`)
- Idioma: README/CONTRIBUTING/docs de guía en español
- No commitees `target/`, `__pycache__/`, `TASKS.md` ni secretos
- `TASKS.md` es local (`TASKS.example.md` es la plantilla)

## Layout

```
crates/ilutex-core/   Núcleo HID (protocol, lamp, color, state, api)
crates/ilutex-cli/    Binario `ilutex`
apps/desktop/         Mesa Tauri (`ilutex-gui`)
packaging/            udev, systemd, desktop, debian, AUR
scripts/              install.sh (+ install-cli/gui), smoke.sh
docs/                 architecture/, guides/, runbooks/
po/                   gettext (mesa; ADR 14)
```

## Definition of Done

- Criterios de la traza cumplidos
- Jobs `quality`, `test`, `test-arm64`, `msrv`, `build`, `smoke`, `desktop` y `ci-gate` verdes
- Docs canónicos actualizados si cambia el contrato
- Sin secretos en el diff

## Learned User Preferences

- «Build» significa implementar el plan actual o adjunto: no reeditar el fichero del plan ni recrear los to-dos ya creados.
- Tras cerrar un incremento, limpia PRs obsoletas/draft y ramas remotas ya fusionadas cuando el operador lo pide (o como parte del cierre/monitorización).
- Al monitorizar una cola de PRs, actualizar ramas BEHIND (`gh pr update-branch`) y mantener auto-merge squash para integración secuencial; no usar `--admin`.
- Ante checks o workflows de CI duplicados, consolida o elimina la redundancia en lugar de dejar pipelines equivalentes en paralelo.
- Ramas nuevas desde `main` para PRs de agente local usan el prefijo `cursor-alexendros/` (además del `cursor/…` de Cloud).
- El tag/push de una versión solo se hace con autorización explícita del operador para esa versión.
- Ante «Continua» o cadenas en paralelo, inventariar worktrees, PRs y `main` antes de relanzar; no duplicar PRs abiertas — continuar esas ramas. En esas cadenas, `gh` no interactivo (sin `--web`) y sin esperar confirmación humana; se puede apilar o rebasear sin bloquear por merges pendientes si los diffs no chocan.
- Las suscripciones `subscribe_github_ci` / `subscribe_github_pr` las crea el agente padre; desde un subagente fallan.
- En rediseños de mesa/UI, inventariar el código real antes de adoptar tokens, tipografías o stack del plan/mockup; no sustituir VisualManual ni el bundler ya aceptados por propuestas provisionales del informe.

## Learned Workspace Facts

- Remoto canónico en GitHub: `Soluciones-Alexendros/ilutex`.
- El job `quality` incluye gitleaks (binario y action), `cargo-audit`, `cargo tarpaulin --fail-under 70` sobre `ilutex-core`, clippy del núcleo y de la bandeja, y el typecheck pnpm de la mesa. No hay `pip-audit` ni `unittest` de la GUI Python: `gui/` se retiró. WebKit, el `.deb` y la ventana mock viven en el job `desktop`.
- `release.yml` firma artefactos con cosign keyless; el árbol tras `build --locked` debe quedar limpio, incluido `apps/desktop/src-tauri/gen/schemas/capabilities.json` alineado con la regeneración Tauri (p. ej. `core:window:allow-close`).
- Empaquetado de release: `scripts/release-tree.sh` (`stage_release_tree` / `check_release_tree`); el instalador resuelve binarios del tarball vía `ILUTEX_RELEASE_DIR`.
- Canales de distribución a alinear en instalador y docs: AUR, Debian/`cargo-deb`, paquetes npm por plataforma y pkgs Omarchy.
- Cadenas de PRs en paralelo usan worktrees aislados bajo `ilutex-worktrees/<slug>/` desde `origin/main`; el workspace abierto puede no ser `main`.
- Runtime `/run/ilutex` debe ser `0750 root:ilutex` (lock `0660`); modos más abiertos hacen que el CLI rechace escrituras.
- Unidades systemd `--user` sin `ProtectSystem` ni `ProtectClock`: en systemd 262 esas opciones montan un user namespace (root y el grupo `ilutex` se ven como 65534) y `ProtectSystem=strict` deja `/run` en solo lectura; con ellas el candado queda inutilizable. No reintroducirlas.
- Estado persistido usa `restore_policy` (p. ej. `user` / `never`); `restore_on_login` quedó migrado.
- VisualManual vive en `apps/desktop/src/vendor/visualmanual/` (VERSION + hashes; Geist); CSP sin inline — `theme-boot.js` y CSSOM para color dinámico; tokens `--ds-*` / `--il-*`.
- Mesa v1/v2 coexisten vía `ILUTEX_UI` (defecto `v1`; entradas `index.html` / `v2.html`). Color/brillo quedan Pending hasta aplicar (v1 «Fijar»; v2 «Aplicar al teclado»); animaciones usan el color guardado. Efectos v2: Continuo/Respirar/Arcoíris. Prefs de UI en localStorage; `restore_policy` y bandeja en estado versionado.
- Arnés UI en `tools/ui-tests` (`node --test`, contraste, golden de capacidades/bandeja); validación de color canónica en Rust (`parse_color`), no un parser divergente en la UI.
