# Runbook: Stock descuadrado

**Escenario:** El catálogo muestra "No disponible" para productos que sí tienen stock en Odoo, o el stock local difiere del stock en WH/Stock de Odoo.

---

## 1. Comparar stock local vs Odoo

```sql
-- Stock local del producto
SELECT pi.product_id, p.name, pi.stock_disponible, pi.stock_reservado,
       pi.stock_pendiente_odoo, pi.odoo_synced_at
FROM inventory_items pi
JOIN products p ON p.id = pi.product_id
WHERE p.name ILIKE '%<NOMBRE>%' OR p.id = '<PRODUCT_ID>';
```

```bash
# Stock en Odoo (vía script)
npx tsx scripts/verify-stock.ts --product-id <ODOO_PRODUCT_ID>
```

## 2. Forzar resincronización con Odoo

El cron de `OdooSyncService` corre cada 5 minutos automáticamente. Para forzarlo:

```bash
# Llamar al endpoint de health/readiness del inventory-service para verificar conexión Odoo
curl -s http://localhost:3004/health/readiness | jq .

# Si Odoo responde, esperar al siguiente ciclo de cron o reiniciar inventory-service
# para disparar sincronización inmediata al arrancar
```

## 3. Verificar stock_pendiente_odoo

`stock_pendiente_odoo` es un delta firmado:
- **Positivo:** venta deducida localmente que Odoo aún no refleja. Se restará al calcular `stock_disponible`.
- **Negativo:** reposición local (reembolso) que Odoo aún no refleja.

```sql
-- Productos con delta pendiente antiguo (> 1 hora)
SELECT pi.product_id, p.name, pi.stock_pendiente_odoo, pi.updated_at
FROM inventory_items pi
JOIN products p ON p.id = pi.product_id
WHERE ABS(pi.stock_pendiente_odoo) > 0
  AND pi.updated_at < NOW() - INTERVAL '1 hour'
ORDER BY pi.stock_pendiente_odoo DESC;
```

Si hay deltas antiguos, significa que el cron de deducción/reposición en Odoo falló y los mensajes pueden estar en la DLQ de inventario.

## 4. Verificar reservas huérfanas

```sql
-- Reservas de stock sin orden asociada activa
SELECT sr.id, sr.product_id, sr.quantity, sr.order_id, sr.status, sr.created_at
FROM stock_reservations sr
JOIN orders o ON o.id = sr.order_id
WHERE sr.status NOT IN ('consumado', 'liberado')
  AND o.status IN ('cancelled', 'refunded')
ORDER BY sr.created_at ASC;
```

Para liberar reservas huérfanas manualmente:

```sql
UPDATE stock_reservations SET status = 'liberado' WHERE id = '<RESERVATION_ID>';
UPDATE inventory_items SET stock_reservado = GREATEST(stock_reservado - <QTY>, 0)
WHERE product_id = '<PRODUCT_ID>';
```

## 5. Corregir discrepancia puntual

Si tras investigar se confirma que el stock local está mal y Odoo tiene el valor correcto:

```sql
-- Resetear stock local al valor de Odoo (usar con precaución)
UPDATE inventory_items
SET stock_disponible = <ODOO_QTY>, stock_pendiente_odoo = 0
WHERE product_id = '<PRODUCT_ID>';
```

## 6. Causas comunes

| Causa | Solución |
|---|---|
| `payment.completed` no llegó a inventory-service | Revisar outbox/DLQ, runbook de DLQ |
| Odoo caído durante deducción | Cron reintenta automáticamente; si va a DLQ, reprocesar |
| Producto tipo `service` en Odoo | Cambiar a `product` con `scripts/odoo-set-product-type.ts` |
| `location_id` incorrecto en consulta Odoo | Verificar `ODOO_LOCATION_NAME` en variables de entorno |
| Reserva no liberada tras cancelación | Bug en saga — liberar manualmente y revisar código |

