# Matriz de accesibilidad (a11y) — iLutex 4 (Tauri)

**Objetivo:** WCAG 2.2 AA para la mesa Web (`apps/desktop`) y bandeja SNI.  
**Evidencia Orca / contraste medido en AERO:** operador (D21).

## Mesa Tauri (`ilutex-gui`)

| Criterio | Implementación | Estado |
|---|---|---|
| Foco visible | `:focus-visible` en botones y swatches CSS | ✅ en código |
| Contraste texto | `color-scheme: light dark` + `@media (prefers-contrast: more)` | ⚠️ pendiente medición |
| `forced-colors` | reglas en `styles.css` | ✅ en código |
| Nombres accesibles | `aria-label` en swatches; `aria-live` en estado | ✅ en código |
| Teclado | botones nativos HTML; slider `input type=range` | ⚠️ tab order parcial |
| Reduced motion | sin animación CSS obligatoria; efectos opcionales (prefs) | ✅ |
| Permisos sin pkexec | `permissions.rs` + botón «Ayuda de permisos» | ✅ |

## Bandeja (`ilutex-gui-tray`, ksni + Ayatana)

| Criterio | Estado |
|---|---|
| Sin WebKit residente | ✅ proceso aparte |
| Menú con etiquetas ES | ✅ |
| `icon_accessible_desc` | ✅ |
| Validación GNOME/KDE/Hyprland | ⚠️ operador |

## Histórico GTK4

La matriz anterior (GTK4/Adwaita) queda obsoleta tras el corte 4.0; conservar solo como referencia de regresiones en Git history.