import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Crea la tabla order_documents: papeles adjuntos a una orden del flujo
 * físico de envío/entrega (lista de empaque, factura, manifiesto firmado
 * con el transportista y comprobante de entrega firmado por el cliente).
 *
 * El archivo físico vive en disco (UPLOADS_DIR) y la fila guarda su ruta
 * relativa, nombre original, mime, tamaño y quién lo subió.
 */
export class CreateOrderDocuments1785910100000 implements MigrationInterface {
  name = 'CreateOrderDocuments1785910100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS order_documents (
        id          UUID PRIMARY KEY,
        order_id    INT NOT NULL,
        tipo        VARCHAR(30) NOT NULL,
        nombre      VARCHAR(255) NOT NULL,
        ruta        VARCHAR(500) NOT NULL,
        mime        VARCHAR(100) NOT NULL,
        tamanio     INT NOT NULL,
        subido_por  INT,
        creado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_order_documents_order
        ON order_documents (order_id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_order_documents_order`);
    await queryRunner.query(`DROP TABLE IF EXISTS order_documents`);
  }
}
