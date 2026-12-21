import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDlqMensaje1710000000000 implements MigrationInterface {
  name = 'CreateDlqMensaje1710000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE dlq_mensaje (
        id SERIAL PRIMARY KEY,
        tipo VARCHAR(50) NOT NULL,
        origen VARCHAR(100) NOT NULL,
        order_id INTEGER,
        product_id INTEGER,
        payload JSONB,
        error TEXT NOT NULL,
        intentos INTEGER NOT NULL DEFAULT 0,
        estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX idx_dlq_tipo_origen ON dlq_mensaje (tipo, origen)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_dlq_tipo_origen`);
    await queryRunner.query(`DROP TABLE IF EXISTS dlq_mensaje`);
  }
}
