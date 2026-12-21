# Dataset simulado SEED-Q4-2026 · resumen

- **Generado:** 2026-12-01 09:00:00 · semilla `20261213`
- **Universo:** 776 clientes · 1667 pedidos · 1528 pagos · 19504 eventos de embudo
- **Foco del informe:** 2026-10-01 → 2026-11-30 (Q4 2026, meses 1 y 2)

## Comparativa de los dos meses

| Indicador | Octubre (mes 1) | Noviembre (mes 2) | Variación |
|---|---:|---:|---:|
| Ingresos (CUP) | 2 174 800 | 3 315 232 | +52.4 % |
| Pedidos válidos | 158 | 236 | +49.4 % |
| Ticket medio (CUP) | 13 765 | 14 048 | +2.1 % |
| Tasa de cancelación | 26.2 % | 11.9 % | -14.3 pp |
| Éxito de pagos | 72.7 % | 87.5 % | +14.8 pp |
| Margen bruto | 30.1 % | 28.5 % | -1.6 pp |
| Conversión visita→compra | 3.35 % | 3.62 % | +0.27 pp |
| Clientes nuevos | 41 | 66 | +61.0 % |
| Entregas a tiempo | 59 % | 88 % | +29 pp |

## Cómo cargarlo

```bash
createdb -U postgres ecommerce_sim_q4_2026
psql -U postgres -d ecommerce_sim_q4_2026 -f 01_ddl.sql
psql -U postgres -d ecommerce_sim_q4_2026 -f 02_seed.sql
psql -U postgres -d ecommerce_sim_q4_2026 -f 03_verificacion.sql
```

Los datos son **simulados**: no provienen de la base `ecommerce` ni de ventas reales.
