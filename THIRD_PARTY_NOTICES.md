# Avisos de terceros (mesa Tauri)

ilutex (CLI y mesa) se distribuye bajo la licencia MIT del repositorio. La
mesa Tauri enlaza en tiempo de ejecución con bibliotecas del sistema (WebKitGTK,
GTK) cuya licencia es LGPL (u opciones duales). Este archivo documenta esa
cadena; no sustituye los textos de licencia de cada proyecto.

## Cadena LGPL (mesa)

| Componente | Rol en ilutex | Licencia (resumen) | Origen |
| ---------- | ------------- | ------------------ | ------ |
| WebKitGTK 4.1 | Motor web embebido (Tauri/Wry) | LGPL-2.1-or-later | paquete distro (`webkit2gtk-4.1`) |
| GTK 3 | Integración nativa en Linux (Wry/Tao) | LGPL-2.1-or-later | paquete distro |
| libayatana-appindicator (opcional) | Host SNI para `ilutex-gui-tray` | LGPL-2.1-or-later | paquete distro |

## Obligaciones relevantes (resumen)

Al distribuir binarios o paquetes que enlacen con estas bibliotecas LGPL:

1. Conservar avisos de copyright y licencia de cada componente.
2. Permitir el relink / la sustitución de la biblioteca LGPL por una versión
   modificada (enlace dinámico al so de la distro lo cubre en el empaquetado
   habitual).
3. No imponer restricciones adicionales que impidan ejercer los derechos LGPL
   sobre esas bibliotecas.

El código propio de ilutex no se reclasifica como LGPL por este enlace
dinámico; la MIT del CLI/GUI se mantiene. Quien redistribuya un derivado
debe seguir los términos de cada componente de la cadena.

## Fuentes Geist (SIL Open Font License 1.1)

La mesa vendoriza **Geist** y **Geist Mono** (woff2 variable) bajo la
SIL Open Font License 1.1. El texto OFL completo vive en
`apps/desktop/src/vendor/visualmanual/fonts/OFL.txt`. No se venden las
fuentes por separado; el empaquetado `.deb` las incluye solo como recurso
de la interfaz.