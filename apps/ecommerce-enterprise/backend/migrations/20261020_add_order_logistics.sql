-- ------------------------------------------------------------
-- Migra idempotente: logística de órdenes (tracking, mensajería,
-- costo de envío) + estados 'shipped'/'delivered'/'pending_verification'.
--
-- Uso:  psql -U postgres -d ecommerce -f migrations/20261020_add_order_logistics.sql
--
-- Idempotente: puede ejecutarse varias veces sin efectos.
-- ------------------------------------------------------------

-- Nuevas columnas (IF NOT EXISTS evita errores al re-ejecutar)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS currency         VARCHAR(3)     NOT NULL DEFAULT 'CUP';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_number  VARCHAR(100);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_url     VARCHAR(500);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS carrier          VARCHAR(100);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_cost    DECIMAL(10,2)  NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipped_at       TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at     TIMESTAMPTZ;

-- Columnas que el entity define pero que una BD vieja podría no tener
ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_code      VARCHAR(50);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_percent DECIMAL(5,2)   NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_amount  DECIMAL(12,2)  NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS free_shipping    BOOLEAN        NOT NULL DEFAULT false;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS subtotal         DECIMAL(12,2)  NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS version          INTEGER        NOT NULL DEFAULT 1;

-- Ampliar la restricción CHECK de status para incluir el ciclo de vida completo
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('draft', 'confirmed', 'pending_verification', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'));

-- Índice útil para consultas de logística / seguimiento
CREATE INDEX IF NOT EXISTS idx_orders_tracking ON orders (tracking_number);

-- Guía única: es la clave pública del seguimiento (varios NULL permitidos)
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_tracking_unique
  ON orders (tracking_number)
  WHERE tracking_number IS NOT NULL;

-- Secuencia para generar guías propias (SP-2026-000123) cuando no hay courier
CREATE SEQUENCE IF NOT EXISTS order_tracking_seq;
