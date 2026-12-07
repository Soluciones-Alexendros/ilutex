# Runbook: verificación de candidata de la mesa

## Automatizado (esta sesión / CI)

| Comprobación | Comando | Evidencia |
| --- | --- | --- |
| Literales y vendor | `make check-ui` | PASS (sesión de implementación) |
| i18n | `make check-i18n` / `make i18n` | PASS |
| Typecheck / build front | `pnpm exec tsc --noEmit` · `pnpm build` | PASS |
| axe smoke | `pnpm run test:ui` | PASS local (Chromium del sistema); CI usa `playwright install` |
| Tests Rust mesa | `cargo test -p ilutex-desktop` | PASS (mapeo de códigos incluido) |
| `make validate` completo | — | **not_run** en esta sesión |

## Manual — AERO X16

Estado: **not_run** hasta evidencia de sesión con el teclado delante.

Checklist: brillo 1 / 13 / 50 / 100 %, respirar y arcoíris, permisos
`/run/ilutex` 0750, desconexión en caliente, grupo `ilutex`.

## Manual — Orca

Estado: **not_run**. Guion: recorrer Tab por estudio → paletas → brillo →
Fijar → ajustes; provocar error de permisos y comprobar que el `role=alert`
anuncia título y acción sin robar el foco.

## tauri-driver / WebKitGTK

Estado: **not_run**. Playwright en CI usa Chromium; un verde ahí no cierra
WebKitGTK.
