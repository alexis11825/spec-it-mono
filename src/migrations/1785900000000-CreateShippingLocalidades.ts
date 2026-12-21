import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Crea la tabla shipping_localidades: pueblos con tarifa propia de envío.
 *
 * Segundo nivel más fino que `shipping_zones`: dentro de un municipio, cada
 * pueblo puede tener su `tarifa_fija`. Modelo autónomo (sin FK a zona): solo
 * provincia, municipio, nombre y tarifa; los métodos de envío y el umbral de
 * envío gratis se heredan de la zona que cubre la provincia.
 *
 * `ShippingZonesService.cotizar` resuelve la localidad ANTES que la zona
 * cuando coincide provincia + municipio; sin coincidencia la provincia se
 * resuelve por `shipping_zones` como antes (fallback).
 *
 * Vive en `src/migrations/` (raíz) porque es el glob que usa `data-source.ts`
 * con `yarn migration:run`.
 */
export class CreateShippingLocalidades1785900000000 implements MigrationInterface {
  name = 'CreateShippingLocalidades1785900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS shipping_localidades (
        id           SERIAL PRIMARY KEY,
        provincia    VARCHAR(100) NOT NULL,
        municipio    VARCHAR(100) NOT NULL,
        nombre       VARCHAR(100) NOT NULL,
        tarifa_fija  DECIMAL(12,2) NOT NULL,
        activo       BOOLEAN NOT NULL DEFAULT TRUE,
        created_at   TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at   TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_shipping_localidades_provincia ON shipping_localidades(provincia)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_shipping_localidades_provincia`);
    await queryRunner.query(`DROP TABLE IF EXISTS shipping_localidades`);
  }
}
