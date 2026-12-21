# Runbook: Orden atascada

**Escenario:** Una orden lleva más de 5 minutos en estado `pending`, `pending_verification` o `confirmed` sin avanzar a `paid`.

---

## 1. Diagnóstico rápido

```sql
-- Verificar estado actual de la orden
SELECT id, status, total, created_at, updated_at
FROM orders WHERE id = '<ORDER_ID>';

-- ¿Hay mensajes outbox pendientes para esta orden?
SELECT id, canal, payload, intentos, "ultimoError", "creadoEn"
FROM outbox_mensaje
WHERE NOT publicado AND payload LIKE '%<ORDER_ID>%'
ORDER BY "creadoEn" ASC;
```

```bash
# Verificar si el pago existe en la base local
psql -h localhost -U postgres -d ecommerce -c \
  "SELECT id, order_id, status, enzona_transaction_id FROM payments WHERE order_id = '<ORDER_ID>';"
```

## 2. Verificar en EnZona

```bash
# Desde el gateway (requiere token admin):
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/v1/payments/order/<ORDER_ID>/reactivate/verify | jq .
```

Si `verified: true`, el pago está confirmado en EnZona pero no se procesó localmente.

## 3. Reactivar vía API (panel admin)

```bash
# Sin forzar — solo si EnZona confirma el pago:
curl -X POST http://localhost:3000/api/v1/orders/<ORDER_ID>/reactivate \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: $CSRF" \
  -d '{"reason":"Pago confirmado en EnZona, webhook perdido"}'

# Con override manual (si soporte de EnZona confirmó pero la API no refleja):
curl -X POST http://localhost:3000/api/v1/orders/<ORDER_ID>/reactivate \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: $CSRF" \
  -d '{"force":true,"reason":"Soporte EnZona confirmó transacción XXX"}'
```

## 4. Si el outbox está atascado

```bash
# Listar mensajes en DLQ
yarn outbox:dlq

# Simular reproceso de uno específico
yarn outbox:dlq --id <UUID_MENSAJE> --dry-run

# Reprocesar
yarn outbox:dlq --id <UUID_MENSAJE>
```

## 5. Verificación post-fix

```sql
SELECT id, status, updated_at FROM orders WHERE id = '<ORDER_ID>';
-- Debe ser 'paid' o 'confirmed' avanzando hacia paid
```

## 6. Escalar si

- La reactivación falla con error 500 → revisar logs del order-service y payment-service.
- El pago no aparece en EnZona → no reactivar, contactar al cliente.
- Hay múltiples órdenes atascadas → posible caída de Redis Streams, ir al runbook de DLQ.

