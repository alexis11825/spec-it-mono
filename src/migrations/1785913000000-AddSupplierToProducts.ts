import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Agrega el proveedor principal de cada producto, tomado de Odoo
 * (`product.supplierinfo`). `supplier_name` se desnormaliza a propósito:
 * la analítica de order-service consulta Postgres por SQL y los proveedores
 * viven en Odoo, no en esta base.
 */
export class AddSupplierToProducts1785913000000 implements MigrationInterface {
  name = 'AddSupplierToProducts1785913000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE products
        ADD COLUMN IF NOT EXISTS supplier_id INTEGER,
        ADD COLUMN IF NOT EXISTS supplier_name VARCHAR(200)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_products_supplier_name
        ON products (supplier_name)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_products_supplier_name`);
    await queryRunner.query(`
      ALTER TABLE products
        DROP COLUMN IF EXISTS supplier_id,
        DROP COLUMN IF EXISTS supplier_name
    `);
  }
}
