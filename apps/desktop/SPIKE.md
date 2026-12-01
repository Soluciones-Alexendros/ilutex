# Spike Tauri Fase 0 — informe

**Rama:** `cursor-alexendros/chore/spike-tauri-fase0`  
**Alcance:** fachada `ilutex::api` + app vanilla en `apps/desktop/` (fuera del workspace raíz).  
**Paridad GUI Python / merge / tag:** fuera de alcance.

## Recomendación (borrador)

**Seguir hacia Fase 1** con la condición de validar A4 y A8 en el AERO X16 con teclado real. En esta máquina no hay hardware ni la GPU de referencia; el núcleo, el empaquetado Tauri y la superficie de seguridad cumplen los criterios automatizables.

## Medidas (box local, 2026-12-01)

Entorno: Debian 13 (trixie), Rust stable del host, `@tauri-apps/cli` 2.13.0, `tauri` crate 2.13.0, `wry` 0.58.2, backend mock salvo que se indique, build release con `opt-level = "s"`, LTO, strip, `panic = abort` en `apps/desktop/src-tauri/Cargo.toml`.

| Métrica | Valor medido aquí | Umbral spike |
|---|---|---|
| Binario `ilutex-gui` (release, strip) | 3 695 464 B (~3,53 MiB) | ≤ 8 MiB |
| `.deb` Tauri | 1 613 864 B (~1,54 MiB) | ≤ 5 MiB |
| Tests núcleo (`cargo test`, raíz) | 83/83 | ≥ 83 |
| Test mock desktop | 1 passed | obligatorio |
| `cargo audit` (desktop) | 0 vulnerabilidades; 1 aviso `chrono` unmaintained (RUSTSEC-2026-0543) | 0 vuln críticas/altas |
| `pnpm audit --prod` | sin dependencias de runtime npm | — |
| MSRV Tauri (`rust-version` desktop) | **1.92** (no comprobado 1.87 con Tauri en este spike) | documentar |

Referencia del plan (otro entorno, §5 del spike): binario ~3,69 MiB, `.deb` ~1,54 MiB, 407 entradas en `Cargo.lock` del desktop.

## Fricciones y riesgos

- **MSRV:** `tauri` 2.13 exige Rust ≥ 1.92; el repo raíz sigue en 1.87 para `ilutex`. En producto habrá que fijar toolchain distinto para `ilutex-gui` o subir MSRV con ADR.
- **Bundler GStreamer:** el `.deb` de Tauri descarga `libgsttauriasset.so` desde GitHub (riesgo R2 del plan).
- **WebKit / memoria:** sin GPU AERO; variables `WEBKIT_DISABLE_DMABUF_RENDERER` y `WEBKIT_DISABLE_COMPOSITING_MODE=1` no se midieron aquí.
- **ADR 9:** la GUI deja de ser solo subproceso; ver ADR 15 (propuesta).

## Criterios A1–A11

| ID | Criterio | Estado | Evidencia / notas |
|---|---|---|---|
| A1 | Núcleo como lib no rompe CLI | **pass** (local + CI tras tests api) | tarpaulin ≥70 %; 86+ tests; `[dependencies]` vacío |
| A2 | App compila en CI | **pass** | Job `desktop-spike` verde en PR #75 (run post-`4686c45`) |
| A3 | Mock punta a punta | **pass** (CI) | Test mock unitario + ventana en Xvfb (mismo `xvfb-run`) |
| A4 | Teclado real AERO X16 | **not_run** | Sin hardware en este host; checklist manual para Alejandro |
| A5 | Sin root | **pass** (local) | `rg pkexec\|sudo apps/desktop` vacío |
| A6 | Superficie mínima Tauri | **pass** (local) | Solo `allow-set-color` / `allow-get-status`; sin plugins; CSP estricta; `crate-type = ["rlib"]` |
| A7 | Tamaño binario y `.deb` | **pass** (local) | 3,53 MiB / 1,54 MiB |
| A8 | Memoria y arranque AERO X16 | **not_run** | Requiere `memrun.sh` con GPU real |
| A9 | Cadena de suministro | **pass** (local audit) | `cargo audit` desktop; CI repite en job |
| A10 | Este SPIKE.md | **pass** | Incluye métricas, huecos y ADR 15 propuesto |
| A11 | Nada irreversible | **pass** | PR #75 borrador, `mergedAt=null`; núcleo en `ci-gate` verde |

## Checklist A4 (operador, AERO X16)

1. `ilutex info --json` antes del color.
2. Fijar `#00ff00` desde la app → `info` muestra `00ff00` y teclado verde.
3. `ilutex set rojo` + «actualizar» en la app → `ff0000`.
4. Con `ilutex animation rainbow`, «Fijar» detiene y fija color.
5. Quitar permiso udev / desenchufar → error legible, sin pánico.
6. Capturas o vídeo en este fichero.

## ADR

- **ADR 15** (propuesta): [`docs/architecture/decisions/DECISIONS.md`](../../docs/architecture/decisions/DECISIONS.md) — GUI Tauri enlaza núcleo como `rlib`; acota ADR 2 al paquete `ilutex`.

## Archivos clave

- Fachada: `src/api.rs`, `src/lib.rs`
- App: `apps/desktop/` (`ilutex-gui`)
- CI: job `desktop-spike` en `.github/workflows/ci.yml` (fuera de `ci-gate`)