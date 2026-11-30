# Instrucciones de ejecución — ilutex 3.1.1 (omarchy + AUR + install.sh)

Destinatario: otra IA que complete el despliegue tras la fase de planificación.

## Estado actual (ya hecho)

| Paso | Resultado |
|------|-----------|
| `updpkgsums` en `packaging/aur/PKGBUILD` | ✅ check `b5bac9128b9d5ea0a048f539a1629bd139318e90df2fce24554a5d07bee0c18b` |
| `updpkgsums` en `packaging/omarchy-pkgs/ilutex/PKGBUILD` | ✅ mismo check `b5bac9128b9d5ea0a048f539a1629bd139318e90df2fce24554a5d07bee0c18b` |
| Shim `~/.local/share/mise/shims/ilutex` | ✅ eliminado |
| Paquete omarchy `ilutex 3.1.1-1` compilado | ✅ `makepkg` terminó sin errores; artefacto en `packaging/omarchy-pkgs/ilutex/ilutex-3.1.1-1-x86_64.pkg.tar.zst` |
| Binario de usuario `~/.local/bin/ilutex` | ✅ instalado (versión 3.1.1) |
| GUI, traducciones, schema, desktop, unidades systemd de usuario | ✅ instalados |

## Queda por hacer

### A. Instalar el paquete omarchy (requiere root/sudo)

El paquete ya está compilado. Instálalo con pacman:

```bash
sudo pacman -U --noconfirm /home/alexendros/Work/ilutex/packaging/omarchy-pkgs/ilutex/ilutex-3.1.1-1-x86_64.pkg.tar.zst
```

Nota: `makepkg -si` falló en la última fase porque `sudo` pedía contraseña y no hay terminal interactiva. El `.pkg.tar.zst` está listo para instalarse manualmente.

### B. Archivos de root de `scripts/install.sh` (requieren root/sudo)

Estos comandos instalan la regla udev, el candado de escritura y crean el grupo `ilutex`:

```bash
sudo install -D -m644 /home/alexendros/Work/ilutex/packaging/udev/70-ilutex.rules /etc/udev/rules.d/70-ilutex.rules
sudo udevadm control --reload
sudo udevadm trigger --subsystem-match=hidraw

sudo install -D -m644 /home/alexendros/Work/ilutex/packaging/sysusers.d/ilutex.conf /usr/lib/sysusers.d/ilutex.conf
sudo install -D -m644 /home/alexendros/Work/ilutex/packaging/tmpfiles.d/ilutex.conf /usr/lib/tmpfiles.d/ilutex.conf
sudo systemd-sysusers ilutex.conf
sudo systemd-tmpfiles --create ilutex.conf
```

Verificar que el grupo existe y el usuario está en él:

```bash
getent group ilutex
id -nG alexendros | grep -o ilutex   # debe devolver 'ilutex'
```

Si el usuario no está en el grupo:

```bash
sudo usermod -aG ilutex alexendros
# luego: newgrp ilutex o cerrar sesión y volver a entrar
```

### C. Volver a lanzar `scripts/install.sh` (usuario, sin sudo)

Una vez completados A y B, relanza el instalador de usuario:

```bash
cd /home/alexendros/Work/ilutex
bash scripts/install.sh
```

Debe terminar con `OK:` (sin `FALLO:`). Las secciones root ya estarán resueltas por A y B.

### D. Verificación final: `make check-installed`

```bash
cd /home/alexendros/Work/ilutex
make check-installed
```

Debe terminar en verde (exit 0).

## Avisos conocidos

- Hay un `ilutex 3.1.0` en `~/.local/share/mise/installs/node/26/bin/ilutex` que sombrea el nuevo `~/.local/bin/ilutex` (3.1.1). Para usar la versión correcta:

  ```bash
  /home/alexendros/.local/bin/ilutex --version   # debe decir 3.1.1
  ```

  O ajusta el PATH para que `~/.local/bin` tenga prioridad sobre los shims de mise.

- Si `make check-installed` falla por diferencias en rutas de unidades systemd o desktop, revisa que `scripts/install.sh` se ejecutó tras los pasos de root.

## Orden de ejecución recomendado

1. `sudo pacman -U ...` (A)
2. comandos `sudo install ...` / `udevadm` / `systemd-sysusers` / `systemd-tmpfiles` (B)
3. `bash scripts/install.sh` (C, usuario)
4. `make check-installed` (D, usuario)

Si algún paso de root falla por contraseña de sudo, detente y pide la credencial al usuario antes de continuar.