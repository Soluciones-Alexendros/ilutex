# iLutex

[![CI](https://github.com/Soluciones-Alexendros/ilutex/actions/workflows/ci.yml/badge.svg)](https://github.com/Soluciones-Alexendros/ilutex/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Soluciones-Alexendros/ilutex)](https://github.com/Soluciones-Alexendros/ilutex/releases)
![Rust](https://img.shields.io/badge/rust-sin%20dependencias-orange)
![WebKitGTK](https://img.shields.io/badge/GUI-WebKitGTK%203-blue)
![Tauri](https://img.shields.io/badge/desktop-Tauri%202-violet)
![License](https://img.shields.io/badge/licencia-MIT-green)

Fija la luz de tu teclado **AERO X16** en dos toques: elige color, ajusta
intensidad y listo. Desde terminal o con mesa de luz gráfica, todo en castellano.

<p align="center">
  <img src="assets/screenshots/window-dark.png" width="300" alt="Mesa de luz en tema oscuro">
  <img src="assets/demo.gif" alt="Demostración: fijar color y animación">
</p>

La mesa de luz vive también en la **bandeja del sistema**
(`ilutex-gui --tray`) y sigue el tema claro/oscuro de tu escritorio.

## Empieza en 3 pasos

1. Instala el `.deb` desde la
   [release](https://github.com/Soluciones-Alexendros/ilutex/releases)
   (o el script local; ver abajo).
2. Fija un color: `ilutex set ff7800`.
3. Abre la mesa de luz: `ilutex-gui` (requiere WebKitGTK 4.1 y GTK 3 en el host).

## Instalación

1. **Ubuntu/Debian (`.deb`, canal principal de GUI+CLI):** descarga el `.deb`
   de cada [release](https://github.com/Soluciones-Alexendros/ilutex/releases)
   e instala con `sudo apt install ./ilutex_X.Y.Z-1_amd64.deb`
   (binario, GUI, icono, regla udev y unidades de usuario). Debian 12:
   el CLI funciona; la mesa Tauri exige WebKitGTK 4.1 (ver matriz).
2. **Script local (`~/.local`):** `./scripts/install.sh` orquesta
   `install-cli.sh` (binario + udev/sysusers/tmpfiles; pide sudo) e
   `install-gui.sh` (mesa de luz, desktop, icono, unidades de usuario; sin
   sudo). Si falla la sección root, sale distinto de 0 (sin `OK:`). El
   `.desktop` de usuario apunta a `~/.local/bin/ilutex-gui` con ruta absoluta.
   Por defecto compila el árbol local (sin red). Para instalar un release
   publicado: `./scripts/install.sh --release vX.Y.Z` (descarga el tarball y
   `SHA256SUMS`, verifica checksums y, si `gh` está autenticado, attestation).
3. **npm (solo CLI):** `npm install -g ilutex` instala el binario
   precompilado (Linux x86_64/arm64) y, si el postinstalador lo permite, la
   regla udev, el candado de escritura y unidades de usuario. **No** incluye
   la mesa de luz ni sus recursos. Omite udev con `ILUTEX_SKIP_UDEV=1`; omite
   el candado con `ILUTEX_SKIP_WRITER_LOCK=1` (son independientes).
4. **Arch (AUR):** el empaquetado existe en el árbol del repo; la publicación
   AUR y los checksums **no están verificados** en esta revisión. No uses
   `yay -S ilutex` como canal acreditado hasta que la matriz lo marque
   como probado. Mientras tanto: script local o binario de la release.
5. **Fedora:** usa el script local o el CLI de npm. El empaquetado RPM **no
   está verificado** aún.

**Precedencia de canales.** En el `PATH` un shim de mise (u otro gestor)
puede ganar a `/usr/bin`, y `/usr/bin` gana a `~/.local/bin`. El instalador
avisa si detecta un `ilutex` más antiguo por delante. El menú de aplicaciones
(usuario) no depende del `PATH`: usa `Exec` absoluto a `ilutex-gui`.

**Instalar ≠ autorizar.** El paquete crea el grupo `ilutex` y el candado
`/run/ilutex/writer.lock`, pero **no** añade tu usuario al grupo. Para
escribir al teclado:

```bash
sudo usermod -aG ilutex "$USER"
# cierra sesión y vuelve a entrar (o: newgrp ilutex)
```

Cada release trae además el tarball `ilutex-vX.Y.Z-linux-x86_64.tar.gz`,
`SHA256SUMS` (firmado: `SHA256SUMS.asc`), SBOM CycloneDX (inventario del
crate Rust; la GUI tiene dependencias de sistema aparte) y attestation de
procedencia de GitHub. Verificación:

```bash
gpg --import packaging/keys/ilutex-release.asc   # cuando exista la pública
gpg --verify SHA256SUMS.asc SHA256SUMS
gh attestation verify ilutex-vX.Y.Z-linux-x86_64.tar.gz --repo Soluciones-Alexendros/ilutex
```

La clave pública de release vive en `packaging/keys/` (ver
[`packaging/keys/README.md`](packaging/keys/README.md)); el operador la
coloca tras crear el par. El tarball de GitHub no es reproducible bit a bit.

Matriz completa (probado / candidato / experimental / no soportado):
[`docs/compatibility/matriz.md`](docs/compatibility/matriz.md).

## Compatibilidad

El CLI es un binario sin crates externos (sí depende de libc ≥ 2.34 y del
kernel). La mesa y la bandeja precompiladas exigen **glibc ≥ 2.39**,
**WebKitGTK 4.1** y GTK 3. El `.deb` declara `libc6 (>= 2.39)` porque
empaqueta esos binarios gráficos. Resumen (ninguna casilla **probado**
sin arranque real; detalle en
[`docs/compatibility/matriz.md`](docs/compatibility/matriz.md)):

| Distro | Instalación | Compilación | CLI precompilado | GUI / bandeja precompilada |
|---|---|---|---|---|
| Debian 12 | `.deb` / script | Candidato | Candidato (glibc 2.36 ≥ 2.34) | **No soportada** (glibc &lt; 2.39) |
| Debian 13 / Ubuntu 24.04+ | `.deb` / script | Candidato | Candidato | Candidato (glibc ≥ 2.39 + WebKitGTK 4.1) |
| Ubuntu 22.04 | `.deb` / script | Candidato | Candidato (glibc 2.35 ≥ 2.34) | **No soportada** (glibc &lt; 2.39) |
| Arch | script / release | Candidato | Candidato | Candidato; AUR no acreditado |
| Fedora | script / npm CLI | Candidato | Candidato | Candidato; RPM no verificado |
| openSUSE | — | Fuera del alcance | Fuera del alcance | — |
| npm | `npm i -g ilutex` | — | Sí (solo binario CLI) | No incluida |

`install.sh` y la GUI detectan la distro (`/etc/os-release`) y proponen el
comando de paquetes cuando falta algo. Sin systemd: udev y CLI siguen
válidos; las unidades de usuario se omiten. Hyprland: integración
**experimental** hasta completar evidencias
([`docs/guides/hyprland.md`](docs/guides/hyprland.md)).

Contrato de brillo, apagado, restauración y JSON:
[`docs/product/contrato.md`](docs/product/contrato.md).

## Uso

| Comando | Efecto |
|---|---|
| `ilutex set ff7800` | Fija color (hex, `#hex` o nombre: red, blue, orange…) |
| `ilutex brightness 60` | Ajusta intensidad (o `+10` / `-10`) |
| `ilutex animation breathe` | Anima (`breathe` o `rainbow`); `stop` la para |
| `ilutex off` | Apaga (conserva tu color) |
| `ilutex restore` | Reaplica tu color guardado (p. ej. al iniciar sesión) |
| `ilutex info` | Muestra dispositivo y estado |
| `ilutex-gui --tray` | Mesa de luz (solo bandeja con `--tray`) |

Atajos de la GUI: `Ctrl+1…9` y `Ctrl+0` eligen predefinido, `+`/`−` (con foco en estudio o brillo) y `Ctrl+↑/↓` ajustan brillo, `?`/`F1` muestran ayuda, `Ctrl+Q` (y `Q` si los atajos de una tecla están activos) sale. Elegir color o brillo deja **Pendiente**; solo **Fijar** escribe.

| Atajo | Acción |
|---|---|
| `?` / `F1` | Tabla de atajos en pantalla |
| `Ctrl+Q` (y `Q` si aplica) | Salir (pregunta si hay un cambio pendiente) |
| `Enter` / `Espacio` | Fijar luz continua con el color actual |
| `Ctrl+1…9`, `Ctrl+0` | Elegir predefinido por posición (0 = décimo) |
| `+` / `−` · `Ctrl+↑` / `Ctrl+↓` | Subir o bajar el brillo |
| Flechas · Inicio · Fin | Recorrer los predefinidos |

Idioma: la mesa de luz sigue el locale del sistema y trae catálogos
completos en **español** e **inglés** (cae a español si el locale no está
soportado). El CLI no se traduce.

## Cómo funciona

- Habla directamente con el teclado por USB: el CLI es el único escritor; sin
  demonio privilegiado en medio.
- Tu color y brillo se guardan y sobreviven a reinicios. Ajustar el brillo
  **no** detiene una animación en curso (la animación relee el porcentaje).
- Solo hay una escritura a la vez (candado `/run/ilutex/writer.lock`).
  Fijar color o pedir `stop` detiene la animación antes de volver a escribir.

Detalle técnico (HID LampArray, informes, estado): [`docs/architecture/protocol.md`](docs/architecture/protocol.md),
diseño en [`ARCHITECTURE.md`](ARCHITECTURE.md) y decisiones en [`docs/architecture/decisions/DECISIONS.md`](docs/architecture/decisions/DECISIONS.md).

## Problemas típicos

| Síntoma | Qué hacer |
|---|---|
| No encuentra el teclado | Revisa la conexión y prueba `ilutex info` |
| Permiso denegado en `/dev/hidraw*` | `sudo udevadm trigger` y **vuelve a iniciar sesión** |
| La animación no para | `ilutex stop` |

Runbook: [`docs/runbooks/dispositivo.md`](docs/runbooks/dispositivo.md).

## Otros teclados LampArray

El CLI detecta el teclado AERO X16 (VID `0414`, PID `8104`, firma HID
`05 59 09 01 A1 01`). Para usar otro dispositivo compatible con LampArray,
sobrescribe estos valores con variables de entorno:

| Variable | Descripción | Formato | Ejemplo |
|---|---|---|---|
| `ILUTEX_VID` | Vendor ID USB | hex u16 | `0414` o `0x0414` |
| `ILUTEX_PID` | Product ID USB | hex u16 | `8104` o `0x8104` |
| `ILUTEX_HID_SIGNATURE` | Firma del descriptor HID | hex bytes | `05590901a101` o `0x05590901a101` |

Ejemplo:
```bash
ILUTEX_VID=0x1234 ILUTEX_PID=0x5678 ilutex info
```

La regla udev (`70-ilutex.rules`) es específica del AERO X16; para otro
teclado crea tu propia regla con el VID/PID correspondiente.

## Desarrollo

¿Quieres compilar o contribuir? [`docs/guides/desarrollo.md`](docs/guides/desarrollo.md) y [`CONTRIBUTING.md`](CONTRIBUTING.md).
Índice de documentos: [`docs/README.md`](docs/README.md).

```bash
make validate   # lint + test + smoke + check-version
```

## Contratos

- [SECURITY.md](SECURITY.md) — avisos privados
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — conducta
- [SUPPORT.md](SUPPORT.md) — cómo pedir ayuda
- [AGENTS.md](AGENTS.md) — contrato para agentes
- [CHANGELOG.md](CHANGELOG.md) — historial (`git-cliff`)

Licencia MIT — ver [`LICENSE`](LICENSE).