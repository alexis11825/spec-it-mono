import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddResetTokenColumns1785730200000 implements MigrationInterface {
  name = 'AddResetTokenColumns1785730200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS reset_token VARCHAR(255) UNIQUE,
      ADD COLUMN IF NOT EXISTS reset_token_expires_at TIMESTAMPTZ
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
      DROP COLUMN IF EXISTS reset_token_expires_at,
      DROP COLUMN IF EXISTS reset_token
    `);
  }
}
