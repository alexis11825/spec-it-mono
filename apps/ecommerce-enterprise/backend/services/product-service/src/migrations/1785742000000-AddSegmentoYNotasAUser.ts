import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Agrega los campos segmento y notas a la tabla users para CRM.
 */
export class AddSegmentoYNotasAUser1785742000000 implements MigrationInterface {
  name = 'AddSegmentoYNotasAUser1785742000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
        ADD COLUMN segmento VARCHAR(30),
        ADD COLUMN notas TEXT
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
        DROP COLUMN IF EXISTS segmento,
        DROP COLUMN IF EXISTS notas
    `);
  }
}