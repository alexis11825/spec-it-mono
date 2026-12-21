import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Siembra la primera zona de envío cuando la tabla está vacía.
 *
 * Sin ninguna zona, `ShippingZonesService.cotizar` devuelve `zona: null` y el
 * checkout se queda sin tarifa real: la tienda no cobra envío en ninguna
 * provincia. Esta zona nacional cubre las 16 provincias con una tarifa plana
 * editable desde `/admin/shipping-zones`, y es idempotente: si el admin ya creó
 * zonas (o borró esta), volver a ejecutarla no duplica nada.
 *
 * Vive en `src/migrations/` (raíz) porque es el glob que usa `data-source.ts`.
 */
export class SeedShippingZones1785744000000 implements MigrationInterface {
  name = 'SeedShippingZones1785744000000';

  /** Provincias de `PROVINCIAS_CUBA`; `simple-array` las guarda separadas por comas. */
  private readonly provincias = [
    'Pinar del Río',
    'Artemisa',
    'La Habana',
    'Mayabeque',
    'Matanzas',
    'Villa Clara',
    'Cienfuegos',
    'Sancti Spíritus',
    'Ciego de Ávila',
    'Camagüey',
    'Las Tunas',
    'Holguín',
    'Granma',
    'Santiago de Cuba',
    'Guantánamo',
    'Isla de la Juventud',
  ].join(',');

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO shipping_zones
         (nombre, provincias, tarifa_fija, envio_gratis_desde, tarifa_por_kg, metodos_envio, activo)
       SELECT 'Cuba (tarifa nacional)', $1, 350.00, 5000.00, NULL, 'Domicilio,Mensajería', TRUE
        WHERE NOT EXISTS (SELECT 1 FROM shipping_zones)`,
      [this.provincias],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM shipping_zones WHERE nombre = 'Cuba (tarifa nacional)'`,
    );
  }
}