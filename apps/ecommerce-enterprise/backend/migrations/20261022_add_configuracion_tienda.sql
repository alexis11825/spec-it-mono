-- ------------------------------------------------------------
-- Migración inicial: Tabla configuracion_tienda
-- Configuración global de la tienda (datos de marca, impuestos,
-- costos de envío por provincia, métodos de pago activos).
--
-- Idempotente: usa IF NOT EXISTS.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS configuracion_tienda (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  logo_url VARCHAR(255),
  moneda_predeterminada VARCHAR(3) NOT NULL DEFAULT 'CUP',
  impuesto_default DECIMAL(5,2) NOT NULL DEFAULT 0,
  provincias_con_impuesto TEXT[] NOT NULL DEFAULT '{}',
  costos_envio_por_provincia JSONB NOT NULL DEFAULT '{}',
  metodos_pago_activos TEXT[] NOT NULL DEFAULT '{}',
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  version INTEGER NOT NULL DEFAULT 1
);

-- Índice para consultas por activo
CREATE INDEX IF NOT EXISTS idx_configuracion_tienda_activo ON configuracion_tienda (activo);

-- Fila por defecto con valores iniciales
INSERT INTO configuracion_tienda (nombre, logo_url, moneda_predeterminada, impuesto_default, metodos_pago_activos, activo)
SELECT 'Tienda EnZona', NULL, 'CUP', 0, '{}', true
WHERE NOT EXISTS (SELECT 1 FROM configuracion_tienda);