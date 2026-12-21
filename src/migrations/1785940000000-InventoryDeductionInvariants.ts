import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Invariantes de stock (Fase 2 del plan de mejora):
 *
 * 1. `stock_pendiente_odoo`: delta firmado entre el stock local y el que Odoo
 *    reporta en el quant. Positivo = venta deducida en local pero todavía no
 *    reflejada en Odoo; negativo = reposición local (reembolso) pendiente en
 *    Odoo. El cron de sincronización calcula
 *    `stock_disponible = GREATEST(odoo_qty - stock_pendiente_odoo, 0)`, así que
 *    un desfase de Odoo ya no resucita unidades vendidas.
 *
 * 2. Índice único parcial sobre reservas activas: un `order.created` reentregado
 *    no puede reservar dos veces el mismo producto para la misma orden.
 *
 * Las tablas `inventory_items` y `stock_reservations` se crean con
 * `IF NOT EXISTS` porque no tenían migración propia (se crearon con
 * `synchronize` en desarrollo). En una base ya existente esto es un no-op.
 */
export class InventoryDeductionInvariants1785940000000 implements MigrationInterface {
  name = 'InventoryDeductionInvariants1785940000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS inventory_items (
        id SERIAL PRIMARY KEY,
        product_id INTEGER NOT NULL,
        stock_disponible INTEGER NOT NULL DEFAULT 0,
        stock_reservado INTEGER NOT NULL DEFAULT 0,
        stock_minimo INTEGER NOT NULL DEFAULT 0,
        odoo_synced_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
        version INTEGER NOT NULL DEFAULT 1
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_product_id
        ON inventory_items (product_id)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS stock_reservations (
        id SERIAL PRIMARY KEY,
        order_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        quantity INTEGER NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'reserved',
        created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
        version INTEGER NOT NULL DEFAULT 1
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_stock_reservations_order
        ON stock_reservations (order_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_stock_reservations_product
        ON stock_reservations (product_id)
    `);

    await queryRunner.query(`
      ALTER TABLE inventory_items
        ADD COLUMN IF NOT EXISTS stock_pendiente_odoo INTEGER NOT NULL DEFAULT 0
    `);

    // ── Reparación: reservas activas duplicadas por reentregas del evento ──
    // Cada duplicado incrementó `stock_reservado`; al eliminar la fila sobrante
    // hay que descontar su cantidad para que el inventario vuelva a cuadrar.
    await queryRunner.query(`
      WITH duplicadas AS (
        SELECT id, product_id, quantity,
               ROW_NUMBER() OVER (PARTITION BY order_id, product_id ORDER BY id) AS rn
        FROM stock_reservations
        WHERE status = 'reserved'
      ), sobrantes AS (
        SELECT product_id, SUM(quantity) AS cantidad
        FROM duplicadas
        WHERE rn > 1
        GROUP BY product_id
      )
      UPDATE inventory_items i
      SET stock_reservado = GREATEST(0, i.stock_reservado - sobrantes.cantidad)
      FROM sobrantes
      WHERE i.product_id = sobrantes.product_id
    `);
    await queryRunner.query(`
      WITH duplicadas AS (
        SELECT id,
               ROW_NUMBER() OVER (PARTITION BY order_id, product_id ORDER BY id) AS rn
        FROM stock_reservations
        WHERE status = 'reserved'
      )
      DELETE FROM stock_reservations
      WHERE id IN (SELECT id FROM duplicadas WHERE rn > 1)
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS ux_stock_reservations_order_product_reserved
        ON stock_reservations (order_id, product_id)
        WHERE status = 'reserved'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS ux_stock_reservations_order_product_reserved
    `);
    await queryRunner.query(`
      ALTER TABLE inventory_items DROP COLUMN IF EXISTS stock_pendiente_odoo
    `);
  }
}
