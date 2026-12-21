import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEspecificacionesImagenes1785730300000 implements MigrationInterface {
  name = 'AddEspecificacionesImagenes1785730300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "products"
        ADD COLUMN IF NOT EXISTS "especificaciones" jsonb DEFAULT NULL,
        ADD COLUMN IF NOT EXISTS "imagenes" text DEFAULT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "products"
        DROP COLUMN IF EXISTS "especificaciones",
        DROP COLUMN IF EXISTS "imagenes"
    `);
  }
}
