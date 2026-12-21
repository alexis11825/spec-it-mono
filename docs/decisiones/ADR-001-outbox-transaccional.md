# ADR-001 — Outbox transaccional en PostgreSQL

- **Estado:** Aceptado (implementado)
- **Fecha:** 2026-12-19 (documentado; decisión implantada en diciembre de 2026 con la migración a Redis Streams, commit `80e7409`)
- **Ámbito:** `libs/outbox`, gateway y microservicios de `apps/ecommerce-enterprise`

## Contexto

Los microservicios se comunican mediante eventos de dominio (`order.created`,
`payment.completed`, `inventory.reserved`, etc.). Publicar directamente en Redis
al final de una operación de negocio provoca dos problemas:

1. Si la transacción de PostgreSQL se confirma pero Redis no está disponible, el
   evento se pierde y el resto del sistema queda inconsistente.
2. Si el evento se publica antes de confirmar la transacción y esta hace
   rollback, los consumidores reciben un evento de una operación que nunca
   ocurrió.

Además, el orden de publicación debe respetarse y los fallos de entrega tienen
que ser visibles y reprocesables.

## Decisión

Usar el patrón **Outbox transaccional** respaldado por la tabla
`outbox_mensaje` de PostgreSQL:

- **Escritura atómica:** `OutboxService.guardarTransaccional(qr, canal, payload)`
  guarda el mensaje con el mismo `QueryRunner` que la operación de negocio. Si
  una parte falla, todo se revierte.
- **Identificador:** UUID v4 generado por la aplicación (`crypto.randomUUID()`).
- **Publicación:** un polling con `setTimeout` recursivo cada 5 s lee los
  mensajes pendientes ordenados por `creadoEn ASC` y los publica en Redis
  Streams con `redis.xadd(canal, payload)`.
- **Concurrencia:** un flag `isProcessing` impide que dos ciclos de polling se
  solapen.
- **Reintentos:** hasta 5 intentos; si `xadd` devuelve `null` (fallback del
  circuit breaker) no se marca como publicado.
- **DLQ:** tras 5 intentos fallidos se marca `deadLettered = true` y se emite el
  evento `dlq` (`OutboxService.onDLQ`) para que notification-service alerte.
- **Operación:** `obtenerDeadLettered()`, `reintentarDeadLettered(id)` y el
  script `yarn outbox:dlq` (listar, `--dry-run`, `--id`, `--all`).
- **Limpieza:** los mensajes publicados se borran una hora después.
- **Observabilidad:** `contarPendientesPorCanal()` y
  `contarDeadLetteredPorCanal()` alimentan las métricas SLO del outbox.

## Consecuencias

- **Entrega al menos una vez:** los consumidores deben ser idempotentes por
  clave de negocio (orden, transacción).
- **Latencia:** un evento puede tardar hasta ~5 s en publicarse (más el ciclo
  del polling).
- **Carga extra:** una tabla y un proceso de polling por servicio; los mensajes
  publicados se purgan automáticamente.
- **Operación:** la DLQ exige revisión humana; reprocesar en bloque puede
  duplicar efectos si no se analiza el payload (ver
  [`REINTENTOS_Y_DLQ.md`](../operacion/REINTENTOS_Y_DLQ.md)).

## Alternativas descartadas

- **Publicación directa en Redis:** pierde eventos ante fallos y no mantiene la
  atomicidad con la transacción.
- **Redis Pub/Sub fire-and-forget:** sin persistencia ni replay; sustituido por
  Redis Streams (ver [ADR-002](./ADR-002-redis-streams-dlq.md)).
- **Cola en memoria (implementación anterior del outbox):** se pierde al
  reiniciar el proceso y no sobrevive a caídas.

## Referencias

- [`libs/outbox/src/outbox.service.ts`](../../libs/outbox/src/outbox.service.ts)
- [`docs/operacion/REINTENTOS_Y_DLQ.md`](../operacion/REINTENTOS_Y_DLQ.md)
- [`README` de ecommerce-enterprise](../../apps/ecommerce-enterprise/README.md) (§ Outbox Pattern)
