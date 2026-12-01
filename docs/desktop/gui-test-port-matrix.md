# Matriz `gui/tests` → mesa Tauri (D10)

`gui/tests/` se retiró con la GUI Python. No queda runtime `python3-gi`.
La cobertura que sigue viva está en Rust y en `scripts/smoke.sh`.

| Antes (`gui/tests`) | Ahora | Estado |
|---|---|---|
| Cliente, permisos, mensajes de udev | `apps/desktop/src-tauri/src/permissions.rs` | tests del módulo |
| Ajustes y esquema | `apps/desktop/src-tauri/src/prefs.rs` | tests del módulo |
| Autostart de la bandeja | `apps/desktop/src-tauri/src/autostart.rs` | tests del módulo |
| Lanzar la CLI (animación, stop, restore) | `apps/desktop/src-tauri/src/cli_spawn.rs` | tests del módulo |
| Comandos de la mesa | `apps/desktop/src-tauri/src/lib.rs` | tests del módulo |
| Bandeja SNI | `crates/ilutex-tray` | sin `#[test]`; el job `desktop` la compila y `scripts/smoke.sh` comprueba unidad, `Exec` y ausencia de `pkexec` |
| Empaquetado, udev, systemd, i18n | `scripts/smoke.sh` | smoke |
| Vista previa / colores Python | `ilutex-core` (`color`, `hsv`) + `apps/desktop/src/preview.ts` | el núcleo tiene tests; el canvas TS no tiene suite propia |

Los casos Python que no tienen fila aquí se descartaron con `gui/`. No se reescriben.
