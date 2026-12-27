import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Crea la tabla comprobantes_contables: registro ligero de cada comprobante
 * que el ecommerce emite en Odoo por RPC (factura, cobro, ingreso de envío,
 * costo de ventas, nota de crédito y reversos). Odoo es el libro contable; la
 * tabla existe para idempotencia, auditoría y reintentos.
 *
 * El índice único usa COALESCE(payment_id, 0) porque payment_id es nullable
 * en los comprobantes que no nacen de un pago concreto (factura, COGS).
 */
export class CreateComprobantesContables1785950000000 implements MigrationInterface {
  name = 'CreateComprobantesContables1785950000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS comprobantes_contables (
        id           SERIAL PRIMARY KEY,
        order_id     INT NOT NULL,
        payment_id   INT,
        tipo         VARCHAR(40) NOT NULL,
        estado       VARCHAR(20) NOT NULL DEFAULT 'pendiente',
        monto        DECIMAL(12,2) NOT NULL DEFAULT 0,
        moneda       VARCHAR(3) NOT NULL DEFAULT 'CUP',
        odoo_model   VARCHAR(60),
        odoo_id      INT,
        odoo_ref     VARCHAR(200),
        payload      JSONB,
        intentos     INT NOT NULL DEFAULT 0,
        ultimo_error TEXT,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS ux_comprobantes_order_payment_tipo
        ON comprobantes_contables (order_id, COALESCE(payment_id, 0), tipo)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_comprobantes_order
        ON comprobantes_contables (order_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_comprobantes_estado
        ON comprobantes_contables (estado)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_comprobantes_estado`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_comprobantes_order`);
    await queryRunner.query(`DROP INDEX IF EXISTS ux_comprobantes_order_payment_tipo`);
    await queryRunner.query(`DROP TABLE IF EXISTS comprobantes_contables`);
  }
}
