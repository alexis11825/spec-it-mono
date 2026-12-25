# Conciliación EnZona ↔ orden

**Fecha:** 18 de diciembre de 2026
**Script:** `scripts/conciliacion-enzona.ts`

Detecta las diferencias entre lo que la pasarela cobró y lo que el backend
registró. Es de **solo lectura**: no modifica pagos, órdenes ni stock.

---

## Uso

```bat
:: Informe completo por consola
yarn conciliacion:enzona

:: Solo desde una fecha (UTC)
yarn conciliacion:enzona --desde 2026-12-01

:: Guardar el informe en JSON (para adjuntar o procesar)
yarn conciliacion:enzona --json informe-diciembre.json

:: Para cron/monitorización: exit code 1 si hay diferencias
yarn conciliacion:enzona --strict

:: Con otro fichero de entorno (p. ej. staging)
yarn conciliacion:enzona --dotenv .env.staging --strict
```

Requiere `DB_*` en el entorno (se lee `.env`, o el fichero indicado con
`--dotenv`; las variables ya definidas en el entorno tienen prioridad sobre
el fichero). No necesita Redis ni que los servicios estén arrancados.

### Ejecutar contra staging

`.env.staging` vive en el servidor de staging y no se versiona. Dos formas:

1. En el propio servidor (con el repositorio y Node/Yarn disponibles):

   ```bash
   yarn conciliacion:enzona:staging --strict --json conciliacion-staging.json
   # equivale a: yarn conciliacion:enzona --dotenv .env.staging --strict --json ...
   ```

   Si `.env.staging` usa `DB_HOST=postgres` (nombre del contenedor) y ejecutas
   desde el host, sobreescribe la variable:
   `DB_HOST=localhost yarn conciliacion:enzona:staging --strict`.

2. Desde otra máquina con acceso a PostgreSQL de staging (p. ej. túnel SSH al
   5432): copia el `.env.staging` del servidor o pásalo por `--dotenv` y
   añade `DB_HOST=localhost`.

`--strict` devuelve exit 1 mientras haya diferencias: es el resultado esperado;
guarda el JSON o la salida y revísalos antes de cerrar el mes.

---

## Categorías del informe

| Categoría | Qué significa | Acción típica |
|---|---|---|
| `pago_sin_orden` | Hay un pago completado cuya `order_id` no existe en `orders` (o es `NULL`). | Revisar si es un QR estático asignado a mano o un pago huérfano; asignar o reembolsar. |
| `orden_pagada_sin_pago` | Una orden está `paid`, `shipped` o `delivered` sin ningún pago `completed`. | Suele venir de un webhook perdido o de un cambio manual de estado. Verificar en EnZona por la referencia de la orden. |
| `monto_discrepante` | La suma de pagos completados de la orden difiere de `orders.total` en más de 0,01 CUP. | Cobro parcial, doble cobro o ajuste manual; revisar `metadata.enzonaPayloadSent`. |
| `pago_sin_referencia` | Pago `completed` sin `enzona_transaction_id`. | Cobro registrado sin trazabilidad en EnZona; buscar por monto + fecha y enlazarlo. |
| `orden_sin_estado_pagado` | Pago completado pero la orden no avanzó a `paid`/`shipped`/`delivered`. | Saga o evento `payment.completed` perdido; reactivar el pago desde el panel. |

`totales.diferencias` es la suma de las cinco categorías (un mismo caso puede
aparecer en dos si además el monto no coincide).

---

## Interpretación

- Un `monto_discrepante` de exactamente 200 CUP en los datos de prueba es el
  patrón conocido de los pagos mock antiguos (importe base + 200); no es una
  fuga real. Filtra por `--desde` para el periodo que estés cerrando.
- `pago_sin_orden` con `order_id = NULL` en `enzona_qr_statico` es normal si el
  pago aún está en la bandeja de conciliación del QR estático: asígnalo o
  ignóralo desde `/admin/qr-estatico`.
- Para un cierre mensual: ejecuta con `--desde <primer día del mes> --json`, y
  archiva el JSON con el informe comercial.

---

## Ejecución de referencia (24/12/2026, BD local `ecommerce`)

- `yarn conciliacion:enzona` → **exit 0**, sin errores de script:
  - 26 pagos completados / 26 órdenes pagadas/enviadas/entregadas.
  - **15 diferencias totales**: 9 `monto_discrepante` (8 con +200 CUP, patrón de pagos mock antiguos),
    2 `orden_pagada_sin_pago` (#206, #231), 2 `pago_sin_referencia` (#43, #72) y
    2 `orden_sin_estado_pagado` (#235 y #236, ambas `cancelled`); 0 `pago_sin_orden`.
- `yarn conciliacion:enzona --strict` → **exit 1** (comportamiento esperado mientras existan
  diferencias). Son los datos históricos de prueba documentados en «Interpretación», no un fallo
  del script.

---

## Qué NO cubre

- No consulta la API de EnZona: compara **lo que el backend registró**. Un pago
  cobrado en EnZona que nunca llegó al backend (ni por webhook ni por polling) no
  aparece; para eso usa `GET /payments` desde payment-service o el panel de
  EnZona.
- No repara datos: es un informe. La corrección se hace desde el panel admin
  (reactivar pago, asignar QR estático) o con una migración puntual revisada.
- No valida el stock. Para eso están las pruebas de invariantes y la DLQ de
  inventario (ver [`REINTENTOS_Y_DLQ.md`](./REINTENTOS_Y_DLQ.md)).
