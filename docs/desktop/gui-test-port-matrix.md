# Matriz `gui/tests` → mesa Tauri (D10)

Histórico: la suite Python GTK4 vivía en `gui/tests/` (retirada en 4.0.0).

La cobertura equivalente hoy está en:

- `apps/desktop/src-tauri` — comandos Tauri, prefs, permisos, autostart (`cargo test -p ilutex-desktop`).
- `crates/ilutex-tray` — menú SNI y delegación al CLI (`cargo test -p ilutex-tray` / smoke).
- `scripts/smoke.sh` — empaquetado, systemd, i18n y binarios release.

Matriz detallada de casos heredados: ver commits previos a la retirada de `gui/`.