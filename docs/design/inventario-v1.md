# Inventario de la mesa v1 (F−1)

Anclado a `origin/main` tras VisualManual 2.0.0 (`feat(desktop)` #121).
Cierra las decisiones R-10 y R-11 del plan mesa v2 v1.1.

## Frontend

| Pieza | Valor medido |
| --- | --- |
| Ruta | `apps/desktop/` |
| Bundler | Vite 7.3.7 (`vite.config.ts`) |
| Lenguaje | TypeScript 5.9.3 |
| Gestor | pnpm 11 (`packageManager`, `pnpm-lock.yaml`) |
| Entrada | `src/index.html` → `src/main.ts` |
| Estilos | VisualManual 2.0.0 vendorizado + `il-tokens.css` / `il-components.css` |
| Fuentes | Geist (woff2 en `vendor/visualmanual/`), no Inter |
| Pruebas UI | Playwright 1.57 + `@axe-core/playwright` 4.10.2 en `apps/desktop/tests/` (Chromium en CI) |

**R-10 (cerrada):** hay bundler (Vite). Se conserva Vite. No se añade Vitest.
El modelo puro de v2 se prueba con `node --test` sobre JS emitido por `tsc`.
El arnés nuevo vive en `tools/ui-tests` y no entra en el `.deb`.

## Tauri

| Clave | Valor |
| --- | --- |
| Versión | tauri =2.13.0 (`apps/desktop/src-tauri/Cargo.toml`) |
| Producto | `ilutex` / binario `ilutex-gui` |
| Ventana | 460×720, label `main` |
| `withGlobalTauri` | `true` (F5a → `false`; el front usa `@tauri-apps/api`) |
| `freezePrototype` | `true` |
| CSP | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src ipc: http://ipc.localhost; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'` — sin `unsafe-inline` ni `unsafe-eval`; falta `font-src 'self'` (F5a) |
| `devtools` | no está en las features del crate |
| Plugins Tauri | ninguno de shell / fs / opener / http |

## Capacidades IPC (`capabilities/default.json`)

Un permiso por comando: `set_color`, `get_status`, `preview_scaled`,
`set_brightness`, `run_animation`, `stop_animation`, `animation_phase`,
`restore_color`, `power_off`, `get_prefs`, `set_prefs`, `permission_help`,
`run_diagnosis`, versión de app, `core:window:allow-close`.

Entrada tipada en Rust (`hex: String`, `pct: u32`, DTO de prefs, `mode: String`).
Errores: cadena con código estable vía `permissions::map_error`
(`teclado.no_encontrado`, `acceso.*`, `escritor.ocupado`, …).

## Parser de color (R-11 cerrada)

Fuente única: `ilutex_core::color::parse_color` (también `api::parse_color`).
Acepta hex ASCII de 6 dígitos con `#` opcional y nombres (`red`, `white`,
`off`, …). Una regex solo-hex en la UI divergiría. F5a expone IPC
`parse_color`; la UI solo avisa de vacío o caracteres no ASCII.

## Comportamiento de la v1

| Tema | Medido |
| --- | --- |
| Brillo `+`/`−` y `Ctrl+↑/↓` | ±1 |
| Botones ±10 | presentes en la barra |
| Contrato de escritura | color/brillo → Pendiente; solo Fijar / animación / apagar / reaplicar escriben HID |
| `set` | detiene animación y persiste color |
| `stop` | restaura color guardado; modo vuelve a fijo |
| Salida | `Ctrl+Q`; `Q` sin modificador si atajos de una tecla; confirmación solo con pendiente |
| Vista previa | `<canvas>` + chip al 100 %; escala vía `preview_scaled` |
| Preferencias | `<details>` sin `open` (colapsadas); casillas nativas |
| Acciones | Fijar, Respirar, Arcoíris, Detener (si anima), Reaplicar, Apagar |
| i18n | `i18n.ts` → `po/` con `scripts/check-i18n.py`; es/en |
| `innerHTML` | ausente en `apps/desktop/src` |
| Tema UI | sistema / claro / oscuro (`visualmanual-theme` en `localStorage`) |

## Bandeja

Proceso aparte `ilutex-gui-tray` (`crates/ilutex-tray`, ksni / StatusNotifier).
No es `ilutex-gui --tray`. Menú v1: Mesa de luz, Fijar, Respirar, Arcoíris,
Detener, Reaplicar, Apagar, Salir.

## Toolchain

Sin `rust-toolchain.toml` ni `mise.toml`. Job `msrv`: núcleo 1.87;
escritorio declara `rust-version = "1.92"`. Un pin de workspace en 1.92
rompería `msrv`; F5b no puede imponer eso.

## Tokens

`--ds-*` (VisualManual) + `--il-*` locales (ADR 17–18).
`make check-ui` rechaza literales fuera de lista blanca.
Único literal de color permitido en hojas `il-*`: `--il-stage-bg`.

## Línea base a medir en F0

Tamaños CSS reales de controles, contrastes numéricos de pares
`--ds-muted-foreground` / `--ds-foreground` sobre superficie, presupuestos
de arranque y peso de JS+CSS. Capturas de referencia de la v1 intacta.
