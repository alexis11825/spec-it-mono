import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Siembra las localidades (pueblos) de Isla de la Juventud con la tarifa de
 * la zona nacional (350.00 CUP) y activas.
 *
 * Con esta siembra el comportamiento del checkout NO cambia respecto a antes:
 * cada pueblo resuelve 350.00, igual que la tarifa provincial que hacía de
 * fallback. Los 26 pueblos aparecen en el selector del checkout y el admin
 * puede ajustar cada tarifa desde `/admin/shipping-zones` (pestaña
 * Localidades) sin tocar el código.
 *
 * Idempotente: cada pueblo se inserta solo si no existe todavía una fila
 * con la misma provincia + nombre (sin distinción de mayúsculas), así que
 * re-ejecutar la migración no duplica filas.
 *
 * Vive en `src/migrations/` (raíz) porque es el glob que usa `data-source.ts`.
 */
export class SeedShippingLocalidadesIslaJuventud1785901000000 implements MigrationInterface {
  name = 'SeedShippingLocalidadesIslaJuventud1785901000000';

  /** Pueblos de Isla de la Juventud (lista actualizada, 28/11/2026). */
  private readonly pueblos = [
    'Nueva Gerona',
    'La Fe',
    'José Martí',
    'Delio Chacón',
    '13 de Marzo',
    'El Caolín',
    'Resplandor',
    'Mal País',
    'Ciro Redondo',
    'Playa Bibijagua',
    'Frank País',
    'El Tronco',
    'La Demajagua',
    'Patricio Lumumba',
    'Mella Cítricos',
    'Mella Vaquero',
    'Los Mangos',
    'Atanagildo',
    'La Victoria',
    'Pino Alto',
    'Julio A. Mella',
    'Argelia',
    'La Reforma',
    'Maniadero',
    'La Isabel',
    'Cocodrilo',
  ];

  /** En la isla, provincia y municipio coinciden. */
  private readonly provincia = 'Isla de la Juventud';

  /** Tarifa inicial: la de la zona nacional, para no cambiar precios hoy. */
  private readonly tarifaInicial = 350.0;

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const pueblo of this.pueblos) {
      // Cast explícito: sin él PostgreSQL deduce `varchar` por el INSERT y
      // `text` por LOWER(), y rechaza el parámetro con tipos inconsistentes.
      await queryRunner.query(
        `INSERT INTO shipping_localidades (provincia, municipio, nombre, tarifa_fija, activo)
         SELECT $1::text, $1::text, $2::text, $3::numeric, TRUE
          WHERE NOT EXISTS (
            SELECT 1 FROM shipping_localidades
             WHERE LOWER(provincia) = LOWER($1::text) AND LOWER(nombre) = LOWER($2::text)
          )`,
        [this.provincia, pueblo, this.tarifaInicial],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const pueblo of this.pueblos) {
      await queryRunner.query(
        `DELETE FROM shipping_localidades
          WHERE LOWER(provincia) = LOWER($1::text) AND LOWER(nombre) = LOWER($2::text)`,
        [this.provincia, pueblo],
      );
    }
  }
}
