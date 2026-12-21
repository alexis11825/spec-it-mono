import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Impone la invariante «una sola intención de cobro viva por orden».
 *
 * `payments` acepta varias filas por orden a propósito (reintentos tras un
 * pago fallido o reembolsado), pero no dos pagos vivos a la vez, que es lo que
 * producía el doble cobro: doble clic en el checkout, recarga del navegador o
 * una petición sin `x-idempotency-key`.
 *
 * Un índice único parcial no se puede expresar como decorador de TypeORM, por
 * eso vive solo en esta migración. Si la base ya arrastra duplicados, la
 * migración falla con el listado de órdenes afectadas en lugar de crearse a
 * medias: hay que resolverlas a mano (marcar el duplicado como `failed` o
 * `refunded` tras reembolsar en EnZona) y volver a ejecutarla.
 */
export class AddUniqueActivePaymentPerOrder1785920000000 implements MigrationInterface {
  name = 'AddUniqueActivePaymentPerOrder1785920000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const duplicados: Array<{ order_id: number; pagos: string }> = await queryRunner.query(`
      SELECT order_id, COUNT(*)::int AS pagos
      FROM payments
      WHERE status IN ('pending', 'pending_verification', 'completed')
      GROUP BY order_id
      HAVING COUNT(*) > 1
      ORDER BY COUNT(*) DESC, order_id
      LIMIT 20
    `);

    if (duplicados.length > 0) {
      const detalle = duplicados
        .map((d) => `orden ${d.order_id} (${d.pagos} pagos vivos)`)
        .join(', ');
      throw new Error(
        'No se puede crear ux_payments_order_vivo: hay órdenes con más de un pago vivo — ' +
        `${detalle}. Reembolsa y marca como failed/refunded los duplicados antes de reintentar la migración.`,
      );
    }

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS ux_payments_order_vivo
        ON payments (order_id)
        WHERE status IN ('pending', 'pending_verification', 'completed')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS ux_payments_order_vivo`);
  }
}
