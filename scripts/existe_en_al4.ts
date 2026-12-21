import 'dotenv/config';
import axios from 'axios';

const ODOO_URL = process.env.ODOO_URL || 'http://localhost:8069';
const ODOO_DB = process.env.ODOO_DB || 'odoo';
const ODOO_USER = process.env.ODOO_USER || '';
const ODOO_API_KEY = process.env.ODOO_API_KEY || '';

/**
 * Cliente JSON‑RPC simple para Odoo.
 */
async function jsonRpc(service: string, method: string, args: any[]) {
  const payload = {
    jsonrpc: '2.0',
    method: 'call',
    params: { service, method, args },
  };
  const { data } = await axios.post(`${ODOO_URL}/jsonrpc`, payload, {
    headers: { 'Content-Type': 'application/json' },
    timeout: 15000,
  });
  if (data.error) throw new Error(JSON.stringify(data.error));
  return data.result;
}

/**
 * Lista todos los productos que tienen stock en la ubicación
 * AL4/Existencias/Estanteria A, mostrando su código y descripción.
 */
async function main() {
  console.log('🔗 Conectando a Odoo...');
  const uid = await jsonRpc('common', 'authenticate', [
    ODOO_DB,
    ODOO_USER,
    ODOO_API_KEY,
    {},
  ]);
  if (!uid) {
    console.error('❌ Autenticación fallida');
    process.exit(1);
  }

  // 1️⃣ Obtener la ubicación AL4/Existencias/Estanteria A
  const locations = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'stock.location', 'search_read',
    [[['complete_name', '=', 'AL4/Existencias/Estanteria A']]],
    { fields: ['id', 'complete_name'] },
  ]);

  if (!locations.length) {
    console.log('⚠️ No se encontró la ubicación AL4/Existencias/Estanteria A');
    return;
  }
  const locId = locations[0].id;
  console.log(`📍 Ubicación encontrada: ${locations[0].complete_name} (id=${locId})`);

  // 2️⃣ Buscar quants con inventory_quantity > 0 en esa ubicación y sus hijas
  //    child_of ya incluye la ubicación misma, no hace falta operador |
  const quants = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'stock.quant', 'search_read',
    [[['location_id', 'child_of', locId], ['inventory_quantity', '>', 0]]],
    { fields: ['product_id', 'inventory_quantity'] },
  ]);

  console.log(`🔢 Quants encontrados: ${quants.length}`);

  if (!quants.length) {
    console.log('ℹ️ No hay productos con existencias en la ubicación.');
    return;
  }

  // 3️⃣ Mapear product_id → cantidad total
  const stockMap = new Map<number, number>();
  for (const q of quants) {
    const prodId = Array.isArray(q.product_id) ? q.product_id[0] : q.product_id;
    if (typeof prodId !== 'number') continue;
    const qty = Number(q.inventory_quantity) || 0;
    stockMap.set(prodId, (stockMap.get(prodId) ?? 0) + qty);
  }

  // 4️⃣ Obtener datos del producto (código y descripción)
  const productIds = Array.from(stockMap.keys());
  const products = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'product.product', 'search_read',
    [[['id', 'in', productIds]]],
    { fields: ['id', 'default_code', 'name'] },
  ]);

  console.log('🧾 Productos con stock en AL4/Existencias/Estanteria A:');
  for (const p of products) {
    const codigo = p.default_code ?? 'SIN CÓDIGO';
    const descripcion = p.name ?? 'SIN DESCRIPCIÓN';
    const qty = stockMap.get(p.id) ?? 0;
    console.log(` • Código: ${codigo} | Descripción: ${descripcion} | Stock: ${qty}`);
  }
}

main().catch((e) => {
  console.error('❌ Error inesperado:', e.message || e);
  process.exit(1);
});