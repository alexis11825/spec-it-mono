import 'dotenv/config';
import axios from 'axios';
import { createClient } from 'redis';

/**
 * Simula una venta completa:
 * 1. Crea una orden mínima en la BD (usando endpoint REST del order‑service).
 * 2. Publica el evento `payment.completed` en Redis.
 * 3. Espera unos segundos y consulta Odoo para verificar que el stock se redujo.
 */

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL || 'http://localhost:3002'; // ajuste si cambia
const ODOO_URL = process.env.ODOO_URL || 'http://localhost:8069';
const ODOO_DB = process.env.ODOO_DB || 'odoo';
const ODOO_USER = process.env.ODOO_USER || '';
const ODOO_API_KEY = process.env.ODOO_API_KEY || '';

async function jsonRpc(service: string, method: string, args: any[]) {
  const payload = { jsonrpc: '2.0', method: 'call', params: { service, method, args } };
  const { data } = await axios.post(`${ODOO_URL}/jsonrpc`, payload, { headers: { 'Content-Type': 'application/json' }, timeout: 15000 });
  if (data.error) throw new Error(JSON.stringify(data.error));
  return data.result;
}

async function crearOrdenDemo(productId: number, qty: number) {
  // Llamada directa al endpoint de order‑service (asume que existe /orders POST)
  const resp = await axios.post(`${ORDER_SERVICE_URL}/orders`, {
    items: [{ productId, quantity: qty }],
    userId: 1,
  });
  return resp.data; // { orderId, ... }
}

async function publicarPago(orderId: number) {
  const client = createClient({ url: REDIS_URL });
  await client.connect();
  const payload = { orderId, status: 'completed', transactionId: `test-${Date.now()}` };
  await client.publish('payment.completed', JSON.stringify(payload));
  await client.disconnect();
  console.log('✅ Evento payment.completed publicado');
}

async function obtenerStockOdoo(productId: number) {
  const uid = await jsonRpc('common', 'authenticate', [ODOO_DB, ODOO_USER, ODOO_API_KEY, {}]);
  const quants = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'stock.quant', 'search_read',
    [[['product_id', '=', productId]]],
    { fields: ['quantity', 'location_id'] },
  ]);
  return quants.map((q: any) => ({ qty: q.quantity, location: q.location_id }));
}

(async () => {
  try {
    // Elegir un producto que sea almacenable
    const uid = await jsonRpc('common', 'authenticate', [ODOO_DB, ODOO_USER, ODOO_API_KEY, {}]);
    const products = await jsonRpc('object', 'execute_kw', [
      ODOO_DB, uid, ODOO_API_KEY,
      'product.product', 'search_read',
      [[['is_storable', '=', true]]],
      { fields: ['id', 'name'], limit: 1 },
    ]);
    if (!products.length) { console.error('❌ No hay productos almacenables en Odoo'); process.exit(1); }
    const prod = products[0];
    console.log(`🛒 Usando producto ${prod.id} (${prod.name})`);

    const stockAntes = await obtenerStockOdoo(prod.id);
    console.log('📦 Stock antes:', stockAntes);

    const orden = await crearOrdenDemo(prod.id, 1);
    console.log('🧾 Orden creada:', orden);

    await publicarPago(orden.orderId);
    // Esperar a que el micro‑servicio procese el evento
    await new Promise(r => setTimeout(r, 5000));

    const stockDespues = await obtenerStockOdoo(prod.id);
    console.log('📦 Stock después:', stockDespues);
  } catch (err: any) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
})();
