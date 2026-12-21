import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Idempotencia del alta de órdenes.
 *
 * El checkout envía el header `x-idempotency-key`; una recarga o un doble
 * submit con la misma clave debe devolver la orden existente en vez de crear
 * otra (y, por tanto, otro pago). La unicidad es por usuario: la clave es un
 * hash del contenido de la compra, no un identificador global.
 */
export class AddOrderIdempotencyKey1785930000000 implements MigrationInterface {
  name = 'AddOrderIdempotencyKey1785930000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE orders
        ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(100)
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS ux_orders_user_idempotency
        ON orders (user_id, idempotency_key)
        WHERE idempotency_key IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS ux_orders_user_idempotency`);
    await queryRunner.query(`
      ALTER TABLE orders
        DROP COLUMN IF EXISTS idempotency_key
    `);
  }
}
