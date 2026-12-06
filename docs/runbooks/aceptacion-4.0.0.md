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
| Fecha | |
| Operador | |
| Commit (`git rev-parse HEAD`) | |
| Distro / versión | |
| Kernel (`uname -r`) | |
| Binario CLI (`ilutex --version`) | |
| Canal instalado (tarball / `.deb` / AUR / local) | |
| Usuario en grupo `ilutex` | sí / no |
| Sesión (Wayland / X11; compositor) | |
| Dispositivo | AERO X16 · presente / ausente |

## Checklist

| # | Escenario | Criterio de cierre | Estado | Evidencia / notas |
| --- | --- | --- | --- | --- |
| 1 | Metadatos de sesión | Commit, distro y kernel registrados arriba. | pendiente | |
| 2 | Arranque en frío | Tras arranque o redescubrimiento del hidraw, el primer `ilutex set` / apertura de GUI responde sin error y el teclado refleja el color pedido. | pendiente | |
| 3 | Color | Un color fijo se aplica y se ve en el teclado; `ilutex status` (o equivalente) coincide. | pendiente | |
| 4 | Brillo durante animación | Con animación activa, un cambio de brillo surte efecto sin dejar la animación colgada; se puede detener después. | pendiente | |
| 5 | Apagado | `off` apaga el teclado; no hay restauración espontánea al cerrar la ventana. | pendiente | |
| 6 | Parada | Con animación en curso, `stop` (CLI, ventana o bandeja) termina el hijo y libera el candado. | pendiente | |
| 7 | Desconexión / reconexión | Desenchufar y volver a enchufar el teclado permite rediscubrir `/dev/hidrawN` y escribir de nuevo. | pendiente | |
| 8 | Restauración desactivada | Preferencia/política en «desactivado»: abrir la ventana produce **cero escrituras** al dispositivo (teclado apagado o en animación permanece igual). | pendiente | |
| 9 | Contención entre dos clientes | Dos clientes concurrentes (p. ej. CLI + GUI, o dos CLI) no corrompen color/brillo; el segundo respeta el candado (`EAGAIN` / mensaje claro) o serializa sin perder el último valor confirmado. | pendiente | |
| 10 | Bandeja | Menú SNI usable: color/animación/parada sin bloquear el callback; Detener responde mientras la animación sigue viva. | pendiente | |
| 11 | Persistencia tras nuevo login | Tras cerrar sesión y volver a entrar: con restauración **activada**, se reaplica el estado guardado; con restauración **desactivada**, el contador de escrituras al abrir sigue en cero. | pendiente | |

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
| Resultado (`pendiente` / `pass` / `fail` / `not_run`) | pendiente |
| Bloqueantes abiertos | |
| Listo para considerar tag `v4.0.0` (sí / no; solo operador) | no |
