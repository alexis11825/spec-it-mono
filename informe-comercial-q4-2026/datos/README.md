# Dataset simulado SEED-Q4-2026

Juego de datos **ficticio** para el informe comercial del cuarto trimestre de 2026 de
`ecommerce-enterprise`: **octubre** (primer mes del trimestre, indicadores flojos) y
**noviembre** (segundo mes, recuperación por gestión de la Dirección Comercial).

No proviene de la base `ecommerce` ni de ventas reales. Se carga en una base dedicada
(`ecommerce_sim_q4_2026`) para no contaminar los datos del proyecto.

## Contenido

| Archivo | Qué es |
|---|---|
| `01_ddl.sql` | Esquema de las 16 tablas (mismas columnas y tipos que las entidades TypeORM). |
| `02_seed.sql` | Datos generados: 1.667 pedidos, 2.957 líneas, 1.528 pagos, 779 usuarios. |
| `03_verificacion.sql` | Consultas que recalculan los KPIs del informe para comprobar el dataset. |
| `04_limpieza.sql` | Elimina la base de simulación. |
| `generate_seed.py` | Generador determinista (semilla `20261213`). Regenera `02_seed.sql`, los CSV y `kpis_q4_2026.json`. |
| `generate_docx.py` | Construye el informe `.docx` a partir de `kpis_q4_2026.json`. |
| `kpis_q4_2026.json` | KPIs calculados; es la única fuente de cifras del informe. |
| `csv/*.csv` | Las mismas tablas en CSV (por si se cargan por otra vía). |
| `resumen_dataset.md` | Resumen legible de la comparativa. |

## Carga

```bash
createdb -U postgres ecommerce_sim_q4_2026
psql -U postgres -d ecommerce_sim_q4_2026 -f 01_ddl.sql
psql -U postgres -d ecommerce_sim_q4_2026 -f 02_seed.sql
psql -U postgres -d ecommerce_sim_q4_2026 -f 03_verificacion.sql
```

La aplicación puede apuntarse a esta base con `DB_NAME=ecommerce_sim_q4_2026`, pero las
credenciales de los usuarios son de relleno (`password_hash` sintético): solo sirve para
leer y analizar, no para iniciar sesión.

## Regenerar

```bash
python generate_seed.py     # reescribe 02_seed.sql, csv/, kpis_q4_2026.json
python generate_docx.py     # reescribe ../Informe_Comercial_Q4_2026_CEO.docx
```

El generador es determinista: la misma semilla produce exactamente el mismo dataset.

## Qué cubre el dataset

- **Pedidos**: 11 meses (ene–nov 2026). Foco del informe: octubre y noviembre.
- **Estados**: `delivered`, `shipped`, `paid`, `confirmed`, `refunded`, `cancelled`.
- **Causas de cancelación** registradas en `orders.notas`: pago rechazado (error 4082),
  sin stock, desistimiento y pedido duplicado.
- **Pagos**: `completed`, `failed`, `refunded`, `pending_verification`; marcas de tiempo de
  webhook y reembolso en `metadata`.
- **Logística**: envío a domicilio y recogida en tienda, guía (`tracking_number`),
  `shipped_at`/`delivered_at`, retrasos deliberados en octubre.
- **Comercial**: 5 cupones (solo 3 activos en noviembre), envío gratis por umbral,
  10 provincias, 4 zonas de envío y 6 localidades con tarifa propia.
- **Stock**: 28 SKU con mínimos; 3 agotados a cierre de octubre, repuestos en noviembre.
- **Embudo**: 19.504 eventos `visit`/`cart`/`checkout`/`purchase` de octubre y noviembre.
- **Conciliación**: pedidos cobrados sin fila en `payments` y pagos QR estáticos sin asignar.

## Definiciones aplicadas

- **Ingresos** = suma de `orders.total` con `status <> 'cancelled'`.
- **Pedidos válidos** = pedidos con `status <> 'cancelled'`.
- **Ticket medio válido** = ingresos / pedidos válidos.
- **Margen** = ingreso de mercancía − descuentos − `cost_price × cantidad` (el envío se
  informa aparte).
- **Tasa de cancelación** = cancelados / total de pedidos del mes.
- **Éxito de pagos** = `completed` / intentos del mes.
- **SLA de entrega** = 7 días desde la creación del pedido.

## Verificación realizada

El 2026-12-14 se cargó el dataset en PostgreSQL 15 y se ejecutó `03_verificacion.sql`.
Los resultados coinciden con `kpis_q4_2026.json`:

| Indicador | Octubre | Noviembre |
|---|---:|---:|
| Pedidos totales | 214 | 268 |
| Pedidos válidos | 158 | 236 |
| Ingresos (CUP) | 2.174.800,00 | 3.315.232,00 |
| Ticket medio válido (CUP) | 13.764,56 | 14.047,59 |
| Tasa de cancelación | 26,2 % | 11,9 % |
| Éxito de pagos | 72,7 % | 87,5 % |
| Margen sobre mercancía | 30,1 % | 28,5 % |
| Entregas ≤ 7 días | 59,0 % | 87,8 % |

## Aviso

Dataset sintético con semilla fija. Los importes, clientes y productos son inventados y no
representan actividad comercial real.
