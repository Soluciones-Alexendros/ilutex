# Arquitectura

`ilutex` habla directamente con el teclado vía hidraw, sin demonios ni dependencias.

```
┌────────────────┐   ioctl HIDIOCGFEATURE / HIDIOCSFEATURE   ┌────────────┐
│ crates/        │  ──────────────────────────────────────▶  │ /dev/hidrawN│
│ ilutex-core    │   LampArray, Usage Page 0x59, reportes    │ AERO X16    │
│ (0 deps prod.) │   1/5/6: atributos, color, autónomo       └────────────┘
└───────┬────────┘
        │ `ilutex::api` (rlib)
        ├──────────────────┬──────────────────────────────
        ▼                  ▼
┌───────────────┐   ┌──────────────────┐
│ ilutex (CLI)  │   │ ilutex-gui       │  WebKit + TS/Vite (Tauri 2)
│ ilutex-cli    │   │ apps/desktop     │  invoke: color / estado
└───────────────┘   └──────────────────┘
        │                  │ animaciones: solo `ilutex animation` / systemd
        │ state versionado: $XDG_STATE_HOME/ilutex/state
        │ writer.lock: /run/ilutex/writer.lock (flock HID)
        │
        │ ilutex-gui-tray (ksni) — `ilutex-gui --tray` re-ejecuta sin WebKit
```

## Módulos del núcleo (`crates/ilutex-core/src/`)

### `protocol.rs` — fuente única del protocolo en el cable

Firma del descriptor `05 59 09 01 A1 01` y subruta sysfs
`device/report_descriptor`, IDs 1/5/6, longitudes 23/10 (mínimo aceptado
19), offsets de `LampCount` (u16 LE, 1–2) y `LampArrayKind` (u32 LE, 15–18),
bytes de autónomo e intensidad `0xff`, `hid_ioctl_request`
(`HIDIOCGFEATURE`/`HIDIOCSFEATURE`, tipo `'H'` `0x48`, dirección
`0xC000_0000`; rechaza longitud 0 o > `0x3FFF` = 16383, el máximo de los
14 bits de tamaño de `_IOC`) y los constructores/parser
de informes (`parse_attrs`, `color_report`, `autonomous_report`).
Ver especificación en [`docs/architecture/protocol.md`](docs/architecture/protocol.md).

### `lamp.rs` — localización y transporte HID

Localiza el hidraw por la firma y la subruta de `protocol.rs`, abre con RW.
El transporte vive tras el rasgo `HidTransport` (`HidRaw` es el único sitio
con ioctl FFI), así los informes se construyen y parsean sin hardware; los
errores nombran operación y ruta. `attrs()` (LampCount), `autonomous(on)`
(reporte 6), `color(rgb)` (reporte 5, zona única) e `is_device_gone`
(ENODEV/ENXIO/ENOENT → desconexión) consumen `protocol.rs`.

### `color.rs` — color y brillo

`Rgb`, 11 predefinidos, `parse_color` (nombre/hex/`#hex`, error tipado
`ColorError` con el mensaje intacto), `scale` (brillo por escala RGB: el
firmware declara `IntensityLevelCount=1`, no hay canal de brillo), `hsv`,
`to_hex`.

### `state.rs` — estado persistente versionado

Formato canónico (`SCHEMA_VERSION = 1`) en
`$XDG_STATE_HOME/ilutex/state` (claves `schema_version`, `base_color`,
`brightness`, `power`, `mode`, `restore_policy`). Lectura heredada del
plano `"<hex> <pct>"` y de `kbd-rgb/state`. `parse_state_text` /
`load_persisted` distinguen ausencia (defaults), corrupción y esquema
futuro (error; el original se conserva). `save_persisted` usa temporal
exclusivo `0600` + `rename`. La mesa Tauri lee estado vía `ilutex::api`.
Las actualizaciones RMW (brillo, modo) toman un `flock`
breve sobre `state.lock` (no se mantiene durante el bucle de animación).
El id de ejecución vive en `$XDG_RUNTIME_DIR/ilutex/animation.run`
para que una limpieza obsoleta no pise un `off` nuevo. `load_state` /
`save_state` / `apply` / `set_runtime_mode` / `begin_animation_mode` /
`end_animation_mode` son la API; el contrato de sesión está en
[`docs/product/contrato.md`](docs/product/contrato.md).

### `animation.rs` — animación exclusiva y parada limpia

Pidfile nuevo + dos rutas heredadas. El derecho de escribir no es el
pidfile: es el `flock` de `/run/ilutex/writer.lock` (`writer.rs`), el
mismo que usan `set`, `off`, `brightness`, `firmware-effects`, `restore` y
`stop` cuando restauran color. `info` no lo toma. Si el directorio no es el
que instala `tmpfiles.d` (`root:ilutex`, `0750`) o el fichero no es
`0660`, la escritura se rechaza. No hay fallback a `/var/tmp`.

La parada sigue validando el pid con `/proc/<pid>/stat` (un zombie no es
una animación viva) y `/proc/<pid>/cmdline` (un PID reciclado que ya no es
`ilutex` no se señaliza). `run_animation` señala primero la animación
anterior y solo abre el HID con el candado ya tomado. Los signos solo marcan
un `AtomicBool`; el bucle relee el estado cada 500 ms y `fps` se acota a
1–`MAX_FPS` (60); al parar restaura el color base y borra su pidfile solo si
sigue siendo suyo, antes de soltar el candado. Si el teclado se desconecta
limpia y sale con "el teclado parece haberse desconectado".
`stop_animation()` señaliza SIGTERM y espera (≤1 s). Si el peer sobrevive,
no se abre el dispositivo.

### `cli.rs` — comandos y despacho

Modelo estructurado de comandos (`Command`, `Mode`, `BrightnessChange`) con
parser manual sin dependencias: `parse(&[String])` valida y `run()` despacha
a `cmd_info/cmd_set/cmd_off/cmd_brightness/cmd_firmware_effects/
cmd_animation/cmd_stop/cmd_restore`; `usage()` conserva texto y `exit 2`.
Comandos `info [--json]/set/off/brightness|bright/firmware-effects|auto/
animation|anim/stop/restore`, `--help/--version`. `info --json` imprime una
línea `{"version","device","lamps","kind","state","brightness"}` estable para
la GUI (el formato humano no es API). El parser rechaza argumentos extra y
`--fps` no numérico. Todo lo que cambia el color detiene primero la
animación: una sola escritora, nunca "teclado loco".

### `error.rs` — errores del CLI

`Error { Usage, Invalid(String), Io(io::Error) }` con `Display` +
`std::error::Error` + `From<io::Error>`: `Usage` termina en `usage()`
(exit 2), `Invalid` en `{BIN}: {e}` (exit 2) e `Io` en `{BIN}: {e}`
(exit 1).

## Mesa Tauri (`apps/desktop/`)

Ventana WebKit + TypeScript/Vite (ADR 15). Preferencias en
`~/.config/ilutex/settings.json` (migración única desde GSettings/ficheros
legacy). i18n de la mesa en `apps/desktop/src/i18n.ts` con catálogos
`po/*.po` (ADR 14).

Bandeja: `crates/ilutex-tray` (`ilutex-gui-tray`, ksni + Ayatana). El
lanzador `ilutex-gui --tray` re-ejecuta el binario de bandeja sin WebKit
residente.

### Propiedad de escritura (INT-01)

| Operación GUI | Camino | Candado HID |
|---|---|---|
| Vista previa (`preview_scaled`) | `ilutex::api` en proceso (solo escala RGB; no abre hidraw) | no |
| Color (`set_color`) / estado (`get_status`) | `ilutex::api` en proceso | sí en `set_color` |
| Brillo, animación, `stop`, `restore`, `off` | `cli_spawn` → binario `ilutex` | sí (en el CLI) |
| Bandeja (animación / stop / restore / off) | `cli_spawn` → binario `ilutex` | sí (en el CLI) |

Toda escritura HID del producto pasa por `WriterGuard` (`/run/ilutex/writer.lock`).
La vista previa y la bandeja no eluden ese candado: la primera no escribe; la
segunda solo habla con el CLI.

### Estado frente a hardware (INT-02)

`state::apply` escribe primero en el transporte (autónomo off + color) y
después persiste. Tres capas distintas:

1. **Solicitado** — argumentos del comando / IPC.
2. **Aceptado por el transporte** — el ioctl de escritura devolvió OK.
3. **Confirmable en disco** — `save_persisted` (temporal `0600` + `rename`).

Si el HID acepta y la persistencia falla, el comando termina en error: no se
anuncia éxito completo. El hardware puede quedar con el color nuevo hasta el
siguiente `restore`/`set` exitoso. Un fallo de HID antes de persistir no
cambia el estado en disco. No hay confirmación física de LED; `info` lee
preferencia persistida, no una medición del teclado.

## Flujos

| Flujo | Pasos |
|---|---|
| `set` / `off` / `brightness` | Si va a escribir en el HID, toma `/run/ilutex/writer.lock`, abre el dispositivo y persiste. El brillo no detiene una animación viva (ADR 4): en ese caso solo guarda el porcentaje. |
| `animation` | Detiene la anterior → toma el candado → anota el pidfile → abre el dispositivo → bucle (relee estado cada 500 ms) → al parar restaura la base, borra su pidfile y suelta el candado |
| `stop` | Señaliza SIGTERM y espera (≤1 s). Si la animación muere, restaura el color con el candado tomado. Si sigue viva, no abre el dispositivo. |
| `restore` | Lee estado guardado → `apply` (autónomo off → color) |
| GUI vista previa / color / estado | `ilutex::api` en proceso (ADR 15); la vista previa no toca hidraw |
| GUI brillo / animación / stop / restore / off | Subproceso `ilutex` vía `cli_spawn` (mismo candado en el CLI) |
