import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Agrega las columnas de logística a la tabla orders.
 *
 * La entidad Order ya declaraba tracking_number, carrier, shipping_cost,
 * shipped_at y delivered_at, pero nunca se creó la migración que las
 * materializara en la BD. Al no existir, cualquier SELECT de TypeORM sobre
 * la entidad fallaba (column "tracking_number" does not exist) y el listado
 * de órdenes / estadísticas devolvían 500.
 */
export class AddOrdersLogisticsColumns1785730400000 implements MigrationInterface {
  name = 'AddOrdersLogisticsColumns1785730400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE orders
        ADD COLUMN IF NOT EXISTS tracking_number VARCHAR(100),
        ADD COLUMN IF NOT EXISTS carrier VARCHAR(100),
        ADD COLUMN IF NOT EXISTS shipping_cost DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMP WITH TIME ZONE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE orders
        DROP COLUMN IF EXISTS tracking_number,
        DROP COLUMN IF EXISTS carrier,
        DROP COLUMN IF EXISTS shipping_cost,
        DROP COLUMN IF EXISTS shipped_at,
        DROP COLUMN IF EXISTS delivered_at
    `);
  }
}
