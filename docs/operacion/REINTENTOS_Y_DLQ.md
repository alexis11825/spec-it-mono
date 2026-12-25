# Política de reintentos y Dead Letter Queue (DLQ)

**Fecha:** 18 de diciembre de 2026
**Alcance:** `apps/ecommerce-enterprise` (gateway + microservicios + librerías compartidas).

Este documento describe qué se reintenta, cuántas veces, dónde queda un mensaje
envenenado y cómo reprocesarlo a mano. Sustituye a la información repartida en
comentarios de código y en el README.

---

## 1. Mapa de reintentos

| Flujo | Mecanismo | Reintentos | Dónde queda el fallo |
|---|---|---:|---|
| Publicación de eventos (`order.created`, `payment.completed`, `inventory.reserved`…) | Outbox → Redis Streams (`libs/outbox`) | 5 (polling cada 5 s) | `outbox_mensaje.deadLettered = true` |
| Consumo de eventos (inventory, order, notification) | Consumer group de Redis Streams | Reclamo automático de pendientes > 3 min | El mensaje sigue en el stream hasta confirmarse |
| Deducción/reposición de stock en Odoo | Redis (claves `inventory:odoo-retry:*` / `inventory:odoo-refund-retry:*`) + cron `procesarReintentosOdoo` | 2 inmediatos + 5 en cron | `dlq_mensaje` (`odoo_stock_deduction`, `odoo_stock_refund`) |
| Pago completado sin items | Redis (`inventory:payment-retry:*`) + cron cada 3 min | 5 | `dlq_mensaje` (`payment_retry`) |
| Sobreventa al confirmar el pago | Sin reintento automático (el dinero ya está cobrado) | — | `dlq_mensaje` (`stock_oversold`) + `inventory.failed` |
| Webhook de pago | `procesarWebhook` (transición atómica) | Lo reintenta EnZona | `webhook_events` (`failed`, `duplicate`, `rejected_window`) |
| Polling de pagos | `PaymentPollingService` (2 min / 1 h) | Continuo hasta estado terminal | `webhook_events` / estado del pago |
| Verificación de webhooks fallidos | `reintentarWebhooksFallidos` (cada 5 min) | 5 | `webhook_events.dead_lettered` |

Regla general: **un reintento no puede duplicar un efecto de dinero o stock**.
Los consumidores son idempotentes por clave de negocio (orden, transacción) y las
transiciones críticas se hacen con `UPDATE ... WHERE estado NOT IN (terminales)`.

---

## 2. Outbox (entrega de eventos)

- Cada servicio escribe el evento **en la misma transacción** que el cambio de
  negocio (`OutboxService.guardarTransaccional`). Si la transacción falla, el
  evento no existe; si el evento no se puede escribir, la operación se revierte.
- El polling publica en Redis Streams y marca `publicado = true`.
- Tras 5 intentos fallidos, `deadLettered = true` y se emite el evento DLQ
  (`OutboxService.onDLQ`) para que notification-service alerte.
- Los mensajes publicados se borran una hora después (no crecen sin límite).

### Listar

```bat
yarn outbox:dlq
yarn outbox:dlq --inventory   :: DLQ propia de inventario (dlq_mensaje)

:: Con otro fichero de entorno (p. ej. staging)
yarn outbox:dlq --dotenv .env.staging
yarn outbox:dlq --dotenv .env.staging --inventory
```

### Reprocesar

```bat
:: 1) Simular siempre primero
yarn outbox:dlq --id <uuid> --dry-run

:: 2) Reprocesar un mensaje
yarn outbox:dlq --id <uuid>

:: 3) Reprocesar toda la DLQ
yarn outbox:dlq --all
```

El script resetea `intentos`, quita `deadLettered` y republica el payload en el
stream del canal. Si Redis no responde, deja el mensaje reencolado y el polling
del servicio lo publicará cuando vuelva.

### Ejecutar contra staging

Los scripts aceptan `--dotenv .env.staging` (atajo: `yarn outbox:dlq:staging`).
`.env.staging` vive en el servidor y no se versiona; si ejecutas desde el host
y el fichero usa `DB_HOST=postgres` / `REDIS_HOST=redis`, sobreescribe
`DB_HOST=localhost` y `REDIS_HOST=localhost`.

```bash
# 1) Listar pendientes y DLQ (solo lectura)
yarn outbox:dlq:staging
yarn outbox:dlq:staging --inventory

# 2) Simular el reproceso sin publicar
yarn outbox:dlq:staging --all --dry-run

# 3) Reprocesar por id tras revisar el payload
yarn outbox:dlq:staging --id <uuid>
```

> **Antes de reprocesar en bloque**, revisa el canal y la antigüedad. Republicar
> un `payment.completed` viejo puede volver a disparar la deducción de stock (es
> idempotente por orden, pero solo si la orden no se dedujo ya) y un
> `payment.failed` puede liberar reservas que ya no existen. En producción,
> reprocesa por `--id` tras analizar el payload.

### Mensajes envenenados (DLQ de inventario)

```sql
SELECT * FROM dlq_mensaje WHERE estado = 'pendiente' ORDER BY created_at;
```

Estados: `pendiente` → `resuelto` | `ignorado`. Un `stock_oversold` **no se
reintenta solo**: exige decisión humana (reponer stock, reembolsar o completar el
pedido). Al reembolsar la orden, `payment.refunded` marca como `resuelto` el
`odoo_stock_deduction` pendiente y evita reponer en Odoo unidades que nunca se
descontaron allí.

---

## 3. Stock: delta pendiente respecto a Odoo

`inventory_items.stock_pendiente_odoo` es un delta firmado:

- `> 0`: venta deducida en local que Odoo aún no refleja.
- `< 0`: reposición local (reembolso) que Odoo aún no refleja.

El cron de sincronización calcula:

```sql
stock_disponible = GREATEST(quant_odoo - stock_pendiente_odoo, 0)
```

y **nunca** toca `stock_reservado`. Así una reserva vigente sobrevive a la
sincronización y un fallo temporal de Odoo no resucita unidades vendidas.

---

## 4. Verificación rápida tras un incidente

1. `yarn outbox:dlq` → ¿hay mensajes en DLQ? ¿de qué canal?
2. `yarn outbox:dlq --inventory` → ¿deducciones/reposiciones pendientes?
3. `yarn conciliacion:enzona` → ¿pagos y órdenes cuadran? (ver
   [`CONCILIACION_ENZONA.md`](./CONCILIACION_ENZONA.md))
4. Revisar `inventory_items` del producto afectado: `stock_disponible`,
   `stock_reservado`, `stock_pendiente_odoo`.
5. Solo entonces reprocesar, empezando por `--dry-run` y un `--id`.
