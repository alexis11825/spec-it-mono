import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMfaColumnsAndPaymentUserId1785730000000 implements MigrationInterface {
  name = 'AddMfaColumnsAndPaymentUserId1785730000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // users: mfa_enabled
    await queryRunner.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT false
    `);

    // users: totp_secret
    await queryRunner.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS totp_secret VARCHAR(255)
    `);

    // users: email_verificado
    await queryRunner.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS email_verificado BOOLEAN NOT NULL DEFAULT false
    `);

    // users: activation_token
    await queryRunner.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS activation_token VARCHAR(255)
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_users_activation_token ON users(activation_token)
    `);

    // payments: user_id
    await queryRunner.query(`
      ALTER TABLE payments
      ADD COLUMN IF NOT EXISTS user_id INT
    `);

    // payments: sender_phone
    await queryRunner.query(`
      ALTER TABLE payments
      ADD COLUMN IF NOT EXISTS sender_phone VARCHAR(20)
    `);

    // Índice para consultar pagos por usuario
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_payments_user_id`);
    await queryRunner.query(`DROP INDEX IF EXISTS UQ_users_activation_token`);
    await queryRunner.query(`ALTER TABLE payments DROP COLUMN IF EXISTS sender_phone`);
    await queryRunner.query(`ALTER TABLE payments DROP COLUMN IF EXISTS user_id`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS activation_token`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS email_verificado`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS totp_secret`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS mfa_enabled`);
  }
}
