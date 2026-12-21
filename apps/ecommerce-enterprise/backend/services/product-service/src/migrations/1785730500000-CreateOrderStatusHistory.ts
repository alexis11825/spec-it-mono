import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Crea la tabla order_status_history.
 *
 * Registra cada transición de estado de una orden con fecha y responsable,
 * de modo que el panel administrativo pueda mostrar el historial completo
 * (quién cambió qué y cuándo) exigido por el módulo de pedidos.
 */
export class CreateOrderStatusHistory1785730500000 implements MigrationInterface {
  name = 'CreateOrderStatusHistory1785730500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS order_status_history (
        id SERIAL PRIMARY KEY,
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        from_status VARCHAR(30) NOT NULL,
        to_status VARCHAR(30) NOT NULL,
        user_id INTEGER,
        user_name VARCHAR(200),
        timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_status_history_order ON order_status_history (order_id)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_status_history_timestamp ON order_status_history (timestamp)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_status_history_timestamp`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_status_history_order`);
    await queryRunner.query(`DROP TABLE IF EXISTS order_status_history`);
  }
}
