# Diseño de la mesa de luz

La mesa Tauri consume **VisualManual 2.0.0** vendorizado
(`apps/desktop/src/vendor/visualmanual/`). Extensiones de producto:
`--il-*` en `il-tokens.css` / `il-components.css` (v1) y
`v2/il-tokens-v2.css` / `v2/il-components-v2.css` (v2). ADR 17 y 18.

## Variantes

| Variante | Entrada | Interruptor |
| --- | --- | --- |
| v1 | `index.html` + `main.ts` | `ILUTEX_UI=v1` (defecto hasta la RC) |
| v2 | `v2.html` + `v2/main.ts` | `ILUTEX_UI=v2` |

Retirada de v1 y del interruptor: F8 (release posterior a la RC con v2 por
defecto). Ver [baseline-v1.md](./baseline-v1.md) e
[inventario-v1.md](./inventario-v1.md).

## Composición v1

Una columna: cabecera → estudio → estado → paleta → brillo → acciones →
ajustes → diagnóstico → pie. Un solo principal (**Fijar**), en su propia
fila. Al abrir, la palabra de estado es «Cargando…» hasta el primer
status. El diagnóstico sin pasadas dice que aún no hay comprobaciones.

## Composición v2

- Cabecera con chip de conexión (punto + texto). Estado inicial «Cargando…».
- Silueta SVG; opacidad `0.15 + 0.85 * (b/100)^(1/2.2)`; «Vista aproximada»;
  chip al 100 %.
- Efecto Continuo · Respirar · Arcoíris; primario «Aplicar al teclado».
- Hex editable + selector nativo; Preferencias colapsadas con interruptores.
- Diagnóstico vacío: «Aún no hay comprobaciones» hasta la primera pasada.

## Verificación

- `make check-ui` · `make ui-l0` · `make check-i18n`
- `pnpm run test:ui` (Playwright + axe; Chromium ≠ WebKitGTK)
- L3: `make ui-visual` (Docker / tauri-driver)
- Pasada AERO X16: [mesa-verificacion](../runbooks/mesa-verificacion.md)
