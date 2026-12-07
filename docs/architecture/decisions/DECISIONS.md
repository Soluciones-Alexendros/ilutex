# Decisiones (ADR breves)

| ID | Título | Estado | Resumen |
|---|---|---|---|
| 1 | Nombre `keybackcon` | Histórica | Criterio vigente: un solo nombre para binario, repo y App ID. El nombre actual es `ilutex` (desde 3.0.0), con migración heredada desde `kbd-rgb`/`keybackcon`. |
| 2 | Cargo con cero dependencias | Aceptada, enmendada | `[dependencies]` vacío en `ilutex-core` y binario `ilutex`; `criterion` solo en dev del núcleo. `ilutex-desktop` queda fuera del candado. |
| 3 | Instancia única vía pidfile validado | Mecanismo sustituido por ADR 13 | Invariante: una sola animación viva. El mecanismo `create_new`+pidfile queda sustituido por bloqueo con descriptor (`flock`). |
| 4 | Brillo por escala RGB persistente | Aceptada | Sin canal de brillo en firmware, el % escala el RGB y persiste. |
| 5 | GUI: mesa de luz con light-stage | Aceptada, enmendada | Fijar luz en <2 s; el chip al 100 % gana a la simulación oscura (ADR 17). |
| 6 | Transporte HID abstracto y parada limpia | Aceptada | `HidTransport` testeable sin hardware y ciclo de vida determinista. |
| 7 | CLI estructurada sin dependencias | Aceptada | `enum Command` + parser manual con mismos textos y salidas. |
| 8 | Protocolo centralizado en `protocol.rs` | Aceptada | Un solo archivo dueño de los bytes del cable, sin literales duplicados. |
| 9 | GUI por subproceso, sin FFI | Aceptada, enmendada | La GUI de producto enlaza `ilutex` como `rlib` en proceso (ADR 15); sigue sin `cdylib`/FFI. La GUI Python convive hasta el corte. |
| 10 | Rustdoc, pedantic y benchmarks sin dependencias | Aceptada, enmendada | Rustdoc/pedantic/property propios; benches con `criterion` solo como `[dev-dependencies]`. |
| 11 | Cota `HID_IOCTL_MAX_LEN` en el ioctl | Aceptada | Rechazar en construcción lo que el campo size de 14 bits no puede codificar. |
| 12 | Alineación al canon P0+P1+P2 | Aceptada | Jobs `quality`/`test`/`build`/`smoke`, docs canónicos y Renovate; sin clonar stacks ajenos. |
| 13 | Exclusión por descriptor y un solo escritor | Aceptada, enmendada | Todo escritor HID toma el mismo `flock` en `/run/ilutex/writer.lock`. Sin daemon. La sesión activa no es una política adicional. |
| 14 | i18n de la GUI: msgids en inglés, catálogos `es`/`en` | Aceptada, enmendada | Diccionario en `apps/desktop/src/i18n.ts`; `po/` se deriva; sin `gui/`. El CLI Rust no se traduce. |
| 15 | GUI Tauri enlaza el núcleo como `rlib` | Aceptada (go condicionado) | `ilutex-gui` enlaza `ilutex::api` en proceso; A4/A8 en AERO siguen pendientes para D8/D9. |
| 16 | Perfil VID/PID/firma validado en el detector | Aceptada | `DeviceProfile` + `parse_hex` rechazan firma vacía/no-hex/no-ASCII; no cambia IDs de informe ni ioctl (ADR 8). |
| 17 | Mesa consume VisualManual 2.x vendorizado | Aceptada | Hojas `tokens`/`components` 2.0.0 en `apps/desktop/src/vendor/visualmanual/`; chip al 100 % enmienda ADR 5. |
| 18 | Tokens locales `--il-*` sobre VisualManual | Aceptada | Extensiones en `il-*.css`; único literal permitido: `--il-stage-bg`. |

## 1. Nombre: `keybackcon` / "Keyboard Backlight Controls"
**Estado: histórico.** Desde 3.0.0 el producto se llama `ilutex` (binario
`ilutex`, App ID `org.alexendros.ilutex`). Se conserva el criterio que sigue
vigente: **un solo nombre** para binario, repo y App ID, con lectura heredada
legible del estado anterior.
Un solo nombre corto para binario, repo y App ID (`org.iniciativas.keybackcon`,
hoy `org.alexendros.ilutex`);
el nombre largo solo en display/docs/ventana. Rutas nuevas
(`keybackcon/state`, `keybackcon/animation.pid`, hoy `ilutex/*`) con lectura
heredada de `kbd-rgb/*`. Motivo: fin del baile de nombres, migración sin
romper a nadie.

## 2. Cargo con cero dependencias
Estructura `src/` por módulos + `cargo test/clippy/fmt` en CI. Motivo:
compilación reproducible y binario estático pequeño; el ioctl cabe en
unas líneas sin crates.

**Enmienda (Fase 1).** El contrato de «cero dependencias» aplica al
**núcleo** (`crates/ilutex-core`, crate `ilutex`) y al binario CLI
(`crates/ilutex-cli`): `[dependencies]` de producción vacío;
`cargo deb` del CLI no enlaza crates externos. El workspace incluye
`ilutex-desktop` con su propio árbol Tauri; no cuenta para el candado.
Se admite
**únicamente** `criterion` como entrada de `[dev-dependencies]` (árbol
de benches y CI de rendimiento); no abre la puerta a otros crates de
producción ni a un `[dev-dependencies]` genérico sin ADR. El
`Cargo.lock` puede listar el árbol de `criterion`; el candado de CI
comprueba versión de `ilutex` y ausencia de dependencias normales del
paquete raíz, no que el lockfile tenga un solo `[[package]]`.

## 3. Instancia única vía pidfile validado
**Estado: mecanismo sustituido por ADR 13.** El invariante (una sola
animación viva, sin matar procesos reciclados ni dos escritores) sigue
vigente. El mecanismo original (`create_new` del pidfile y relleno
posterior del PID) presentaba una ventana de carrera y queda reemplazado
por el bloqueo con descriptor descrito en el ADR 13.

## 4. Brillo por escala RGB persistente
Sin canal de brillo en el firmware, el porcentaje escala el color base y
se persiste junto al color. Motivo: `brightness` sobrevive a reinicios y a
`stop`, y la animación lo relee cada 500 ms.

## 5. GUI: mesa de luz con light-stage
Una columna, hero con vista previa fiel (`scale(base,pct)`, breathe 4 s,
rainbow), sin numeración decorativa. Motivo: el trabajo es "fijar luz en
<2 s"; la vista previa elimina el prueba-error contra el hardware.

**Enmienda (ADR 17).** Cuando la simulación oscura del escenario y la
legibilidad del color chocan, gana el **chip de color base al 100 %**
junto a la vista previa. La escala lineal del LED se documenta; no se
finge una curva calibrada sin evidencia en hardware.

## 6. Transporte HID abstracto y parada limpia
`lamp.rs` separa el rasgo `HidTransport` de `HidRaw` (único FFI ioctl) para
probar construcción/parseo de informes sin hardware; la petición ioctl
codifica la longitud real del buffer. `animation` captura SIGTERM/SIGINT con
`signal()` y solo escribe un `AtomicBool` async-signal-safe, restaura el color
base al parar y, si el teclado se desconecta, borra su pidfile y sale con
error. Motivo: ciclo de vida determinista y auditable sin crates.

## 7. CLI estructurada sin dependencias
`cli.rs` modela los comandos como un `enum Command` (`Help`, `Version`,
`Info`, `Set`, `Off`, `Brightness`, `FirmwareEffects`, `Animation`, `Stop`,
`Restore`)
poblado por un `parse(&[String])` manual, y cada comando tiene su `cmd_*`.
Los fallos viajan como `error::Error { Usage, Invalid, Io }` (`Display` +
`std::error::Error` + `From<io::Error>`) y `color::ColorError` conserva el
mensaje del color. Motivo: mantener la identidad de cero dependencias
(ADR 2) que `clap`/`thiserror` romperían, con el mismo texto en español y los
mismos códigos de salida (**0** ayuda pedida / éxito, **2** uso incorrecto
o valor inválido (`Usage` / `Invalid`), **1** error de ejecución). La ayuda
solicitada (`--help` / `help`) deja de salir con 2 (H-23); `set zzzzzz` y
afines pasan a 2 (H13).

## 8. Protocolo centralizado en `src/protocol.rs`
Los bytes del cable (firma `05 59 09 01 A1 01`, IDs 1/5/6, longitudes 23/10
y mínimo 19, offsets de `LampCount` 1–2 y `LampArrayKind` 15–18, bytes de
autónomo e intensidad `0xff`, codificación `HIDIOCGFEATURE`/
`HIDIOCSFEATURE`) junto con sus constructores (`color_report`,
`autonomous_report`), parser (`parse_attrs`) y el constructor ioctl validado
(`hid_ioctl_request`, rechaza 0 o > `u16::MAX`) viven en `protocol.rs`;
`lamp.rs` solo los consume. Motivo: un cambio de protocolo toca un único
archivo, los tests de bytes exactos quedan junto a las constantes y
desaparecen los literales mágicos duplicados en el transporte.

## 9. GUI por subproceso, sin FFI (enmendada: rlib en Fase 1)
**Estado: aceptada, enmendada** (ADR 15, spike Fase 0).

La GUI Python (`gui/`) sigue hablando por subproceso hasta el corte de
producto (PR9 del plan Fase 1). La GUI Tauri (`ilutex-gui`) enlaza
`crates/ilutex-core` como `rlib` y consume `ilutex::api` en el mismo
proceso que la ventana; **no** se expone `cdylib`, `staticlib` ni FFI del
protocolo.

Motivo de la enmienda: menos latencia, una sola fuente de verdad para
color/estado en la mesa Tauri, sin duplicar informes HID. El binario
`ilutex` conserva el candado ADR 2 y sigue siendo el único lanzador de
animaciones en primer plano (ADR 3/13). Trade-off cerrado en el corte:
desaparece la matemática duplicada en Python (`gui/colors.py`,
`gui/preview.py`) cuando se retire `gui/`.

La desacopling `cdylib`/FFI sigue **descartada** (sin fecha).

## 10. Rustdoc, pedantic y benchmarks/property tests sin dependencias
El crate documenta con `//!`/`///` bajo `missing_docs`, activa
`clippy::pedantic` con `#[allow]` puntuales donde un cambio de tipos alteraría
la aritmética (HSV, casts acotados de la animación) o el despacho del CLI, mide
con `examples/bench_colors.rs` (`std::time::Instant` + `std::hint::black_box`)
y cubre invariantes con un xorshift64 determinista de
semilla fija en los módulos de test en lugar de `proptest`. El ejemplo incluye
los módulos con `#[path]` (con `#![allow(dead_code)]`) porque el paquete
publica un binario, no una `lib`. Motivo: mantener la identidad de cero
dependencias de producción (ADR 2) sin renunciar a calidad medible;
`proptest` seguiría arrastrando un árbol desproporcionado para las
invariantes actuales.

**Enmienda.** Los benches de camino puro usan `criterion` declarado
solo en `[dev-dependencies]` (`benches/set_bench.rs`,
`benches/info_bench.rs`; `[[bench]]` con `harness = false` porque el
paquete es binario-only e incluye módulos vía `#[path]`). El ejemplo
`bench_colors` se conserva como medición ligera sin crates; los
percentiles y la comparación en CI viven en
`.github/workflows/benchmark.yml`. El presupuesto p95 ≤ 50 ms de
`ilutex set` contra hardware es medición **manual** y no falla CI.
Trade-off aceptado: las property tests siguen con el generador propio
de 64 bits; `proptest` no entra.

## 11. Cota `HID_IOCTL_MAX_LEN` en el ioctl
`hid_ioctl_request` rechaza 0 y `>0x3FFF` (`HID_IOCTL_MAX_LEN`): el campo size solo
tiene 14 bits (`_IOC_SIZEBITS`, `include/uapi/asm-generic/ioctl.h`); antes aceptaba
hasta `u16::MAX` truncando con `& 0x3fff`. Motivo: fallar en construcción en vez de
pedir al kernel otra longitud; 1/10/23 codifican idéntico.

## 12. Alineación al canon P0+P1+P2
Jobs del pipeline principal `quality` / `test` / `build` / `smoke` (el job
`msrv` y `release.yml` quedan aparte). Documentación contractual en la raíz
y árbol `docs/architecture|guides|runbooks`. Renovate en
`.github/renovate.json` (Cargo + GitHub Actions). Motivo: hablar el mismo
contrato de flota sin clonar stacks ajenos ni romper la identidad de cero
dependencias (ADR 2) ni el registro de ADR de este repo.

## 13. Exclusión por descriptor y un solo escritor

**Enmienda (estabilización).** El invariante pasa de «una animación» a
«una escritura HID». Cada comando que abre el dispositivo para escribir
(`set`, `off`, `brightness`, `firmware-effects`, `restore`, la restauración
de `stop` y la animación) adquiere el mismo `flock` exclusivo y lo mantiene
durante la operación y la transición de estado que forma parte de ella.
Consultar (`info`) no toma el candado y no escribe. No hay daemon
privilegiado ni un segundo proceso dueño del dispositivo (ADR 9). Sigue
sin crates nuevos (ADR 2): `flock` y `open` son libc.

El candado es `/run/ilutex/writer.lock` (antes `/run/keybackcon/writer.lock`). `tmpfiles.d` crea el directorio
`root:ilutex` modo `0750` y el fichero `root:ilutex` modo `0660`
(`f` + `z` para corregir dueño/modo sin truncar). El grupo no tiene write
en el directorio: un miembro autorizado puede abrir el candado, no sustituir
su entrada por otro inodo. Esos modos están acoplados a
`validate_installed_parent` / `open` en `crates/ilutex-core/src/writer.rs`:
cambiar uno sin el otro rompe el escritor. El GID se resuelve una vez por
adquisición con `getgrnam_r`. Contención de `flock` (`EAGAIN`) es
`AlreadyExists`; cualquier otro fallo de `flock` conserva el error del
sistema. El grupo `ilutex` lo declara `sysusers.d` del paquete.
**Instalar ≠ autorizar:** el postinst y `install.sh` crean grupo y candado,
pero no añaden usuarios al grupo; la habilitación es explícita
(`sudo usermod -aG ilutex $USER` y una sesión nueva). La regla udev actual
no nombra un grupo: solo aplica `TAG+="uaccess"` al `hidraw`. Esa regla no
cambia a `MODE="0666"` ni a un grupo que abra el dispositivo por sí solo.
Para escribir hacen falta las dos cosas: abrir el `hidraw` (ACL de la
sesión) y abrir el candado (miembro del grupo). Si el directorio no existe,
es un enlace, no pertenece a root o el modo no es el esperado, la escritura
se rechaza. No hay fallback a `/var/tmp` ni a un fichero `0666`.

El bloqueo es cooperativo: solo excluye a los procesos del producto que lo
toman. No impide que otro programa con acceso directo al `hidraw` escriba
por su cuenta. Dos usuarios que puedan abrir el candado se serializan; el
segundo recibe un error claro y no escribe. Esta enmienda no promete «solo
la sesión gráfica activa» más allá de la ACL `uaccess` del nodo. El cambio
de usuario real queda como prueba manual.

La comprobación de que no hay otra animación y la apertura del HID ocurren
con el candado ya tomado. El pidfile puede anotar el PID de la animación,
pero no otorga el derecho de escritura. No se promete `pidfd` en esta
enmienda. Los errores HID conservan `raw_os_error()` del `io::Error`
original. Motivo de la enmienda: el `flock` vivía solo en la animación y
en el runtime del usuario, así que un `set` concurrente o la sesión de
otro usuario quedaban fuera del mismo contrato.

## 14. i18n de la GUI: msgids en inglés, catálogos `es`/`en`
**Estado: aceptada, enmendada** (retirada la GUI Python).

La mesa Tauri no carga gettext en runtime. La fuente de cadenas es el
diccionario `MESSAGES` de [`apps/desktop/src/i18n.ts`](../../../apps/desktop/src/i18n.ts):
el valor inglés es el msgid y cada locale aporta el msgstr. `resolveLocale()`
cae a español si el idioma del sistema no está en `{es, en}`.
`scripts/check-i18n.py` y `make i18n` / `make check-i18n` regeneran y
verifican `po/ilutex.pot`, `po/es.po` y `po/en.po` desde ese diccionario.
Los `.mo` se compilan en el empaquetado y **no se versionan**.

El **CLI Rust no se traduce**: mensajes en español e identidad de cero
dependencias (ADR 2). No se reintroduce `gui/i18n.py` ni un runtime gettext
en la mesa.

## 15. GUI Tauri enlaza el núcleo como `rlib`
**Estado: aceptada** (2026-12-01, go condicionado Fase 1; ver
`apps/desktop/SPIKE.md` — A4/A8 siguen operador).

La GUI de producto basada en Tauri 2 (`ilutex-gui`, workspace
`apps/desktop/src-tauri`) enlaza `ilutex-core` (`rlib`, crate `ilutex`)
y consume `ilutex::api` (`set_color`, `status`, `parse_color`). MSRV del
desktop: Rust **1.92** (Tauri 2.13); núcleo y CLI permanecen en **1.87**.

El binario `ilutex` conserva `[dependencies]` vacío y sigue siendo el
único lanzador de animaciones en primer plano. La mesa Tauri delega
`breathe`/`rainbow` en `ilutex animation` o unidades systemd.

**Enmienda al ADR 2 y 9.** Candado de cero dependencias acotado al
núcleo+CLI; GUI por `rlib` en proceso, sin FFI.

Evidencia pendiente para paridad de producto (no para esta aceptación
documental): checklist A4/A8 en AERO X16 (`SPIKE.md`).

## 16. Perfil VID/PID/firma validado en el detector
**Estado: aceptada** (H09 / informe 4.0.0).

El barrido sysfs recibe un `DeviceProfile` (VID, PID, firma) construido y
validado antes de comparar nodos. `parse_hex` rechaza firma vacía, no ASCII
o no hex; una firma vacía no llega a `windows(0)` ni a coincidencias
espurias. Los overrides de entorno (`ILUTEX_VID` / `ILUTEX_PID` /
`ILUTEX_HID_SIGNATURE`) alimentan ese perfil.

**Alcance acotado:** no cambia IDs de informe (`1`/`5`/`6`), longitudes,
offsets ni la codificación ioctl de `protocol.rs` (ADR 8). Solo endurece
la selección del hidraw admitido.

## 17. Mesa consume VisualManual 2.x vendorizado
**Estado: aceptada.**

La mesa Tauri consume VisualManual **2.0.0** vendorizado en
`apps/desktop/src/vendor/visualmanual/` (`tokens.css`, `components.css`,
fuentes Geist, `VERSION` y hashes). No se carga desde CDN en runtime.
Orden de hojas: `tokens` → `components` → `il-tokens` → `il-components`.
Tema: `theme-boot.js` externo (CSP sin script/estilo en línea) y clave
`visualmanual-theme` en `localStorage`.

**Enmienda al ADR 5:** el chip de color base al 100 % es la señal de
legibilidad; la vista previa puede seguir usando `scale(base, pct)`.

Motivo: una sola fuente tipográfica y de componentes en la flota, auditable
con `make check-ui`, sin ampliar el candado Cargo del núcleo (ADR 2).

## 18. Tokens locales `--il-*` sobre VisualManual
**Estado: aceptada.**

Las extensiones de producto viven en `il-tokens.css` / `il-components.css`
como variables `--il-*` (escenario, resplandor, marcas de paleta). El
único literal de color permitido en esas hojas es `--il-stage-bg` (marco
casi negro del estudio). Todo lo demás reutiliza `--ds-*` o `--il-*`
derivados. `make check-ui` rechaza hex/rgb/oklch/px/`font-family` fuera
de la lista blanca.

Motivo: no bifurcar VisualManual ni introducir un segundo sistema de
diseño; las piezas `il-stage` / `il-swatches` son locales hasta que el
repo VisualManual las absorba (P1, otro repositorio).
