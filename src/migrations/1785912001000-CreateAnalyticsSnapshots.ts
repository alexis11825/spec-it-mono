import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Crea la tabla de snapshots de KPIs del panel de Análisis. Un snapshot es
 * una "foto" de los indicadores en un instante, para comparar el estado
 * actual contra una referencia guardada.
 */
export class CreateAnalyticsSnapshots1785912001000 implements MigrationInterface {
  name = 'CreateAnalyticsSnapshots1785912001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS analytics_snapshots (
        id          SERIAL PRIMARY KEY,
        etiqueta    VARCHAR(120),
        dias        INTEGER NOT NULL,
        desde       DATE NOT NULL,
        hasta       DATE NOT NULL,
        kpis        JSONB NOT NULL DEFAULT '{}'::jsonb,
        "creadoPor" VARCHAR(120),
        created_at  TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_analytics_snapshots_creado
        ON analytics_snapshots (created_at DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_analytics_snapshots_creado`);
    await queryRunner.query(`DROP TABLE IF EXISTS analytics_snapshots`);
  }
}
