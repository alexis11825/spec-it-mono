import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Crea la tabla shipping_zones: zonas de envío con tarifa fija, envío gratis
 * a partir de un monto, recargo por peso y métodos de envío habilitados (M6).
 *
 * Las columnas `provincias` y `metodos_envio` son `simple-array` de TypeORM,
 * que se persiste como texto separado por comas.
 *
 * Vive en `src/migrations/` (raíz) porque es el glob que usa `data-source.ts`
 * con `yarn migration:run`; `apps/ecommerce-enterprise/backend/src/migrations/`
 * no está registrado en ningún data-source.
 */
export class CreateShippingZones1785743000000 implements MigrationInterface {
  name = 'CreateShippingZones1785743000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS shipping_zones (
        id                 SERIAL PRIMARY KEY,
        nombre             VARCHAR(100) NOT NULL,
        provincias         TEXT NOT NULL DEFAULT '',
        tarifa_fija        DECIMAL(12,2) NOT NULL DEFAULT 0,
        envio_gratis_desde DECIMAL(12,2),
        tarifa_por_kg      DECIMAL(12,2),
        metodos_envio      TEXT NOT NULL DEFAULT '',
        activo             BOOLEAN NOT NULL DEFAULT TRUE,
        created_at         TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at         TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_shipping_zones_activo ON shipping_zones(activo)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_shipping_zones_activo`);
    await queryRunner.query(`DROP TABLE IF EXISTS shipping_zones`);
  }
}