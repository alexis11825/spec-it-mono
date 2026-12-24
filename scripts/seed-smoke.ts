/**
 * Semilla mínima para el smoke E2E en CI (job `smoke-e2e`).
 *
 * El smoke recorre catálogo → orden → pago mock → orden pagada → stock
 * descontado contra el stack local del runner. Necesita un producto visible
 * en `GET /products/with-stock` (activo, con `odoo_id` no nulo y stock ≥ 1) y
 * su fila en `inventory_items` (que es donde vive el stock disponible real).
 *
 * Es idempotente: si el producto ya existe lo deja listo para otra pasada
 * (stock de producto e inventario a 10).
 */
import 'reflect-metadata';
import { Client } from 'pg';

const ODOO_ID_SMOKE = 990001;
const CODIGO_SMOKE = 'SMOKE-E2E';
const STOCK_INICIAL = 10;

async function main(): Promise<void> {
  if (!process.env.DB_PASSWORD) throw new Error('DB_PASSWORD no está configurada');

  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    user: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'ecommerce_test',
  });

  await client.connect();
  try {
    await client.query('BEGIN');

    const producto = await client.query<{ id: number }>(
      `INSERT INTO products (odoo_id, codigo, nombre, descripcion, precio, currency, stock, activo)
       VALUES ($1, $2, 'Producto Smoke E2E', 'Producto de prueba para el smoke E2E de CI', 100, 'CUP', $3, true)
       ON CONFLICT (odoo_id) DO UPDATE
         SET codigo = EXCLUDED.codigo,
             nombre = EXCLUDED.nombre,
             descripcion = EXCLUDED.descripcion,
             precio = EXCLUDED.precio,
             stock = EXCLUDED.stock,
             activo = true,
             updated_at = NOW()
       RETURNING id`,
      [ODOO_ID_SMOKE, CODIGO_SMOKE, STOCK_INICIAL],
    );
    const productId = producto.rows[0].id;

    await client.query(
      `INSERT INTO inventory_items (product_id, stock_disponible, stock_reservado, stock_pendiente_odoo, stock_minimo)
       VALUES ($1, $2, 0, 0, 0)
       ON CONFLICT (product_id) DO UPDATE
         SET stock_disponible = EXCLUDED.stock_disponible,
             stock_reservado = 0,
             stock_pendiente_odoo = 0,
             updated_at = NOW()`,
      [productId, STOCK_INICIAL],
    );

    await client.query('COMMIT');
    console.log(`Semilla smoke lista: producto #${productId} (odoo_id=${ODOO_ID_SMOKE}) con stock ${STOCK_INICIAL}`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

main().catch(err => {
  console.error('Error creando la semilla del smoke:', err);
  process.exitCode = 1;
});
