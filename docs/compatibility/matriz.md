# Matriz de compatibilidad

Estados por eje: **candidato** (objetivo del cierre, sin arranque acreditado
en esa base), **experimental** (documentado, sin certificación),
**no soportado** (excluido del alcance anunciado para ese binario).
**probado** solo con evidencia de arranque real en la base; esta revisión
no marca ninguna casilla como probada.

## glibc medido (ELF de release local)

Fecha de medición: **2026-12-06**. Símbolo máximo observado con `readelf -V`
sobre binarios `target/release/` de esta máquina de desarrollo:

| Binario | Símbolo GLIBC máximo | Mínimo anunciado del precompilado |
|---|---|---|
| `ilutex` (CLI) | `GLIBC_2.34` | ≥ 2.34 |
| `ilutex-gui` (mesa Tauri) | `GLIBC_2.39` | ≥ 2.39 |
| `ilutex-gui-tray` (bandeja) | `GLIBC_2.39` | ≥ 2.39 |

No hay recompilación con sysroot antiguo en este programa: Debian 12 y
Ubuntu 22.04 **no** son candidatas de la GUI/bandeja precompilada que
publica CI/release. El CLI precompilado sí puede ser candidato ahí si la
libc del sistema aporta ≥ 2.34.

El `.deb` de `cargo-deb` empaqueta los tres binarios; su `Depends` declara
`libc6 (>= 2.39)` acorde al mínimo del binario gráfico incluido, más
WebKitGTK 4.1 y GTK 3.

## Ejes por base

Cuatro resultados independientes por distribución:

1. **Compilación** en la base (toolchain + libs de desarrollo).
2. **CLI precompilado** (`ilutex`, glibc ≥ 2.34).
3. **GUI precompilada** (`ilutex-gui`, glibc ≥ 2.39 + WebKitGTK 4.1 + GTK 3).
4. **Bandeja** (`ilutex-gui-tray`, glibc ≥ 2.39; StatusNotifier vía D-Bus).

| Familia | Versión | Compilación | CLI precompilado | GUI precompilada | Bandeja | Canal |
|---|---|---|---|---|---|---|
| Debian | 12 (glibc 2.36) | candidato | candidato | **no soportado** (glibc &lt; 2.39) | **no soportado** | `.deb` / script (solo CLI útil del artefacto gráfico) |
| Debian | 13 (glibc ≥ 2.39 previsto) | candidato | candidato | candidato | candidato | `.deb` |
| Ubuntu | 22.04 (glibc 2.35) | candidato | candidato | **no soportado** (glibc &lt; 2.39) | **no soportado** | `.deb` / script |
| Ubuntu | 24.04 (glibc 2.39) | candidato | candidato | candidato | candidato | `.deb` |
| Ubuntu | 26.04 | candidato | candidato | candidato | candidato | `.deb` |
| Fedora | Versión registrada en la release | candidato | candidato | candidato si WebKitGTK 4.1 | candidato | script / RPM futuro |
| Arch Linux | Snapshot de repos registrado | candidato | candidato | candidato (`webkit2gtk-4.1`) | candidato | AUR / nativo |
| openSUSE | — | no soportado | no soportado | no soportado | no soportado | — |

Ninguna fila pasa a **probado** sin evidencia de arranque en esa base
(commit/artefacto). Compilar en CI x86_64/arm64 no acredita una distro
concreta.

## Bibliotecas gráficas

Mínimo de la mesa: **WebKitGTK 4.1** (`libwebkit2gtk-4.1-0`) y **GTK 3**
(`libgtk-3-0`). No usa GTK 4 ni libadwaita. La bandeja habla StatusNotifier
por D-Bus (`ksni` feature `ayatana`); sin host StatusNotifier la ventana
sigue usable. `libayatana-appindicator3-1` queda en `Recommends` del `.deb`.

## Arquitecturas

| Arquitectura | Alcance |
|---|---|
| x86_64 | Objetivo principal del hardware identificado (AERO X16). |
| ARM64 | Objetivo de software (binario); no se atribuye teclado de portátil sin caso real. |

Sistemas sin systemd: CLI/GUI manuales si el entorno lo permite; restauración
automática solo con un mecanismo alternativo probado y documentado.

## Hyprland

Hasta completar el perfil de pruebas (con y sin UWSM, con y sin bandeja,
con y sin agente polkit): **experimental**. No se edita `hyprland.conf` ni
Waybar automáticamente.

## Hardware

Perfil admitido: teclado AERO X16 vía HID LampArray con la firma y VID/PID
documentados en el protocolo. LampArray genérico de terceros:
**no soportado** en el cierre inicial.
