# Inventario de la UI (mesa Tauri)

Anclado a `apps/desktop/src/` tras VisualManual 2.0.0. El inventario F−1 de
la mesa v2 está en [inventario-v1.md](./inventario-v1.md).

## Frontend

| Pieza | Ruta | Notas |
| --- | --- | --- |
| Marcado v1 | `index.html` | Estudio canvas, Fijar / Respirar / Arcoíris / Detener |
| Marcado v2 | `v2.html` | Silueta SVG, Continuo, Aplicar al teclado |
| Entrada v1 | `main.ts` | Pendiente → Fijar |
| Entrada v2 | `v2/main.ts` + `v2/state.ts` | draft/applied, sync 5 s |
| i18n | `i18n.ts` | Diccionario es/en; origen de `po/` (ADR 14) |
| Errores UI | `errors.ts` | Catálogo por código estable |
| Preferencias UI | `prefs-local.ts` | Tema, efectos, atajos, recientes → `localStorage` |
| VisualManual | `vendor/visualmanual/` | 2.0.0 + hashes |
| Extensiones | `il-*.css`, `v2/il-*.css` | Solo `--il-*` / `--ds-*` |
| Tema / UI boot | `theme-boot.js`, `ui-boot.js` | CSP sin inline; `ILUTEX_UI` |

## Textos

- Msgids en inglés en `i18n.ts`; UI en español o inglés según locale.
- Vocabulario v1: Fijar, Respirar, Arcoíris, Detener, Reaplicar, Apagar.
- Vocabulario v2: Continuo, Aplicar al teclado, Cambios sin aplicar.

## Estado

Abrir la ventana **no** escribe HID. Hasta el primer status la palabra de
estado es «Cargando…». Seleccionar color o brillo deja **Pendiente**; solo
Aplicar/Fijar (y animación / apagar / reaplicar) escriben. El diagnóstico
sin pasadas anuncia que aún no hay comprobaciones.
