# Runbook: Pago sin confirmar

**Escenario:** El cliente reporta que pagó pero la orden sigue en `pending` o `confirmed`. El webhook de EnZona no llegó o fue rechazado.

---

## 1. Verificar el estado del pago en BD

```sql
SELECT p.id, p.order_id, p.status, p.enzona_transaction_id, p.created_at, p.updated_at
FROM payments p WHERE p.order_id = '<ORDER_ID>';
```

## 2. Consultar directamente a EnZona

```bash
# Usar el transaction_id de EnZona si existe:
curl -s -H "Authorization: Bearer $ENZONA_TOKEN" \
  "https://api.enzona.net/payment/v1.0.0/payments/<TRANSACTION_ID>" | jq .

# Si no hay transaction_id, buscar por merchant_op_id (el ID de la orden):
curl -s -H "Authorization: Bearer $ENZONA_TOKEN" \
  "https://api.enzona.net/payment/v1.0.0/payments?merchant_op_id=<ORDER_ID>" | jq .
```

> Nota: En sandbox usar `apisandbox.enzona.net`. Requiere VPN activa desde esta máquina.

## 3. Verificar webhooks recibidos

```sql
-- Eventos de webhook registrados
SELECT id, transaction_id, status, order_id, signature_valid, error_message, created_at
FROM webhook_events
WHERE order_id = '<ORDER_ID>' OR payload LIKE '%<ORDER_ID>%'
ORDER BY created_at DESC LIMIT 10;
```

## 4. Completar manualmente (solo si EnZona confirma)

```bash
# Vía el endpoint de reactivación (maneja todo el flujo):
curl -X POST http://localhost:3000/api/v1/orders/<ORDER_ID>/reactivate \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: $CSRF" \
  -d '{"reason":"Webhook perdido, pago confirmado en EnZona"}'
```

## 5. Si el webhook fue rechazado (firma inválida)

- Verificar que `ENZONA_SECRET` coincide con el configurado en el portal de EnZona.
- Revisar los logs del payment-service: `docker logs ecommerce-payment-service --since 1h | findstr "signature"`
- Si la clave cambió, rotarla en `.env.production` y redeployar payment-service.

## 6. Prevención

- Asegurar que `PAYMENT_WEBHOOK_URL` es pública y accesible desde Internet (no localhost).
- Verificar que el proxy inverso no está reescribiendo headers de firma.
- El polling de PaymentService actúa como respaldo automático (cada 2 min por 1 hora).

