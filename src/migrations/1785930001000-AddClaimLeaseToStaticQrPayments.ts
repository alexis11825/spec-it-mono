import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lease de la bandeja de conciliación del QR estático.
 *
 * `asignar()` reclamaba la fila leyendo su estado y guardándola después: dos
 * administradores (o dos pestañas) podían pasar el chequeo y completar dos
 * pagos distintos con la misma transacción de EnZona. Estas columnas permiten
 * un `UPDATE ... WHERE claimed_by IS NULL` atómico, con vencimiento para que
 * un proceso caído no bloquee la fila para siempre.
 */
export class AddClaimLeaseToStaticQrPayments1785930001000 implements MigrationInterface {
  name = 'AddClaimLeaseToStaticQrPayments1785930001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE static_qr_payments
        ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS claimed_by VARCHAR(64)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE static_qr_payments
        DROP COLUMN IF EXISTS claimed_by,
        DROP COLUMN IF EXISTS claimed_at
    `);
  }
}
