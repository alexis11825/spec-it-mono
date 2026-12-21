import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bandeja de pagos del QR estático del comercio.
 *
 * El QR estático no lleva `order_id` por venta: cuando el webhook llega con un
 * monto que no coincide de forma inequívoca con una orden pendiente, el pago se
 * guarda aquí (`unassigned`) para que un administrador lo asigne o lo ignore.
 */
export class CreateStaticQrPayments1785911000000 implements MigrationInterface {
  name = 'CreateStaticQrPayments1785911000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS static_qr_payments (
        id                    SERIAL PRIMARY KEY,
        enzona_transaction_id VARCHAR(100) NOT NULL,
        vendor_identity_code  VARCHAR(100),
        merchant_op_id        VARCHAR(100),
        amount                DECIMAL(12,2),
        currency              VARCHAR(3) NOT NULL DEFAULT 'CUP',
        status                VARCHAR(20) NOT NULL DEFAULT 'unassigned',
        payment_id            INTEGER,
        order_id              INTEGER,
        raw_payload           JSONB,
        received_at           TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        assigned_at           TIMESTAMP WITH TIME ZONE,
        assigned_by           VARCHAR(100),
        notes                 TEXT,
        created_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_static_qr_payments_transaction UNIQUE (enzona_transaction_id)
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_static_qr_payments_status ON static_qr_payments(status)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_static_qr_payments_amount ON static_qr_payments(amount)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_static_qr_payments_received_at ON static_qr_payments(received_at)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_static_qr_payments_received_at`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_static_qr_payments_amount`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_static_qr_payments_status`);
    await queryRunner.query(`DROP TABLE IF EXISTS static_qr_payments`);
  }
}
