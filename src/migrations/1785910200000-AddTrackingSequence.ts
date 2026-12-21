import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Secuencia e índice único para las guías propias del seguimiento.
 *
 * `tracking_url` ya la crea `AddTrackingUrlToOrders1785910000000`; aquí se
 * repite con IF NOT EXISTS para que esta migración sea autosuficiente.
 *
 * 1. `order_tracking_seq`: order-service genera `SP-2026-000123` cuando el
 *    admin no tiene una guía real de mensajería. La secuencia evita colisiones
 *    sin bloquear la tabla.
 * 2. Índice único sobre `tracking_number`: la guía es la clave pública de
 *    consulta del seguimiento. PostgreSQL permite varios NULL, así que las
 *    órdenes sin enviar no se ven afectadas.
 */
export class AddTrackingSequence1785910200000 implements MigrationInterface {
  name = 'AddTrackingSequence1785910200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE orders
        ADD COLUMN IF NOT EXISTS tracking_url VARCHAR(500)
    `);

    await queryRunner.query('CREATE SEQUENCE IF NOT EXISTS order_tracking_seq');

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_tracking_unique
        ON orders (tracking_number)
        WHERE tracking_number IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS idx_orders_tracking_unique');
    await queryRunner.query('DROP SEQUENCE IF EXISTS order_tracking_seq');
  }
}
