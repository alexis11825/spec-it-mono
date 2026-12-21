# Runbook: DLQ con mensajes

**Escenario:** La alerta `OutboxDeadLettered` se dispara o se detectan mensajes en la Dead Letter Queue del outbox o de inventario.

---

## 1. Identificar el alcance

```bash
# Outbox general (eventos de negocio)
yarn outbox:dlq

# DLQ de inventario (deducciones/reposiciones de stock en Odoo)
yarn outbox:dlq --inventory
```

```sql
-- Alternativa directa en BD
SELECT canal, COUNT(*) as total, MIN("creadoEn") as mas_antiguo, MAX("ultimoError") as ultimo_error
FROM outbox_mensaje WHERE "deadLettered" = true
GROUP BY canal ORDER BY total DESC;

-- DLQ de inventario
SELECT tipo, origen, COUNT(*), MIN(created_at)
FROM dlq_mensaje WHERE estado = 'pendiente'
GROUP BY tipo, origen;
```

## 2. Analizar antes de reprocesar

```sql
-- Ver el payload de un mensaje específico
SELECT id, canal, payload, intentos, "ultimoError", "creadoEn"
FROM outbox_mensaje WHERE id = '<UUID>';
```

**Regla crítica:** No reprocesar en bloque mensajes viejos de `payment.completed` o `order.paid` sin revisar. Un pago completado hace días podría volver a deducir stock si la orden ya fue procesada por otra vía.

## 3. Reprocesar un mensaje individual

```bash
# Siempre simular primero
yarn outbox:dlq --id <UUID> --dry-run

# Si el payload es correcto y la operación es segura
yarn outbox:dlq --id <UUID>
```

## 4. Reprocesar toda la DLQ

Solo cuando la causa raíz fue temporal (Redis caído, red intermitente) y ya está resuelta:

```bash
yarn outbox:dlq --all --dry-run   # revisar la lista
yarn outbox:dlq --all              # ejecutar
```

## 5. DLQ de inventario (dlq_mensaje)

```sql
-- Marcar un mensaje de inventario como resuelto (sin reprocesar)
UPDATE dlq_mensaje SET estado = 'resuelto'
WHERE id = <ID>;

-- Para odoo_stock_deduction pendientes: verificar que el stock
-- efectivamente no se dedujo antes de reintentar
SELECT * FROM inventory_items WHERE product_id = '<PRODUCT_ID>';
```

## 6. Causas comunes

| Causa | Solución |
|---|---|
| Redis caído durante > 25 s (5 intentos × 5 s) | Verificar contenedor Redis, reprocesar DLQ |
| Payload malformado (JSON inválido) | Bug en el productor — corregir código, descartar mensaje |
| Consumer group sin consumidores activos | Reiniciar el microservicio correspondiente |
| Odoo inaccesible (para DLQ de inventario) | Verificar instancia Odoo, luego reprocesar |

## 7. Verificación post-fix

```bash
yarn outbox:dlq
# Debe mostrar 0 mensajes en DLQ (o solo los intencionalmente ignorados)
```

