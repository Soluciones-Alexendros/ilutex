# Matriz de compatibilidad

  arquitectura están verificadas, candidatas o fuera de alcance.
- **Estructura:** Ejes → distribuciones → bibliotecas gráficas → arquitecturas
  → Hyprland → estados.
  registradas. No anunciar un canal como instalable sin evidencia.

Estados: **probado** (evidencia en commit/artefacto), **candidato** (objetivo
del cierre, aún sin acreditación completa), **experimental** (documentado,
sin certificación), **no soportado** (excluido del alcance anunciado).

## Ejes distintos

1. Ejecutable CLI y dependencias del sistema.
2. Mesa Tauri (`ilutex-gui`): WebKitGTK 4.1 y GTK 3. No usa GTK 4 ni libadwaita.
3. Bandeja, D-Bus, autostart y autorización de sesión.
4. Protocolo HID con el teclado AERO X16 admitido.

## Distribuciones

| Familia | Versión | CLI | GUI | Canal | Estado |
|---|---|---|---|---|---|
| Debian | 12 | Sí | Candidata (WebKitGTK 4.1 en el archivo; no ejecutada en esta rama) | `.deb` / script | CLI **candidato**; GUI **candidato** |
| Debian | 13 | Sí | Candidata (WebKitGTK 4.1; compilación local, sin instalación de distro acreditada) | `.deb` | **candidato** |
| Ubuntu | 22.04 | Sí | Candidata (`libwebkit2gtk-4.1-0` en jammy-updates; no ejecutada en esta rama) | `.deb` / script | CLI **candidato**; GUI **candidato** |
| Ubuntu | 24.04 | Sí | Candidata (WebKitGTK 4.1) | `.deb` | **candidato** |
| Ubuntu | 26.04 | Sí | Candidata (WebKitGTK 4.1) | `.deb` | **candidato** |
| Fedora | Versión registrada en la release | Sí | Candidata si el repo tiene WebKitGTK 4.1 | script / RPM futuro | **candidato**, empaquetado RPM **no verificado** |
| Arch Linux | Snapshot de repos registrado | Sí | Candidata (webkit2gtk-4.1) | AUR / nativo | **candidato**; AUR **no anunciado** hasta checksum y chroot |
| openSUSE | — | — | — | — | **fuera del alcance** anunciado en esta revisión |

## Bibliotecas gráficas

Mínimo de la mesa de luz: **WebKitGTK 4.1** (`libwebkit2gtk-4.1-0`) y
**GTK 3** (`libgtk-3-0`). El `.deb` de `cargo-deb` los declara en
`Depends`. No hay preflight GTK 4 ni libadwaita: `gui/` se retiró.
La bandeja (`ilutex-gui-tray`, crate `ilutex-tray`) habla StatusNotifier
por D-Bus con el feature `ayatana` de `ksni` (protocolo, no enlaza
libayatana). Sin host StatusNotifier la ventana sigue siendo usable.
`libayatana-appindicator3-1` queda en `Recommends`.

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
Waybar automáticamente. Esta estabilización no lo pasa a soportado.

## Alcance ratificado en la estabilización

- Debian 12 y Ubuntu 22.04: la exclusión por GTK 4.14 / libadwaita ya no
  aplica. La mesa es candidata vía WebKitGTK 4.1; esta rama no la ejecutó
  en esas distros, así que no pasa a **probado**.
- Ubuntu 22.04: el CLI sigue en candidato. La GUI también, no como soporte
  certificado.
- Varios usuarios: la exclusión mutua del candado en `/run/ilutex`
  (ADR 13) es el contrato. No se anuncia una política distinta de «sesión
  gráfica activa» mientras el dispositivo siga gobernado por `uaccess`.
- El tag `v2.3.1` no se mueve. Su `Cargo.lock` no coincide con el
  `Cargo.toml` de ese tag y no es fuente de paquetes nuevos.

## Hardware

Perfil admitido: teclado AERO X16 vía HID LampArray con la firma y VID/PID
documentados en el protocolo. LampArray genérico de terceros:
**no soportado** en el cierre inicial.
