-- ------------------------------------------------------------
-- Tabla de reseñas (reviews)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS resenas (
  id              SERIAL PRIMARY KEY,
  product_id      INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  usuario_id      INTEGER NOT NULL,
  nombre_usuario  VARCHAR(100) NOT NULL,
  calificacion    SMALLINT NOT NULL CHECK (calificacion >= 1 AND calificacion <= 5),
  comentario      TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_resenas_product_id ON resenas (product_id);
