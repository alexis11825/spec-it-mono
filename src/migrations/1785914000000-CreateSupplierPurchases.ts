import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Líneas de compra reales a proveedores, sincronizadas desde Odoo
 * (`purchase.order.line`). Se guardan por línea y se actualizan con
 * `odoo_line_id` como clave, para que un cambio de cantidad o la cancelación
 * de la orden se refleje sin duplicar filas.
 */
export class CreateSupplierPurchases1785914000000 implements MigrationInterface {
  name = 'CreateSupplierPurchases1785914000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS supplier_purchases (
        id              SERIAL PRIMARY KEY,
        odoo_line_id    INTEGER NOT NULL,
        supplier_id     INTEGER,
        supplier_name   VARCHAR(200),
        product_odoo_id INTEGER,
        product_name    VARCHAR(200),
        qty             NUMERIC(12, 2) NOT NULL DEFAULT 0,
        price_unit      NUMERIC(12, 2) NOT NULL DEFAULT 0,
        subtotal        NUMERIC(12, 2) NOT NULL DEFAULT 0,
        currency        VARCHAR(3) NOT NULL DEFAULT 'CUP',
        order_name      VARCHAR(64),
        state           VARCHAR(20),
        ordered_at      TIMESTAMPTZ,
        synced_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_supplier_purchases_line UNIQUE (odoo_line_id)
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_supplier_purchases_ordered
        ON supplier_purchases (ordered_at DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_supplier_purchases_supplier
        ON supplier_purchases (supplier_name)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_supplier_purchases_supplier`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_supplier_purchases_ordered`);
    await queryRunner.query(`DROP TABLE IF EXISTS supplier_purchases`);
  }
}
