import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Crea la tabla funnel_events para el embudo de conversión del dashboard
 * administrativo (visitas → carrito → checkout → compra).
 */
export class CreateFunnelEvents1785741000000 implements MigrationInterface {
  name = 'CreateFunnelEvents1785741000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS funnel_events (
        id SERIAL PRIMARY KEY,
        event_type VARCHAR(20) NOT NULL,
        session_id VARCHAR(64),
        user_id INTEGER,
        path VARCHAR(300),
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_funnel_event_type_created ON funnel_events (event_type, created_at)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_funnel_event_type_created`);
    await queryRunner.query(`DROP TABLE IF EXISTS funnel_events`);
  }
}