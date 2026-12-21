import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Completa la tabla `configuracion_tienda` (ajustes de tienda, M8):
 *  - La crea si no existe (el esquema inicial de migraciones no la incluía).
 *  - Agrega los campos de contacto: emailContacto, telefonoContacto, direccionContacto.
 *
 * OJO con los identificadores: la tabla usa columnas en camelCase creadas por
 * TypeORM (naming strategy por defecto, sin `name:` en la entidad). Postgres
 * pliega los identificadores no citados a minúsculas, así que las columnas
 * nuevas DEBEN ir entre comillas dobles o TypeORM no las encontrará.
 *
 * Idempotente: IF NOT EXISTS en todo y el seed solo inserta si la tabla está vacía.
 */
export class AddContactoToConfiguracionTienda1785760000000 implements MigrationInterface {
  name = 'AddContactoToConfiguracionTienda1785760000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS configuracion_tienda (
        id                      SERIAL PRIMARY KEY,
        nombre                  VARCHAR(100) NOT NULL,
        "logoUrl"               TEXT,
        "monedaPredeterminada"  VARCHAR(3) NOT NULL DEFAULT 'CUP',
        "impuestoDefault"       DECIMAL(5,2) NOT NULL DEFAULT 0,
        "provinciasConImpuesto" TEXT NOT NULL DEFAULT '',
        "costosEnvioPorProvincia" JSON NOT NULL DEFAULT '{}',
        "metodosPagoActivos"    TEXT NOT NULL DEFAULT '',
        activo                  BOOLEAN NOT NULL DEFAULT TRUE,
        created_at              TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at              TIMESTAMP NOT NULL DEFAULT NOW(),
        version                 INTEGER NOT NULL DEFAULT 1
      )
    `);

    // ── Datos de contacto de la tienda (M8) ────────────────────
    await queryRunner.query(
      `ALTER TABLE configuracion_tienda ADD COLUMN IF NOT EXISTS "emailContacto" VARCHAR(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE configuracion_tienda ADD COLUMN IF NOT EXISTS "telefonoContacto" VARCHAR(30)`,
    );
    await queryRunner.query(
      `ALTER TABLE configuracion_tienda ADD COLUMN IF NOT EXISTS "direccionContacto" TEXT`,
    );

    // ── Fila por defecto (idempotente) ─────────────────────────
    await queryRunner.query(`
      INSERT INTO configuracion_tienda (nombre, "logoUrl", "monedaPredeterminada", "impuestoDefault", "metodosPagoActivos", activo)
      SELECT 'Mi Tienda', NULL, 'CUP', 0, 'EnZona,Transfermovil', TRUE
       WHERE NOT EXISTS (SELECT 1 FROM configuracion_tienda)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE configuracion_tienda DROP COLUMN IF EXISTS "direccionContacto"`,
    );
    await queryRunner.query(
      `ALTER TABLE configuracion_tienda DROP COLUMN IF EXISTS "telefonoContacto"`,
    );
    await queryRunner.query(
      `ALTER TABLE configuracion_tienda DROP COLUMN IF EXISTS "emailContacto"`,
    );
    // No se elimina la tabla: puede contener los ajustes reales de la tienda.
  }
}
