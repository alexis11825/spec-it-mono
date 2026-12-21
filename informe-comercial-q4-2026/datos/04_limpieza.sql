-- =============================================================================
--  SEED-Q4-2026 · Limpieza
--  Elimina la base de simulación completa. No toca la base `ecommerce`.
--
--  Uso:  psql -U postgres -c "DROP DATABASE IF EXISTS ecommerce_sim_q4_2026;"
--  (este script se ejecuta conectado a OTRA base, normalmente `postgres`)
-- =============================================================================

DROP DATABASE IF EXISTS ecommerce_sim_q4_2026;
