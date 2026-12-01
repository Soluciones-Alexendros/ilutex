# Matriz `gui/tests` → mesa Tauri (D10)

| Módulo GUI | Destino Fase 1 | Notas |
|---|---|---|
| `test_colors.py` | **Portar** | Cubierto por `preview_scaled` + núcleo `color` |
| `test_client.py` | **Reemplazar** | Invoke Tauri en lugar de subproceso |
| `test_i18n.py` | **Portar** | `apps/desktop/src/i18n.ts` (es/en) |
| `test_theme.py` | **Descartar** | Tema vía `color-scheme` / CSS |
| `test_tray_*` | **Portar** | Bandeja SNI (libayatana, PR7) |
| `test_autostart_single_source.py` | **Portar** | PR6 GSettings/autostart |
| `test_dbus_control.py` | **Descartar** | Sin D-Bus en Tauri |
| `test_backend_async.py` | **Reemplazar** | Comandos `async` + `spawn_blocking` |
| `test_bootstrap.py` | **Portar** | Arranque mock + `ILUTEX_BACKEND` |
| `test_window_init.py` | **Portar** | Smoke ventana Xvfb (job `desktop`) |
| `test_compat.py` | **Revisar** | Solo Omarchy/GTK → recortar en corte |

Cierre en PR9: retirar `gui/tests` con la GUI Python.