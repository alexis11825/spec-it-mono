# ADR-002 — Redis Streams con consumer groups y Dead Letter Queue

- **Estado:** Aceptado (implementado)
- **Fecha:** 2026-12-19 (documentado; implantado en diciembre de 2026, commit `80e7409`)
- **Ámbito:** `libs/redis`, `libs/outbox`, gateway y microservicios de `apps/ecommerce-enterprise`

## Contexto

La comunicación entre microservicios usaba Redis Pub/Sub: si un consumidor
estaba caído en el momento de la publicación, el mensaje se perdía sin
posibilidad de recuperación ni de saber qué se perdió. Tampoco existía una
forma operable de inspeccionar o reprocesar mensajes fallidos.

## Decisión

Usar **Redis Streams** con consumer groups (`XREADGROUP`) como transporte de
eventos entre microservicios:

- **Canales centralizados:** `EventChannels` en
  [`libs/redis/src/channels.ts`](../../libs/redis/src/channels.ts) es la única
  fuente de verdad de nombres (`order.created`, `payment.completed`,
  `inventory.reserved`, `user.registered`, etc.). El nombre del stream coincide
  con el canal.
- **Entrega persistente:** los consumidores leen en grupo y confirman el
  mensaje cuando lo procesan; el mensaje permanece en el stream hasta ser
  confirmado.
- **Reclamo de pendientes:** mensajes sin confirmar durante más de 3 minutos se
  reclaman automáticamente para otro consumidor.
- **Productor resiliente:** el outbox transaccional (ver
  [ADR-001](./ADR-001-outbox-transaccional.md)) publica en el stream con
  `xadd` envuelto en circuit breaker; si falla, el mensaje queda pendiente en
  `outbox_mensaje`.
- **Dead Letter Queue en dos niveles:**
  - Outbox: `outbox_mensaje.deadLettered = true` tras 5 intentos, con evento
    `OutboxDLQEvent` para alertas.
  - Inventario: tabla `dlq_mensaje` (`odoo_stock_deduction`,
    `odoo_stock_refund`, `payment_retry`, `stock_oversold`) para fallos de
    deducción/reposición en Odoo y sobreventa.
- **Reproceso manual:** `yarn outbox:dlq` (outbox) y `yarn outbox:dlq
  --inventory` (DLQ de inventario), siempre con `--dry-run` primero.
- **Idempotencia:** un reintento no puede duplicar un efecto de dinero o stock;
  los consumidores deduplican por clave de negocio y las transiciones críticas
  usan `UPDATE ... WHERE estado NOT IN (terminales)`.

## Consecuencias

- **Entrega al menos una vez:** los consumidores deben tolerar duplicados.
- **Operación:** hay runbooks para DLQ, stock descuadrado, orden atascada y pago
  sin confirmar en [`docs/operacion/`](../operacion/RUNBOOKS.md).
- **Observabilidad:** las métricas `OutboxDeadLettered`, `OutboxStalled`,
  `OutboxBacklog` y el SLO del outbox forman parte del stack de monitoring.
- **Mayor complejidad** que Pub/Sub en configuración y diagnóstico, compensada
  por persistencia, replay y alertas.

## Alternativas descartadas

- **Redis Pub/Sub:** entrega fire-and-forget; se pierden eventos con
  consumidores caídos y no hay replay.
- **Broker externo (Kafka/RabbitMQ):** aporta garantías que el sistema no
  necesita y añade infraestructura y coste operativo; Redis ya era obligatorio
  para cache, locks e idempotencia.

## Referencias

- [`libs/redis/src/channels.ts`](../../libs/redis/src/channels.ts)
- [`libs/outbox/src/outbox.service.ts`](../../libs/outbox/src/outbox.service.ts)
- [`docs/operacion/REINTENTOS_Y_DLQ.md`](../operacion/REINTENTOS_Y_DLQ.md)
- [`docs/operacion/RUNBOOK_DLQ_MENSAJES.md`](../operacion/RUNBOOK_DLQ_MENSAJES.md)
- [`docs/operacion/OBSERVABILIDAD.md`](../operacion/OBSERVABILIDAD.md)
