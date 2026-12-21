-- =============================================================================
--  SEED-Q4-2026 · Verificación de KPIs
--  Recalcula con SQL los indicadores del informe y los compara con
--  kpis_q4_2026.json (generado por generate_seed.py).
--
--  Uso:  psql -U postgres -d ecommerce_sim_q4_2026 -f 03_verificacion.sql
-- =============================================================================

\echo '== Volumen cargado =='
SELECT 'users' AS tabla, COUNT(*) FROM users
UNION ALL SELECT 'products', COUNT(*) FROM products
UNION ALL SELECT 'orders', COUNT(*) FROM orders
UNION ALL SELECT 'order_items', COUNT(*) FROM order_items
UNION ALL SELECT 'payments', COUNT(*) FROM payments
UNION ALL SELECT 'coupons', COUNT(*) FROM coupons
UNION ALL SELECT 'coupon_usages', COUNT(*) FROM coupon_usages
UNION ALL SELECT 'order_status_history', COUNT(*) FROM order_status_history
UNION ALL SELECT 'funnel_events', COUNT(*) FROM funnel_events
UNION ALL SELECT 'inventory_items', COUNT(*) FROM inventory_items
UNION ALL SELECT 'stock_reservations', COUNT(*) FROM stock_reservations
UNION ALL SELECT 'analytics_snapshots', COUNT(*) FROM analytics_snapshots
UNION ALL SELECT 'static_qr_payments', COUNT(*) FROM static_qr_payments
UNION ALL SELECT 'shipping_zones', COUNT(*) FROM shipping_zones
UNION ALL SELECT 'shipping_localidades', COUNT(*) FROM shipping_localidades
UNION ALL SELECT 'pickup_locations', COUNT(*) FROM pickup_locations
ORDER BY 1;

\echo ''
\echo '== KPIs por mes (octubre vs noviembre) =='
WITH base AS (
  SELECT o.*,
         to_char(o.created_at, 'YYYY-MM') AS mes
  FROM orders o
  WHERE o.created_at >= '2026-10-01' AND o.created_at < '2026-12-01'
)
SELECT b.mes,
       COUNT(*)                                                        AS pedidos_total,
       COUNT(*) FILTER (WHERE status <> 'cancelled')                    AS pedidos_validos,
       ROUND(100.0 * COUNT(*) FILTER (WHERE status <> 'cancelled') / COUNT(*), 1) AS tasa_validos_pct,
       ROUND(COALESCE(SUM(total) FILTER (WHERE status <> 'cancelled'), 0), 2)      AS ingresos,
       ROUND(COALESCE(SUM(total) FILTER (WHERE status <> 'cancelled'), 0)
             / NULLIF(COUNT(*) FILTER (WHERE status <> 'cancelled'), 0), 2)        AS ticket_valido,
       ROUND(AVG(total) FILTER (WHERE status IN ('paid','shipped','delivered','refunded')), 2) AS ticket_medio,
       COUNT(*) FILTER (WHERE status = 'cancelled')                     AS cancelados,
       ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'cancelled') / COUNT(*), 1)   AS tasa_cancelacion_pct,
       COUNT(*) FILTER (WHERE status = 'refunded')                      AS reembolsados,
       ROUND(COALESCE(SUM(discount_amount), 0), 2)                      AS descuentos,
       ROUND(COALESCE(SUM(shipping_cost), 0), 2)                        AS envio
FROM base b
GROUP BY b.mes ORDER BY b.mes;

\echo ''
\echo '== Unidades vendidas, coste y margen (margen sobre mercancia) =='
WITH v AS (
  SELECT o.id, to_char(o.created_at, 'YYYY-MM') AS mes, o.discount_amount
  FROM orders o
  WHERE o.created_at >= '2026-10-01' AND o.created_at < '2026-12-01' AND o.status <> 'cancelled'
), li AS (
  SELECT oi.order_id,
         SUM(oi.price * oi.quantity)            AS ingreso,
         SUM(p.cost_price * oi.quantity)        AS coste,
         SUM(oi.quantity)                       AS unidades
  FROM order_items oi JOIN products p ON p.id = oi.product_id
  GROUP BY oi.order_id
), agg AS (
  SELECT v.mes,
         SUM(li.unidades)          AS unidades,
         SUM(li.ingreso)           AS ingreso_mercancia,
         SUM(v.discount_amount)    AS descuentos,
         SUM(li.coste)             AS coste
  FROM v JOIN li ON li.order_id = v.id
  GROUP BY v.mes
)
SELECT mes, unidades,
       ROUND(ingreso_mercancia, 2)                                AS ingreso_mercancia,
       ROUND(descuentos, 2)                                       AS descuentos,
       ROUND(ingreso_mercancia - descuentos, 2)                   AS base_margen,
       ROUND(coste, 2)                                            AS coste,
       ROUND(ingreso_mercancia - descuentos - coste, 2)           AS margen,
       ROUND(100.0 * (ingreso_mercancia - descuentos - coste)
             / NULLIF(ingreso_mercancia - descuentos, 0), 1)      AS margen_pct
FROM agg ORDER BY mes;

\echo ''
\echo '== Pagos por mes =='
SELECT to_char(created_at, 'YYYY-MM') AS mes,
       COUNT(*)                                                  AS intentos,
       COUNT(*) FILTER (WHERE status = 'completed')               AS completados,
       COUNT(*) FILTER (WHERE status = 'failed')                  AS fallidos,
       COUNT(*) FILTER (WHERE status = 'refunded')                AS reembolsados,
       COUNT(*) FILTER (WHERE status = 'pending_verification')    AS pendientes_verificacion,
       ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'completed') / COUNT(*), 1) AS exito_pct,
       ROUND(COALESCE(SUM(amount) FILTER (WHERE status = 'completed'), 0), 2)    AS monto_completado,
       ROUND(COALESCE(SUM(amount) FILTER (WHERE status = 'failed'), 0), 2)       AS monto_fallido,
       ROUND(COALESCE(SUM(amount) FILTER (WHERE status = 'refunded'), 0), 2)     AS monto_reembolsado,
       ROUND(percentile_cont(0.5) WITHIN GROUP (
         ORDER BY EXTRACT(EPOCH FROM (webhook_received_at - created_at)) / 60)::numeric, 1) AS confirmacion_mediana_min,
       ROUND((percentile_cont(0.5) WITHIN GROUP (
         ORDER BY (metadata->>'refund_days')::numeric))::numeric, 1)             AS reembolso_mediana_dias
FROM payments
WHERE created_at >= '2026-10-01' AND created_at < '2026-12-01'
GROUP BY 1 ORDER BY 1;

\echo ''
\echo '== Pedidos cobrados sin registro de pago (descuadre de conciliación) =='
SELECT to_char(o.created_at, 'YYYY-MM') AS mes, COUNT(*) AS pedidos_sin_pago
FROM orders o
WHERE o.created_at >= '2026-10-01' AND o.created_at < '2026-12-01'
  AND o.status IN ('paid','shipped','delivered')
  AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id)
GROUP BY 1 ORDER BY 1;

\echo ''
\echo '== Embudo de conversión =='
SELECT to_char(created_at, 'YYYY-MM') AS mes,
       COUNT(*) FILTER (WHERE event_type = 'visit')    AS visitas,
       COUNT(*) FILTER (WHERE event_type = 'cart')     AS carrito,
       COUNT(*) FILTER (WHERE event_type = 'checkout') AS checkout,
       COUNT(*) FILTER (WHERE event_type = 'purchase') AS compra,
       ROUND(100.0 * COUNT(*) FILTER (WHERE event_type = 'purchase')
             / NULLIF(COUNT(*) FILTER (WHERE event_type = 'visit'), 0), 2) AS conversion_pct
FROM funnel_events
GROUP BY 1 ORDER BY 1;

\echo ''
\echo '== Mix por categoría =='
SELECT to_char(o.created_at, 'YYYY-MM') AS mes, p.categoria,
       SUM(oi.quantity) AS unidades,
       ROUND(SUM(oi.price * oi.quantity), 2) AS ingresos,
       COUNT(DISTINCT o.id) AS pedidos
FROM order_items oi
JOIN orders o ON o.id = oi.order_id AND o.status <> 'cancelled'
JOIN products p ON p.id = oi.product_id
WHERE o.created_at >= '2026-10-01' AND o.created_at < '2026-12-01'
GROUP BY 1, 2 ORDER BY 1, ingresos DESC;

\echo ''
\echo '== Top 8 productos (noviembre) =='
SELECT p.nombre, SUM(oi.quantity) AS unidades, ROUND(SUM(oi.price * oi.quantity), 2) AS ingresos
FROM order_items oi
JOIN orders o ON o.id = oi.order_id AND o.status <> 'cancelled'
JOIN products p ON p.id = oi.product_id
WHERE o.created_at >= '2026-11-01' AND o.created_at < '2026-12-01'
GROUP BY 1 ORDER BY ingresos DESC LIMIT 8;

\echo ''
\echo '== Motivos de cancelación =='
SELECT to_char(created_at, 'YYYY-MM') AS mes, notas, COUNT(*) AS pedidos
FROM orders WHERE status = 'cancelled' AND created_at >= '2026-10-01'
GROUP BY 1, 2 ORDER BY 1, 3 DESC;

\echo ''
\echo '== Stock al cierre de noviembre =='
SELECT COUNT(*) FILTER (WHERE stock_disponible = 0)                    AS agotados,
       COUNT(*) FILTER (WHERE stock_disponible > 0 AND stock_disponible <= stock_minimo) AS bajo_minimo,
       SUM(stock_disponible)                                          AS unidades_disponibles,
       SUM(stock_reservado)                                           AS unidades_reservadas
FROM inventory_items;

\echo ''
\echo '== Envíos y entregas =='
SELECT to_char(created_at, 'YYYY-MM') AS mes,
       COUNT(*) FILTER (WHERE tipo_envio = 'punto_recogida')     AS recogida,
       COUNT(*) FILTER (WHERE shipped_at IS NOT NULL)            AS enviados,
       COUNT(*) FILTER (WHERE status = 'delivered')              AS entregados,
       COUNT(*) FILTER (WHERE tracking_number IS NOT NULL
                          AND status IN ('shipped','delivered')) AS con_guia,
       ROUND(percentile_cont(0.5) WITHIN GROUP (
         ORDER BY EXTRACT(EPOCH FROM (delivered_at - created_at)) / 86400)::numeric, 2) AS dias_mediana,
       ROUND(100.0 * COUNT(*) FILTER (
         WHERE delivered_at IS NOT NULL
           AND EXTRACT(EPOCH FROM (delivered_at - created_at)) / 86400 <= 7)
         / NULLIF(COUNT(*) FILTER (WHERE delivered_at IS NOT NULL), 0), 1) AS a_tiempo_pct
FROM orders
WHERE created_at >= '2026-10-01' AND created_at < '2026-12-01'
GROUP BY 1 ORDER BY 1;

\echo ''
\echo '== Cupones usados =='
SELECT to_char(cu.created_at, 'YYYY-MM') AS mes, c.code, COUNT(*) AS usos
FROM coupon_usages cu JOIN coupons c ON c.id = cu.coupon_id
GROUP BY 1, 2 ORDER BY 1, 3 DESC;

\echo ''
\echo '== Clientes del mes =='
WITH b AS (
  SELECT DISTINCT user_id FROM orders
  WHERE created_at >= '2026-10-01' AND created_at < '2026-12-01' AND status <> 'cancelled'
)
SELECT to_char(o.created_at, 'YYYY-MM') AS mes,
       COUNT(DISTINCT o.user_id) FILTER (WHERE o.status <> 'cancelled') AS compradores
FROM orders o
WHERE o.created_at >= '2026-10-01' AND o.created_at < '2026-12-01'
GROUP BY 1 ORDER BY 1;

\echo ''
\echo '== Snapshots de cierre =='
SELECT etiqueta, desde, hasta, kpis FROM analytics_snapshots ORDER BY id;
