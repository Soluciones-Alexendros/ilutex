# ilutex (npm) — solo CLI

iLutex — control cromático del teclado AERO X16 vía HID LampArray. Este
paquete instala el **binario precompilado** (Linux x86_64/arm64). **No**
incluye la mesa de luz GTK ni sus recursos.

```sh
npm install -g ilutex
```

El postinstalador, si el entorno lo permite:

- instala la regla udev de acceso al hidraw (vía `sudo`/`pkexec`; se omite con
  `ILUTEX_SKIP_UDEV=1` o si ya existe). **No** omite el candado;
- instala sysusers/tmpfiles del candado `/run/ilutex/writer.lock` (vía
  `sudo` o root). Se omite solo con `ILUTEX_SKIP_WRITER_LOCK=1`. Si un paso
  falla, nombra el paso y **no** anuncia éxito;
- instala unidades systemd de usuario y ejecuta `daemon-reload`.
  **No** habilita la restauración si el usuario la desactivó en el estado
  persistido (`restore --on-login`).

**Instalar ≠ autorizar**: el paquete crea el grupo `ilutex` y el candado
`/run/ilutex/writer.lock`, pero no te añade al grupo. Para escribir en el
teclado hace falta `sudo usermod -aG ilutex "$USER"` y una sesión nueva.

Para la GUI: instala el `.deb` de la
[release](https://github.com/Soluciones-Alexendros/ilutex/releases) o usa
`./scripts/install.sh` (requiere GTK 4 y libadwaita ≥ 1.5).

Fuente y documentación: https://github.com/Soluciones-Alexendros/ilutex
