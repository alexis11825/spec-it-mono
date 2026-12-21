# ADR-004 — Conciliación EnZona ↔ orden (script de solo lectura)

- **Estado:** Aceptado (implementado)
- **Fecha:** 2026-12-19 (documentado; script implantado el 18 de diciembre de 2026)
- **Ámbito:** `scripts/conciliacion-enzona.ts`, cierres mensuales y operación de pagos

## Contexto

Hay pagos cobrados en EnZona que pueden no estar reflejados en el backend
(webhook perdido, pago huérfano del QR estático, doble cobro, cobro parcial) y
órdenes marcadas como pagadas sin un pago completado. Para el cierre mensual y
para diagnosticar incidentes se necesita una forma **fiable, repetible y no
destructiva** de detectar esas diferencias.

## Decisión

Crear el script `scripts/conciliacion-enzona.ts` (`yarn conciliacion:enzona`),
de **solo lectura**, que compara lo que el backend registró en PostgreSQL y
clasifica las diferencias en cinco categorías:

| Categoría | Significado |
|---|---|
| `pago_sin_orden` | Pago completado con `order_id` inexistente o `NULL` |
| `orden_pagada_sin_pago` | Orden `paid`/`shipped`/`delivered` sin pago `completed` |
| `monto_discrepante` | Suma de pagos completados difiere de `orders.total` en más de 0,01 CUP |
| `pago_sin_referencia` | Pago completado sin `enzona_transaction_id` |
| `orden_sin_estado_pagado` | Pago completado pero la orden no avanzó a `paid`/`shipped`/`delivered` |

**Opciones:**

- `yarn conciliacion:enzona` — informe completo por consola.
- `--desde YYYY-MM-DD` — filtrar desde una fecha (UTC).
- `--json <fichero>` — guardar el informe en JSON para archivar o procesar.
- `--strict` — exit code 1 si hay diferencias (para cron/monitorización).

**Garantías:**

- No modifica pagos, órdenes ni stock.
- No consulta la API de EnZona ni requiere Redis o servicios arrancados; solo
  necesita `DB_*` (lee `.env`).
- `totales.diferencias` suma las cinco categorías (un caso puede aparecer en
  dos si además el monto no coincide).

## Consecuencias

- **Cierre mensual:** se ejecuta con `--desde <primer día del mes> --json` y el
  resultado se archiva junto al informe comercial.
- **Diagnóstico:** es el paso 3 de la verificación rápida tras un incidente
  (`yarn outbox:dlq` → DLQ inventario → conciliación → revisar stock).
- **Limitación conocida:** no detecta un pago que EnZona cobró y que nunca
  llegó al backend (ni por webhook ni por polling); para eso se usa
  `GET /payments` o el panel de EnZona.
- **No repara datos:** la corrección se hace desde el panel admin (reactivar
  pago, asignar QR estático) o con una migración revisada.

## Alternativas descartadas

- **Consulta en vivo a la API de EnZona:** añade dependencia de VPN, red y
  credenciales al cierre; además no es necesaria para comparar el registro
  local, que es la fuente de verdad operativa.
- **Corrección automática:** un script que mueva órdenes o pagos sin supervisión
  tiene riesgo alto sobre dinero y stock; se prefirió el informe y la decisión
  humana.

## Referencias

- [`scripts/conciliacion-enzona.ts`](../../scripts/conciliacion-enzona.ts)
- [`docs/operacion/CONCILIACION_ENZONA.md`](../operacion/CONCILIACION_ENZONA.md)
- [`docs/operacion/REINTENTOS_Y_DLQ.md`](../operacion/REINTENTOS_Y_DLQ.md)
