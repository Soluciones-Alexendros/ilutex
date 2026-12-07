# Inventario de la UI (mesa Tauri)

Sustituye el descubrimiento F0 del plan VisualManual. Anclado a
`apps/desktop/src/` tras el rediseño sobre VisualManual 2.0.0.

## Frontend

| Pieza | Ruta | Notas |
| --- | --- | --- |
| Marcado | `index.html` | Una columna: estudio, estado, color, brillo, acciones, ajustes, diagnóstico, pie |
| Entrada | `main.ts` | Máquina de estados; dos toques (pendiente → Fijar) |
| i18n | `i18n.ts` | Diccionario es/en; origen de `po/` (ADR 14) |
| Errores UI | `errors.ts` | Catálogo por código estable (no scrapea texto) |
| Estado | `state-machine.ts` | Sin teclado… Simulación |
| Preferencias UI | `prefs-local.ts` | Tema, efectos, atajos de una tecla, recientes → `localStorage` |
| Vista previa | `preview.ts` | Escala lineal; chip al 100 % en el estudio |
| Predefinidos | `presets.ts` | 10 colores con nombre (sin negro; «Apagar» lo cubre) |
| VisualManual | `vendor/visualmanual/` | 2.0.0 + hashes |
| Extensiones | `il-tokens.css`, `il-components.css` | Solo `--il-*`; literal `--il-stage-bg` |
| Tema boot | `theme-boot.js` | Externo; CSP sin inline |

## Textos

- Msgids en inglés en `i18n.ts`; UI en español o inglés según locale.
- Prohibidos en la interfaz en español: literales crudos `on`, `light`, `Backend`.
- Vocabulario: Fijar, Respirar, Arcoíris, Detener, Reaplicar, Apagar.
- Errores: título + causa + acción; detalle técnico plegado.

## Estado

| Preferencia | Almacén |
| --- | --- |
| Tema, efectos, atajos de una tecla, 5 colores recientes | `localStorage` |
| `restore_policy`, bandeja al inicio | Estado versionado / unidades (vía API Rust) |
| Color base, brillo, modo, power | Estado del núcleo (`~/.local/state/ilutex/state`) |

Abrir la ventana **no** escribe HID. Seleccionar color o brillo deja
**Pendiente**; solo **Fijar** (y animaciones/apagado/reaplicar) escriben.
