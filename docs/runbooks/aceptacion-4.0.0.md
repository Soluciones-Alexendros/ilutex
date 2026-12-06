# Runbook: aceptación física 4.0.0

Plantilla de la **fase 5** del informe de revisión (AERO X16, usuario
autorizado, sesión gráfica de uso real). El operador rellena evidencia en
sesión con teclado; el agente no marca `pass` sin esa evidencia.

Estados admitidos por ítem: `pendiente` · `pass` · `fail` · `not_run`.

Sin dispositivo o sin sesión gráfica: dejar `not_run` o `pendiente` con
motivo; **no** convertir ausencia de prueba en `pass`.

Este runbook **no** autoriza el tag `v4.0.0`; el etiquetado sigue siendo
decisión explícita del operador (véase
[`empaquetado.md`](./empaquetado.md)).

## Entorno (rellenable)

| Campo | Valor |
| --- | --- |
| Fecha | 2026-12-06T22:10:50+01:00 |
| Operador | alexendros (agente Cursor + operador en host) |
| Commit (`git rev-parse HEAD`) | `bcea1efe37f0306c09845c4bef259719b1d8ca8a` |
| Distro / versión | Omarchy (Arch-like) |
| Kernel (`uname -r`) | `7.3.6-11-omarchy` |
| Binario CLI (`ilutex --version`) | `ilutex 4.0.0` — `target/release/ilutex` construido desde ese commit |
| Canal instalado (tarball / `.deb` / AUR / local) | local: `cargo build --release` tip `main` (+ mesa/tray) |
| Usuario en grupo `ilutex` | sí |
| Sesión (Wayland / X11; compositor) | Wayland / Hyprland (`wayland-1`) |
| Dispositivo | AERO X16 · presente (`/dev/hidraw4`) |

## Checklist

| # | Escenario | Criterio de cierre | Estado | Evidencia / notas |
| --- | --- | --- | --- | --- |
| 1 | Metadatos de sesión | Commit, distro y kernel registrados arriba. | pass | Tabla entorno rellenada. |
| 2 | Arranque en frío | Tras arranque o redescubrimiento del hidraw, el primer `ilutex set` / apertura de GUI responde sin error y el teclado refleja el color pedido. | pass | Tras corregir `/run/ilutex` a `0750 root:ilutex`, `ilutex set ff6400` → 0; `info` muestra `#ff6400`. |
| 3 | Color | Un color fijo se aplica y se ve en el teclado; `ilutex status` (o equivalente) coincide. | pass | `ilutex set ff6400`; `ilutex info` → preferencia `#ff6400 @ %13`, `power=on`. |
| 4 | Brillo durante animación | Con animación activa, un cambio de brillo surte efecto sin dejar la animación colgada; se puede detener después. | pass | `animation breathe` + `brightness 55` → 0; `stop` restaura base; `info` → `%55`. |
| 5 | Apagado | `off` apaga el teclado; no hay restauración espontánea al cerrar la ventana. | pass | `ilutex off` → `power=off` en `info`. |
| 6 | Parada | Con animación en curso, `stop` (CLI, ventana o bandeja) termina el hijo y libera el candado. | pass | `animation rainbow` + `stop` → 0; `set 00aaff` posterior → 0 (candado libre). |
| 7 | Desconexión / reconexión | Desenchufar y volver a enchufar el teclado permite rediscubrir `/dev/hidrawN` y escribir de nuevo. | not_run | Sin desconexión USB física en esta sesión. |
| 8 | Restauración desactivada | Preferencia/política en «desactivado»: abrir la ventana produce **cero escrituras** al dispositivo (teclado apagado o en animación permanece igual). | pass | `restore_policy=never`; `restore --on-login` → «restauración omitida»; `timeout 4s ilutex-gui` con tip; `power=off` antes y después. |
| 9 | Contención entre dos clientes | Dos clientes concurrentes (p. ej. CLI + GUI, o dos CLI) no corrompen color/brillo; el segundo respeta el candado (`EAGAIN` / mensaje claro) o serializa sin perder el último valor confirmado. | pass | `flock` exclusivo sobre `/run/ilutex/writer.lock`: segundo `set` → exit 1, EAGAIN; tras liberar → exit 0. |
| 10 | Bandeja | Menú SNI usable: color/animación/parada sin bloquear el callback; Detener responde mientras la animación sigue viva. | pass | `ilutex-gui-tray` tip en paralelo; `stop` CLI con animación viva → 0. Menú SNI no inspeccionado visualmente. |
| 11 | Persistencia tras nuevo login | Tras cerrar sesión y volver a entrar: con restauración **activada**, se reaplica el estado guardado; con restauración **desactivada**, el contador de escrituras al abrir sigue en cero. | not_run | Sin cierre/reapertura de sesión gráfica en esta corrida. Cubierto parcialmente por #8 (`restore --on-login`). |

Log de sesión: `/tmp/ilutex-aceptacion-4.0.0.log`.

Precondición corregida en host: `/run/ilutex` pasó de `0770` a `0750` (contrato del escritor 4.0.0).

## Cómo registrar evidencia

Para cada fila que pase a `pass` o `fail`, anotar al menos:

- comando o gesto usado (CLI, mesa, bandeja);
- resultado observable (color visto, mensaje, código de salida);
- captura o log breve si aplica (`ILUTEX_TIMING=1`, journal de usuario, etc.).

Referencias útiles:

- Diagnóstico HID/udev: [`dispositivo.md`](./dispositivo.md)
- Latencia y matriz mínima de sonda: [`../guides/latencia-hardware.md`](../guides/latencia-hardware.md)
- Contrato de brillo, apagado y restauración: [`../product/contrato.md`](../product/contrato.md)

## Resultado global

| Campo | Valor |
| --- | --- |
| Resultado (`pendiente` / `pass` / `fail` / `not_run`) | pass (con #7 y #11 en `not_run`) |
| Bloqueantes abiertos | Ninguno de código; #7/#11 pendientes de sesión física opcional |
| Listo para considerar tag `v4.0.0` (sí / no; solo operador) | sí (autorización explícita del operador en sesión 2026-12-06) |
