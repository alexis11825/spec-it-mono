-- ============================================================
-- E-Commerce Enterprise — Script de creación de base de datos
-- PostgreSQL 15
-- ============================================================
-- Uso: psql -U postgres -f create-ecommerce-db.sql
-- ============================================================

-- Crear base de datos si no existe
SELECT 'CREATE DATABASE ecommerce'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'ecommerce')\gexec

-- Conectar a la BD
\c ecommerce

-- Crear extensiones necesarias
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- TABLAS
-- ============================================================

-- Usuarios (gateway)
CREATE TABLE IF NOT EXISTS users (
  id              SERIAL PRIMARY KEY,
  nombre          VARCHAR(100) NOT NULL,
  email           VARCHAR(255) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,
  refresh_token_hash VARCHAR(255),
  activo          BOOLEAN NOT NULL DEFAULT true,
  rol             VARCHAR(20) NOT NULL DEFAULT 'customer',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tokens revocados (gateway - blacklist)
CREATE TABLE IF NOT EXISTS revoked_tokens (
  id              SERIAL PRIMARY KEY,
  token           VARCHAR(500) NOT NULL,
  expires_at      TIMESTAMPTZ NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_token ON revoked_tokens (token);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON revoked_tokens (expires_at);

-- Productos (product-service)
CREATE TABLE IF NOT EXISTS products (
  id              SERIAL PRIMARY KEY,
  nombre          VARCHAR(200) NOT NULL,
  descripcion     TEXT NOT NULL,
  precio          DECIMAL(12,2) NOT NULL,
  stock           INTEGER NOT NULL DEFAULT 0,
  imagen          VARCHAR(500),
  categoria       VARCHAR(100),
  calificacion    DECIMAL(3,2),
  activo          BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_categoria ON products (categoria);
CREATE INDEX IF NOT EXISTS idx_products_activo ON products (activo);

-- Puntos de recogida (order-service)
CREATE TABLE IF NOT EXISTS pickup_locations (
  id              SERIAL PRIMARY KEY,
  nombre          VARCHAR(150) NOT NULL,
  direccion       VARCHAR(250) NOT NULL,
  municipio       VARCHAR(100) NOT NULL,
  provincia       VARCHAR(100) NOT NULL,
  activo          BOOLEAN NOT NULL DEFAULT true,
  horario         VARCHAR(150),
  telefono        VARCHAR(20),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pickup_locations_activo ON pickup_locations (activo);
CREATE INDEX IF NOT EXISTS idx_pickup_locations_provincia ON pickup_locations (provincia);

-- Órdenes (order-service)
CREATE TABLE IF NOT EXISTS orders (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER NOT NULL,
  total           DECIMAL(12,2) NOT NULL,
  currency        VARCHAR(3) NOT NULL DEFAULT 'CUP',
  status          VARCHAR(20) NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'confirmed', 'pending_verification', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded')),
  direccion_envio JSONB,
  tipo_envio      VARCHAR(20) NOT NULL DEFAULT 'domicilio'
                    CHECK (tipo_envio IN ('domicilio', 'recogida')),
  punto_recogida_id INTEGER REFERENCES pickup_locations(id),
  metodo_pago     VARCHAR(50),
  tracking_number VARCHAR(100),
  tracking_url    VARCHAR(500),
  carrier         VARCHAR(100),
  shipping_cost   DECIMAL(10,2) NOT NULL DEFAULT 0,
  shipped_at      TIMESTAMPTZ,
  delivered_at    TIMESTAMPTZ,
  notas           TEXT,
  coupon_code     VARCHAR(50),
  discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  free_shipping   BOOLEAN NOT NULL DEFAULT false,
  subtotal        DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  version         INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders (user_id);
-- Guía única (clave pública del seguimiento) y secuencia para guías propias
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_tracking_unique
  ON orders (tracking_number)
  WHERE tracking_number IS NOT NULL;
CREATE SEQUENCE IF NOT EXISTS order_tracking_seq;

-- Items de órdenes (order-service)
CREATE TABLE IF NOT EXISTS order_items (
  id              SERIAL PRIMARY KEY,
  order_id        INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id      INTEGER NOT NULL,
  nombre          VARCHAR(200) NOT NULL,
  price           DECIMAL(12,2) NOT NULL,
  quantity        INTEGER NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id);

-- Pagos (payment-service)
CREATE TABLE IF NOT EXISTS payments (
  id                      SERIAL PRIMARY KEY,
  order_id                INTEGER NOT NULL,
  amount                  DECIMAL(12,2) NOT NULL,
  currency                VARCHAR(3) NOT NULL DEFAULT 'CUP',
  method                  VARCHAR(50),
  status                  VARCHAR(20) NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('pending', 'completed', 'failed', 'refunded')),
  idempotency_key         VARCHAR(100) UNIQUE,
  enzona_transaction_id   VARCHAR(100),
  qr_code                TEXT,
  redirect_url            TEXT,
  metadata                JSONB,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status);
CREATE INDEX IF NOT EXISTS idx_payments_idempotency ON payments (idempotency_key);

-- Inventario (inventory-service)
CREATE TABLE IF NOT EXISTS inventory_items (
  id                  SERIAL PRIMARY KEY,
  product_id          INTEGER NOT NULL UNIQUE,
  stock_disponible    INTEGER NOT NULL DEFAULT 0,
  stock_reservado     INTEGER NOT NULL DEFAULT 0,
  stock_minimo        INTEGER NOT NULL DEFAULT 0,
  odoo_synced_at      TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inventory_product_id ON inventory_items (product_id);

-- ============================================================
-- FUNCIONES
-- ============================================================

-- Auto-actualizar updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Aplicar trigger a todas las tablas con updated_at
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT table_name FROM information_schema.columns
    WHERE column_name = 'updated_at' AND table_schema = 'public'
    GROUP BY table_name
  LOOP
    EXECUTE format(
      'CREATE TRIGGER set_updated_at
         BEFORE UPDATE ON %I
         FOR EACH ROW
         EXECUTE FUNCTION update_updated_at()',
      tbl
    );
  EXCEPTION WHEN others THEN
    -- Trigger ya existe
    NULL;
  END LOOP;
END;
$$;

-- Limpieza automática de tokens expirados
CREATE OR REPLACE FUNCTION clean_expired_tokens()
RETURNS void AS $$
BEGIN
  DELETE FROM revoked_tokens WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- DATOS INICIALES (se insertan solo si las tablas están vacías)
-- ============================================================

-- Admin y usuario demo (password: 123456 → SHA256)
INSERT INTO users (nombre, email, password_hash, rol, activo)
SELECT 'Administrador', 'admin@tienda.com',
       '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92',
       'admin', true
WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'admin@tienda.com');

INSERT INTO users (nombre, email, password_hash, rol, activo)
SELECT 'Usuario Demo', 'user@tienda.com',
       '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92',
       'customer', true
WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'user@tienda.com');

-- Productos de ejemplo
INSERT INTO products (nombre, descripcion, precio, stock, categoria, imagen, activo)
SELECT 'Café Cubano 100g', 'Café de altura tostado oscuro, aroma intenso. Origen: Sierra Maestra.',
       350, 200, 'alimentos', '/assets/cafe.jpg', true
WHERE NOT EXISTS (SELECT 1 FROM products WHERE nombre = 'Café Cubano 100g');

INSERT INTO products (nombre, descripcion, precio, stock, categoria, imagen, activo)
SELECT 'Ron Havana Club 7 Años', 'Ron añejo premium con notas de vainilla y caramelo.',
       2800, 50, 'bebidas', '/assets/ron.jpg', true
WHERE NOT EXISTS (SELECT 1 FROM products WHERE nombre = 'Ron Havana Club 7 Años');

INSERT INTO products (nombre, descripcion, precio, stock, categoria, imagen, activo)
SELECT 'Cigarros Cohiba Robustos', 'Caja de 25 cigarros premium. Hechos a mano en Pinar del Río.',
       15000, 15, 'tabaco', '/assets/cigarros.jpg', true
WHERE NOT EXISTS (SELECT 1 FROM products WHERE nombre = 'Cigarros Cohiba Robustos');

INSERT INTO products (nombre, descripcion, precio, stock, categoria, imagen, activo)
SELECT 'Miel de Mayabe 500ml', 'Miel pura de abejas. Producción artesanal.',
       450, 100, 'alimentos', '/assets/miel.jpg', true
WHERE NOT EXISTS (SELECT 1 FROM products WHERE nombre = 'Miel de Mayabe 500ml');

INSERT INTO products (nombre, descripcion, precio, stock, categoria, imagen, activo)
SELECT 'Camiseta Cuba Vintage', 'Algodón 100%, diseño retro con bandera cubana.',
       1200, 75, 'ropa', '/assets/camiseta.jpg', true
WHERE NOT EXISTS (SELECT 1 FROM products WHERE nombre = 'Camiseta Cuba Vintage');

INSERT INTO products (nombre, descripcion, precio, stock, categoria, imagen, activo)
SELECT 'Chocolate Baracoa 70%', 'Chocolate negro premium de cacao cubano.',
       280, 150, 'alimentos', '/assets/chocolate.jpg', true
WHERE NOT EXISTS (SELECT 1 FROM products WHERE nombre = 'Chocolate Baracoa 70%');

-- Puntos de recogida de ejemplo
INSERT INTO pickup_locations (nombre, direccion, municipio, provincia, activo, horario, telefono)
SELECT 'Tienda Central Habana', 'Calle Obra Pía No. 508, La Habana Vieja', 'La Habana Vieja', 'La Habana', true, 'Lun-Sáb 9:00-18:00', '78671234'
WHERE NOT EXISTS (SELECT 1 FROM pickup_locations WHERE nombre = 'Tienda Central Habana');

INSERT INTO pickup_locations (nombre, direccion, municipio, provincia, activo, horario, telefono)
SELECT 'Punto de Recogida Vedado', 'Calle 23 No. 512, Vedado', 'Plaza de la Revolución', 'La Habana', true, 'Lun-Vie 8:30-17:00', '78334567'
WHERE NOT EXISTS (SELECT 1 FROM pickup_locations WHERE nombre = 'Punto de Recogida Vedado');

INSERT INTO pickup_locations (nombre, direccion, municipio, provincia, activo, horario, telefono)
SELECT 'Sucursal Santiago', 'Calle Enramadas No. 301', 'Santiago de Cuba', 'Santiago de Cuba', true, 'Lun-Sáb 9:00-17:00', '22624567'
WHERE NOT EXISTS (SELECT 1 FROM pickup_locations WHERE nombre = 'Sucursal Santiago');

-- ============================================================
-- VERIFICACIÓN
-- ============================================================
\echo '✅ Base de datos ecommerce creada exitosamente'
SELECT 'users' AS tabla, COUNT(*) AS registros FROM users
UNION ALL SELECT 'products', COUNT(*) FROM products
UNION ALL SELECT 'orders', COUNT(*) FROM orders
UNION ALL SELECT 'payments', COUNT(*) FROM payments
UNION ALL SELECT 'inventory_items', COUNT(*) FROM inventory_items;
