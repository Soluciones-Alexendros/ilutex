# Línea base v1 (F0)

Mediciones sobre la mesa VisualManual 2.0.0 intacta. Los presupuestos
de rendimiento se calibran aquí antes de ser gate en v2.

## Ventana

- Configurada: 460×720 CSS px
- Mínimo propuesto v2: 440×720 con scroll interno

## Controles (objetivos CSS)

| Control | Token / clase | Altura típica |
| --- | --- | --- |
| Botón estándar | `--ds-control-height` | 2.25 rem (36 px) |
| Botón grande (Fijar) | `--ds-control-height-lg` | 2.75 rem (44 px) |
| Botón sm (±) | `--ds-control-height-sm` | 2 rem (32 px) |
| Objetivo mínimo AA | `--ds-target-min` | 1.5 rem (24 px) |
| Muestra | `--il-swatch-size` → control-height-lg | 2.75 rem |

## Presupuestos calibrados (propuestos → gate tras RC)

| Métrica | Umbral |
| --- | --- |
| Ventana usable tras ready | ≤ 300 ms |
| Entrada → vista previa | ≤ 16 ms |
| Escrituras USB en vuelo al aplicar | ≤ 1 |
| JS + CSS sin fuentes | ≤ 60 KB |
| Fuentes | ≤ 120 KB |
| CLS al cambiar de estado | 0 |

## Interruptor

`ILUTEX_UI=v1|v2` (defecto `v1` hasta la RC). Retirada prevista: **F8 /
release posterior a la primera RC que lleve v2 por defecto** (no antes de
esa RC; documentar la fecha concreta en el CHANGELOG de esa release).
