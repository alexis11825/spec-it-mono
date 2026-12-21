import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Agrega el campo de coste unitario (cost_price) a products para poder
 * calcular margen bruto en el panel de Análisis. Se sincroniza desde Odoo
 * (standard_price). Por defecto 0: un producto sin coste se marca como
 * "sin coste" y queda excluido de los totales de margen.
 */
export class AddProductCostPrice1785912000000 implements MigrationInterface {
  name = 'AddProductCostPrice1785912000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE products
        ADD COLUMN IF NOT EXISTS cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE products
        DROP COLUMN IF EXISTS cost_price
    `);
  }
}
