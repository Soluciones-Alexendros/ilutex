# Línea base de latencia (AERO X16)

Presupuesto documentado: `ilutex set` ≤ **50 ms** p95 contra el teclado real.
Criterion en CI **no** certifica este número.

## Condiciones a registrar

- Commit (`git rev-parse HEAD`)
- Kernel (`uname -r`)
- Versión del binario (`ilutex --version`)
- Arranque en frío frente a repeticiones en la misma sesión
- Muestras crudas (no solo medias)

## Sonda por tramos

Con `ILUTEX_TIMING=1` el núcleo escribe a stderr:

`sysfs`, `group`, `lock`/`flock`, `hid_open`, `ioctl`, `persist`.

```bash
cargo build -p ilutex --locked --release
ILUTEX_TIMING=1 ./target/release/ilutex set ff6400 2> /tmp/ilutex-timing-1.txt
# Repetir N veces; conservar los ficheros.
```

Para el p95 de pared, cronometrar el proceso completo (p. ej. `hyperfine` o
`time -f %e`) por separado de la sonda.

## Matriz mínima

1. `set` en frío y en caliente
2. Ráfaga de color sin animación
3. `animation breathe` → `brightness` → `stop` → `restore`
4. `animation` → `off` (sin restauración tardía)
5. Suspensión/reanudación y rediscubrimiento de `/dev/hidrawN`
6. Usuario fuera del grupo `ilutex` (mensaje accionable) y dispositivo ausente

## Muestra de referencia (estación de desarrollo)

Registrada el 2026-12-01 en AERO X16 1VH (Omarchy), pared del proceso
`ilutex set` (sin desglose `ILUTEX_TIMING` aún):

- commit `3034524583839860a7b81e8aa9bcacc241d2a2e4`
- kernel `7.3.6-5-omarchy`
- binario `ilutex 4.0.0` (release local)
- n=20 calientes tras 5 frías: min 14.0 ms, mediana 15.1 ms, **p95 16.3 ms**,
  max 16.9 ms (presupuesto 50 ms cumplido en esta sesión)

Repetir con `ILUTEX_TIMING=1` tras fusionar la sonda **y** aplicar el
candado `0750` (`systemd-tmpfiles --create ilutex.conf` o reinstalación).
En esta sesión el binario con candado nuevo rechazó `/run/ilutex` aún en
`0770` antes de poder desglosar tramos; el p95 de pared ya cumple el
presupuesto.

## Optimización

Solo tras identificar el tramo dominante. Cada PR de rendimiento compara el
mismo escenario y mantiene las pruebas de recuperación. No cambiar el
protocolo HID ni añadir un demonio sin mejora medida.
