-- ------------------------------------------------------------
-- Migración idempotente: estado 'refunded' para órdenes
-- (flujo de devoluciones / reembolsos desde el panel admin).
--
-- Uso:  psql -U postgres -d ecommerce -f migrations/20261021_add_order_refunded.sql
--
-- Idempotente: puede ejecutarse varias veces sin efectos.
-- ------------------------------------------------------------

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('draft', 'confirmed', 'pending_verification', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'));
