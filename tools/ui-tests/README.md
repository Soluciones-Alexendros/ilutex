# Arnés UI (mesa v1/v2)

Fuera del `.deb`. Capas:

| Capa | Comando | Motor |
| --- | --- | --- |
| L0 | `make ui-l0` | Node (contraste, innerHTML, golden, estado v1/v2, errores) |
| L1 | `cargo test -p ilutex-desktop` + L0 state | Rust / Node |
| L2 | `pnpm test:ui` en `apps/desktop` | Playwright (Chromium/WebKit) |
| L3 | `make ui-visual` | `tauri-driver` + WebKitGTK en imagen por digest |
| L4 | runbook de release | teclado real |

Baselines visuales: etiqueta `ui-baseline-approved` en el PR.
`ILUTEX_UI=v1|v2` (defecto v1). Retirada del interruptor: F8 / release posterior.
