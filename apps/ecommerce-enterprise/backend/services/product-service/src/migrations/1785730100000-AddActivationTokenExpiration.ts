import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddActivationTokenExpiration1785730100000 implements MigrationInterface {
  name = 'AddActivationTokenExpiration1785730100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS activation_token_expires_at TIMESTAMPTZ
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS activation_token_expires_at`);
  }
}
