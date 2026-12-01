# Spike Tauri Fase 0 — informe

**Rama:** `cursor-alexendros/chore/spike-tauri-fase0`  
**Alcance:** fachada `ilutex::api` + app vanilla en `apps/desktop/` (fuera del workspace raíz).  
**Paridad GUI Python / merge / tag:** fuera de alcance.

## Recomendación

**No-go de cierre por memoria** en este AERO X16 (2026-12-01, Hyprland, `/dev/hidraw4`). Los pasos A4 de color, de parar el arcoíris y de permiso pasan. El teclado es interno: no se desenchufó. La memoria del árbol Tauri queda muy por encima de la GUI Python 3.1.1, también con `WEBKIT_DISABLE_DMABUF_RENDERER=1` y `WEBKIT_DISABLE_COMPOSITING_MODE=1`. La Fase 1 está en `main`; esta medición no la deshace y no da por cerrada la paridad de memoria.

La frase de Fase 0 («en esta máquina no hay hardware») queda superada: el host es el AERO y el hidraw responde.

## Medición AERO X16 (2026-12-01)

Binario `target/release/ilutex-gui` con `--features ilutex-desktop/custom-protocol` (sin ese feature el release pide `http://localhost:1420` y la ventana no es la mesa). Frente embebido: `tauri://localhost/`.

| Artefacto | Bytes | Umbral |
|---|---|---|
| `ilutex-gui` | 6 240 280 (5,95 MiB) | ≤ 8 MiB |
| `ilutex-gui-tray` | 2 846 896 | — |
| `ilutex` | 432 352 | — |
| `.deb` `ilutex_4.0.0-1_amd64.deb` | 2 470 840 (2,36 MiB) | ≤ 5 MiB (CI) y ≤ 10 MiB (plan) |
| Installed-Size | 9326 KiB (9,11 MiB) | ≤ 15 MiB |

### A4

| Paso | Resultado | Evidencia |
|---|---|---|
| 1. `info --json` antes | **pass** | `state=ffb86b`, `mode=fijar`, `device=/dev/hidraw4`. El brillo persistido al empezar era 47; al cerrar se dejó en 13. |
| 2. Fijar `#00ff00` desde la app | **pass** | Clic en el swatch Green. `info` → `00ff00`. [a4-02-verde.png](evidence/a4-02-verde.png) |
| 3. `set rojo` y refresco | **pass** con matiz | `rojo` no es preset: exit 1, mensaje con la lista (`red`, `green`, …). `set red` → `ff0000`. Al reabrir la mesa (no hay poll) la línea dice `ff0000`. [a4-03-rojo.png](evidence/a4-03-rojo.png) |
| 4. Rainbow y «Fix» | **pass** | `ilutex animation rainbow` dejó `mode=rainbow` y el proceso vivo. «Fix» (`#btn-fix`) lo mató y volvió a `mode=fijar`, `state=ff0000`. [a4-04-fijar.png](evidence/a4-04-fijar.png) |
| 5. Quitar permiso / desenchufar | **pass** el permiso; desenchufe no aplica | Teclado interno, no se desenchufó ni se tocó la regla udev. Se retiró la ACL `uaccess` de `alexendros` en `/dev/hidraw4` y se restauró. CLI exit 1: `no se pudo abrir /dev/hidraw4: Permission denied (os error 13)…`. La mesa no entra en pánico: al pulsar «Fijar» muestra el texto de `permission_help`. El color siguió en `ffb86b`, brillo 13. [a4-05-error.png](evidence/a4-05-error.png) |
| 6. Capturas | **pass** de lo ejecutado | [a4-01-abierta.png](evidence/a4-01-abierta.png) (`ffb86b`), más las de los pasos 2–4. La ventana en mosaico recorta los botones; el estado se leyó del DOM y de `info --json`. |

A4 queda en 6/6 con ese matiz: el desenchufe físico no se hizo.

### A8

Tiempo hasta el primer `get_status` pintado (`console.info`, 5 arranques): 69, 67, 67, 65 y 67 ms. **Mediana 67 ms.** D8 (≤ 1–2 s) **pass**.

PSS `smaps_rollup` del árbol (ventana + WebKitWebProcess + WebKitNetworkProcess), KiB:

| Ejecución | Ventana | WebProcess | NetworkProcess | Total |
|---|---|---|---|---|
| 1 | 75202 | 121961 | 32154 | 229317 |
| 2 | 75002 | 123140 | 31977 | 230119 |
| 3 | 75456 | 123066 | 31927 | 230449 |
| 4 | 75187 | 123053 | 31980 | 230220 |
| 5 | 75416 | 122706 | 31969 | 230091 |

Mediana del total: **230119 KiB (224,7 MiB)**.

Referencia GUI Python 3.1.1 (`/usr/bin/ilutex-gui` → `~/.local/share/ilutex/gui/main.py`), tres ejecuciones, un solo proceso: 72259, 72303 y 72345 KiB. Mediana **72303 KiB (70,6 MiB)**.

Δ sin mitigar: **+218 %**. Con `WEBKIT_DISABLE_DMABUF_RENDERER=1` y `WEBKIT_DISABLE_COMPOSITING_MODE=1` (tres ejecuciones, totales 193591, 193163 y 193740 KiB; el WebProcess baja de ~123 MiB a ~92 MiB; el pintado baja a 51, 48 y 48 ms): mediana **193591 KiB**, Δ **+168 %**. Sigue por encima del techo de +50 %.

**Decisión A8: no-go.** El plan tumba el cierre si el árbol supera a la GUI Python en más de un 50 % y las dos variables no lo bajan de ese techo.

### Bandeja (D3) y accesibilidad (D21)

- Hyprland / Quickshell: `ilutex-gui --tray` hace exec de `ilutex-gui-tray`. PSS **2581 KiB**. Sin proceso WebKit. En el bus de sesión aparece `org.kde.StatusNotifierItem-*` y el watcher es Quickshell (`org.kde.StatusNotifierWatcher`). No hay captura del icono en la barra.
- GNOME y KDE: **not_run** (esta sesión es Hyprland).
- Teclado: con el foco en `class=ilutex-gui`, Tab dejó el foco en `#brightness`.
- Orca: **not_run** (no está instalado). El bus at-spi (`/run/user/1000/at-spi/bus_0`) rechaza la conexión; la mesa arranca igual y lo registra como aviso.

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
| A4 | Teclado real AERO X16 | **pass** | 2026-12-01: pasos 1–4 pass. Paso 5: permiso uaccess retirado y restaurado; desenchufe no aplica (teclado interno). |
| A5 | Sin root | **pass** (local) | `rg pkexec\|sudo apps/desktop` vacío |
| A6 | Superficie mínima Tauri | **pass** (local) | Solo `allow-set-color` / `allow-get-status`; sin plugins; CSP estricta; `crate-type = ["rlib"]` |
| A7 | Tamaño binario y `.deb` | **pass** (local) | 3,53 MiB / 1,54 MiB |
| A8 | Memoria y arranque AERO X16 | **no-go** | Mediana 67 ms al primer pintado; PSS +218 % vs Python, +168 % con mitigación WebKit |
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

## Puerta Fase 1 (A4 / A8) — operador

**Fecha registro (Build aprobado):** 2026-12-01. **Host:** el mismo AERO X16 (Hyprland, `/dev/hidraw4`). La nota de Fase 0 que decía que no había teclado queda sustituida por la medición de arriba.

| ID | Resultado | Notas |
|---|---|---|
| A4 | **pass** (2026-12-01) | Pasos 1–4 pass en `/dev/hidraw4`. Paso 5: ACL de usuario retirada y restaurada; error legible en CLI y en la mesa. Desenchufe físico no aplica. |
| A8 | **no-go** (2026-12-01) | PSS del árbol Tauri +218 % respecto a la GUI Python; con las dos variables WebKit, +168 %. Techo del plan: +50 %. |

**Decisión de arranque Fase 1 (histórica, antes de medir):** **go condicionado** para implementación. **Decisión de cierre tras medir en este AERO:** **no-go**.

- El plan Fase 1 fue revisado y el Build aprobado por el operador; el ADR 15 pasa a **aceptada** en ese marco (PR1), no como sustituto de evidencia A4/A8.
- **D8** mediana 67 ms: dentro de ≤1–2 s. **D9** no se cumple (+218 % sin mitigar, +168 % con las dos variables).
- Esas variables ya se midieron en la sección de arriba. Umbral de producto D9: ≤ +10 %. Techo que tumba el cierre: +50 %.

## Archivos clave

- Fachada: `crates/ilutex-core/src/api.rs` (tras PR2 workspace), antes `src/api.rs`
- App: `apps/desktop/` (`ilutex-gui`)
- CI: job `desktop-spike` → `desktop` en Fase 1 (PR9 entra en `ci-gate`)