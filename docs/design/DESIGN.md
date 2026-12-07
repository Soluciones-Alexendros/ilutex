# Diseño de la mesa de luz

La mesa Tauri consume **VisualManual 2.0.0** vendorizado
(`apps/desktop/src/vendor/visualmanual/`). Extensiones de producto:
`--il-*` en `il-tokens.css` / `il-components.css` (ADR 17 y 18).

## Composición

Una columna: cabecera → estudio (`il-stage`) → estado → paleta → brillo →
acciones → ajustes → diagnóstico → pie.

- **Estudio:** marco `--il-stage-bg`, resplandor decorativo (`aria-hidden`),
  vista previa escalada y **chip al 100 %** (legibilidad; ADR 5 enmendado).
- **Paleta:** 10 radios con nombre (sin negro).
- **Acciones:** un solo principal (**Fijar**); Respirar/Arcoíris pulsados;
  Detener solo si anima; Reaplicar; Apagar en contorno.
- **Preferencias UI** (tema, efectos, atajos de una tecla, recientes):
  `localStorage`. `restore_policy` y bandeja: estado versionado / unidades.

## Capturas

Añadir capturas de claro/oscuro y de «Sin acceso» cuando haya sesión de
hardware o mock documentada. Hasta entonces, el inventario en
[`inventario-ui.md`](inventario-ui.md) es la referencia estructural.

## Verificación

- `make check-ui`
- `pnpm run test:ui` (Playwright + axe; Chromium ≠ WebKitGTK)
- Pasada AERO X16 y `tauri-driver`: ver runbook; no marcar hechas sin evidencia
