-- =============================================================================
--  SEED-Q4-2026 · Esquema del dataset simulado
--  Informe comercial Q4 2026 (octubre = mes 1 flojo, noviembre = mes 2 recuperado)
--
--  Este script crea las 16 tablas que necesita el dataset, con las mismas
--  columnas y tipos que las entidades TypeORM del monorepo
--  (apps/ecommerce-enterprise/backend/...). No toca la base `ecommerce`.
--
--  Uso recomendado (base dedicada):
--    createdb -U postgres ecommerce_sim_q4_2026
--    psql -U postgres -d ecommerce_sim_q4_2026 -f 01_ddl.sql
--    psql -U postgres -d ecommerce_sim_q4_2026 -f 02_seed.sql
--    psql -U postgres -d ecommerce_sim_q4_2026 -f 03_verificacion.sql
--
--  ADVERTENCIA: reinicia (DROP ... CASCADE) las tablas del dataset.
--  Ejecutar SOLO sobre la base de simulación.
-- =============================================================================

SET client_min_messages = warning;

DROP TABLE IF EXISTS static_qr_payments CASCADE;
DROP TABLE IF EXISTS analytics_snapshots CASCADE;
DROP TABLE IF EXISTS stock_reservations CASCADE;
DROP TABLE IF EXISTS inventory_items CASCADE;
DROP TABLE IF EXISTS funnel_events CASCADE;
DROP TABLE IF EXISTS order_status_history CASCADE;
DROP TABLE IF EXISTS coupon_usages CASCADE;
DROP TABLE IF EXISTS payments CASCADE;
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS shipping_localidades CASCADE;
DROP TABLE IF EXISTS shipping_zones CASCADE;
DROP TABLE IF EXISTS pickup_locations CASCADE;
DROP TABLE IF EXISTS coupons CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- ── users ────────────────────────────────────────────────────────────────────
CREATE TABLE users (
  id                         SERIAL PRIMARY KEY,
  nombre                     VARCHAR(100) NOT NULL,
  apellido                   VARCHAR(100),
  telefono                   VARCHAR(30),
  avatar                     VARCHAR(500),
  direcciones                JSONB,
  moneda_preferida           VARCHAR(10),
  idioma_preferido           VARCHAR(10),
  notificaciones_email       BOOLEAN DEFAULT true,
  notificaciones_ordenes     BOOLEAN DEFAULT true,
  email                      VARCHAR(255) NOT NULL UNIQUE,
  password_hash              VARCHAR(255) NOT NULL,
  refresh_token_hash         TEXT,
  activo                     BOOLEAN DEFAULT true,
  email_verificado           BOOLEAN DEFAULT false,
  activation_token           VARCHAR(255) UNIQUE,
  activation_token_expires_at TIMESTAMPTZ,
  reset_token                VARCHAR(255) UNIQUE,
  reset_token_expires_at     TIMESTAMPTZ,
  rol                        VARCHAR(20) DEFAULT 'usuario',
  mfa_enabled                BOOLEAN DEFAULT false,
  totp_secret                VARCHAR(255),
  created_at                 TIMESTAMPTZ DEFAULT NOW(),
  updated_at                 TIMESTAMPTZ DEFAULT NOW(),
  version                    INTEGER DEFAULT 1,
  segmento                   VARCHAR(30),
  notas                      TEXT
);

-- ── products ─────────────────────────────────────────────────────────────────
CREATE TABLE products (
  id               SERIAL PRIMARY KEY,
  odoo_id          INT UNIQUE,
  codigo           VARCHAR(64),
  nombre           VARCHAR(200) NOT NULL,
  descripcion      TEXT NOT NULL,
  precio           DECIMAL(12,2) NOT NULL,
  cost_price       DECIMAL(12,2) DEFAULT 0,
  currency         VARCHAR(3) DEFAULT 'CUP',
  stock            INTEGER DEFAULT 0,
  imagen           TEXT,
  especificaciones JSONB,
  imagenes         TEXT,
  categoria        VARCHAR(100),
  etiqueta         VARCHAR(20),
  calificacion     DECIMAL(3,2),
  activo           BOOLEAN DEFAULT true,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW(),
  version          INTEGER DEFAULT 1
);
CREATE INDEX idx_products_categoria ON products(categoria);

-- ── shipping_zones / shipping_localidades / pickup_locations ────────────────
CREATE TABLE shipping_zones (
  id                SERIAL PRIMARY KEY,
  nombre            VARCHAR(100) NOT NULL,
  provincias        TEXT DEFAULT '',
  tarifa_fija       DECIMAL(12,2) DEFAULT 0,
  envio_gratis_desde DECIMAL(12,2),
  tarifa_por_kg     DECIMAL(12,2),
  metodos_envio     TEXT DEFAULT '',
  activo            BOOLEAN DEFAULT true,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE shipping_localidades (
  id          SERIAL PRIMARY KEY,
  provincia   VARCHAR(100) NOT NULL,
  municipio   VARCHAR(100) NOT NULL,
  nombre      VARCHAR(100) NOT NULL,
  tarifa_fija DECIMAL(12,2) NOT NULL,
  activo      BOOLEAN DEFAULT true,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE pickup_locations (
  id         SERIAL PRIMARY KEY,
  nombre     VARCHAR(150) NOT NULL,
  direccion  VARCHAR(250) NOT NULL,
  municipio  VARCHAR(100) NOT NULL,
  provincia  VARCHAR(100) NOT NULL,
  activo     BOOLEAN DEFAULT true,
  horario    VARCHAR(150),
  telefono   VARCHAR(20),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── coupons / coupon_usages ──────────────────────────────────────────────────
CREATE TABLE coupons (
  id               SERIAL PRIMARY KEY,
  code             VARCHAR(50) NOT NULL UNIQUE,
  discount_percent DECIMAL(5,2) NOT NULL,
  description      TEXT,
  active           BOOLEAN DEFAULT true,
  usage_limit      INT,
  used_count       INTEGER DEFAULT 0,
  valid_from       TIMESTAMPTZ,
  valid_until      TIMESTAMPTZ,
  min_order_amount DECIMAL(12,2) DEFAULT 0,
  free_shipping    BOOLEAN DEFAULT false,
  per_user_limit   INTEGER DEFAULT 1,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);

-- ── orders / order_items ─────────────────────────────────────────────────────
CREATE TABLE orders (
  id               SERIAL PRIMARY KEY,
  user_id          INT NOT NULL,
  total            DECIMAL(12,2) NOT NULL,
  currency         VARCHAR(3) DEFAULT 'CUP',
  status           VARCHAR(20) DEFAULT 'draft',
  direccion_envio  JSONB,
  tipo_envio       VARCHAR(20) DEFAULT 'domicilio',
  punto_recogida_id INT,
  metodo_pago      VARCHAR(50),
  tracking_number  VARCHAR(100),
  tracking_url     VARCHAR(500),
  carrier          VARCHAR(100),
  shipping_cost    DECIMAL(10,2) DEFAULT 0,
  shipped_at       TIMESTAMPTZ,
  delivered_at     TIMESTAMPTZ,
  notas            TEXT,
  coupon_code      VARCHAR(50),
  discount_percent DECIMAL(5,2) DEFAULT 0,
  discount_amount  DECIMAL(12,2) DEFAULT 0,
  free_shipping    BOOLEAN DEFAULT false,
  subtotal         DECIMAL(12,2) DEFAULT 0,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW(),
  version          INTEGER DEFAULT 1
);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_created_at ON orders(created_at);

CREATE TABLE order_items (
  id         SERIAL PRIMARY KEY,
  order_id   INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INT NOT NULL,
  nombre     VARCHAR(200),
  price      DECIMAL(12,2) NOT NULL,
  currency   VARCHAR(3) DEFAULT 'CUP',
  quantity   INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_order_items_order_id ON order_items(order_id);

CREATE TABLE coupon_usages (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL,
  coupon_id  INT NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  order_id   INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── payments ─────────────────────────────────────────────────────────────────
CREATE TABLE payments (
  id                    SERIAL PRIMARY KEY,
  order_id              INT NOT NULL,
  user_id               INT,
  amount                DECIMAL(12,2) NOT NULL,
  currency              VARCHAR(3) DEFAULT 'CUP',
  method                VARCHAR(50),
  status                VARCHAR(20) DEFAULT 'pending',
  idempotency_key       VARCHAR(100) UNIQUE,
  enzona_transaction_id VARCHAR(100),
  qr_code               TEXT,
  redirect_url          TEXT,
  metadata              JSONB,
  sender_phone          VARCHAR(20),
  verification_reference VARCHAR(100),
  verified_by           VARCHAR(100),
  verified_at           TIMESTAMPTZ,
  webhook_received_at   TIMESTAMPTZ,
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW(),
  version               INTEGER DEFAULT 1
);
CREATE INDEX idx_payments_order_id ON payments(order_id);
CREATE INDEX idx_payments_status ON payments(status);

-- ── order_status_history ─────────────────────────────────────────────────────
CREATE TABLE order_status_history (
  id          SERIAL PRIMARY KEY,
  order_id    INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status VARCHAR(30) NOT NULL,
  to_status   VARCHAR(30) NOT NULL,
  user_id     INT,
  user_name   VARCHAR(200),
  timestamp   TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_status_history_order ON order_status_history(order_id);

-- ── funnel_events ────────────────────────────────────────────────────────────
CREATE TABLE funnel_events (
  id         SERIAL PRIMARY KEY,
  event_type VARCHAR(20) NOT NULL,
  session_id VARCHAR(64),
  user_id    INT,
  path       VARCHAR(300),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_funnel_event_type_created ON funnel_events(event_type, created_at);

-- ── inventory_items / stock_reservations ─────────────────────────────────────
CREATE TABLE inventory_items (
  id               SERIAL PRIMARY KEY,
  product_id       INT NOT NULL UNIQUE,
  stock_disponible INTEGER DEFAULT 0,
  stock_reservado  INTEGER DEFAULT 0,
  stock_minimo     INTEGER DEFAULT 0,
  odoo_synced_at   TIMESTAMPTZ,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW(),
  version          INTEGER DEFAULT 1
);

CREATE TABLE stock_reservations (
  id         SERIAL PRIMARY KEY,
  order_id   INT NOT NULL,
  product_id INT NOT NULL,
  quantity   INTEGER NOT NULL,
  status     VARCHAR(20) DEFAULT 'reserved',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  version    INTEGER DEFAULT 1
);

-- ── analytics_snapshots ──────────────────────────────────────────────────────
CREATE TABLE analytics_snapshots (
  id         SERIAL PRIMARY KEY,
  etiqueta   VARCHAR(120),
  dias       INT NOT NULL,
  desde      DATE NOT NULL,
  hasta      DATE NOT NULL,
  kpis       JSONB DEFAULT '{}',
  "creadoPor" VARCHAR(120),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── static_qr_payments ───────────────────────────────────────────────────────
CREATE TABLE static_qr_payments (
  id                    SERIAL PRIMARY KEY,
  enzona_transaction_id VARCHAR(100) NOT NULL UNIQUE,
  vendor_identity_code  VARCHAR(100),
  merchant_op_id        VARCHAR(100),
  amount                DECIMAL(12,2),
  currency              VARCHAR(3) DEFAULT 'CUP',
  status                VARCHAR(20) DEFAULT 'unassigned',
  payment_id            INT,
  order_id              INT,
  raw_payload           JSONB,
  received_at           TIMESTAMPTZ NOT NULL,
  assigned_at           TIMESTAMPTZ,
  assigned_by           VARCHAR(100),
  notes                 TEXT,
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_static_qr_payments_status ON static_qr_payments(status);
