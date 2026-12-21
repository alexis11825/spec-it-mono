import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Agrega la columna de URL de rastreo del envío a la tabla orders.
 *
 * El frontend (detalle de la orden, tanto cliente como admin) ya renderiza
 * `trackingUrl` cuando existe el enlace público de la mensajería; la entidad
 * Order también la declara. Esta migración materializa la columna.
 */
export class AddTrackingUrlToOrders1785910000000 implements MigrationInterface {
  name = 'AddTrackingUrlToOrders1785910000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE orders
        ADD COLUMN IF NOT EXISTS tracking_url VARCHAR(500)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE orders
        DROP COLUMN IF EXISTS tracking_url
    `);
  }
}
