# Retirada de la mesa v1 (F8)

Ejecutar **solo** en un release posterior a la RC que lleve `ILUTEX_UI=v2`
por defecto.

## Checklist

1. Cambiar el defecto de `ui_variant()` a `v2`.
2. Confirmar L0–L3 verdes y humo L4 en AERO X16 (X11 y Wayland).
3. Eliminar `index.html` / `main.ts` de la superficie v1 (o dejar
   redirección permanente a `v2.html`).
4. Quitar lectura de `ILUTEX_UI` y `ui-boot.js` de conmutación.
5. Actualizar README, contrato, DESIGN y CHANGELOG.
6. Tag de release sin el interruptor.

Hasta entonces: defecto `v1`; `ILUTEX_UI=v2` opt-in.
