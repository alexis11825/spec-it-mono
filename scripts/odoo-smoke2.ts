import 'dotenv/config';
import axios from 'axios';

const ODOO_URL = process.env.ODOO_URL || 'http://localhost:8069';
const ODOO_DB = process.env.ODOO_DB || 'odoo';
const ODOO_USER = process.env.ODOO_USER || '';
const ODOO_API_KEY = process.env.ODOO_API_KEY || '';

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

async function main() {
  // Función auxiliar para listar almacenes con existencias
  async function listWarehousesWithStock(uid: number) {
    // Obtener todas las ubicaciones internas (sin filtrar por usage)
    const locations = await jsonRpc('object', 'execute_kw', [
      ODOO_DB, uid, ODOO_API_KEY,
      'stock.location', 'search_read',
      [[]], // sin filtro de usage
      { fields: ['id', 'name', 'complete_name', 'usage'] },
    ]);
    const warehousesWithStock: any[] = [];
    for (const loc of locations) {
      // Buscar quants en la ubicación y sus sub‑ubicaciones
      const quants = await jsonRpc('object', 'execute_kw', [
        ODOO_DB, uid, ODOO_API_KEY,
        'stock.quant', 'search_read',
        [[['location_id', 'child_of', loc.id], ['quantity', '>', 0], ['location_id', '=', 40] ]],
        { fields: ['id', 'quantity'] },
      ]);
      if (quants && quants.length > 0) {
        warehousesWithStock.push(loc);
      }
    }
    if (!warehousesWithStock.length) {
      console.log('⚠️ No se encontraron almacenes con existencias');
      return;
    }
    console.log('📦 Almacenes con existencias:');
    warehousesWithStock.forEach((w) => {
      console.log(`   • ${w.complete_name || w.name} (id=${w.id})`);
    });
  }

  // Función auxiliar para listar ubicaciones internas
  async function listInternalLocations(uid: number) {
    const internalLocations = await jsonRpc('object', 'execute_kw', [
      ODOO_DB, uid, ODOO_API_KEY,
      'stock.location', 'search_read',
      [[['usage', '=', 'internal']]],
      { fields: ['id', 'name', 'complete_name', 'usage'] },
    ]);
    if (!internalLocations.length) {
      console.log('⚠️ No se encontraron ubicaciones internas');
      return;
    }
    console.log('📂 Ubicaciones internas encontradas:');
    internalLocations.forEach((loc: any) => {
      console.log(`   • ${loc.complete_name || loc.name} (id=${loc.id})`);
    });
  }

  console.log('🔍 Conexión a Odoo');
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
  // Obtener la ubicación WH/Stock
  const locations = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'stock.location', 'search_read',
    [[['complete_name', '=', 'AL4/Existencias/Estanteria A']]],
    { fields: ['id', 'name', 'complete_name', 'usage'] },
  ]);
  if (!locations.length) {
    console.log('⚠️ Ubicación AL4/Existencias/Estanteria A no encontrada');
    return;
  }
  const locId = locations[0].id;
  console.log(`📍 Ubicación: ${locations[0].complete_name || locations[0].name} (id=${locId})`);
  // Listar quants en esa ubicación
  // Mostrar ubicaciones internas al final
  // Listar almacenes con existencias
  await listWarehousesWithStock(uid);
  await listInternalLocations(uid);
  const quants = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'stock.quant', 'search_read',
    [[['location_id', '=', locId]]],
    { fields: ['product_id', 'quantity', 'product_uom_id'] },
  ]);
  if (!quants.length) {
    console.log('❌ No hay productos en AL4/Existencias/Estanteria A');
    return;
  }
  const map = new Map<string, { qty: number; uom: string }>();
  quants.forEach((q: any) => {
    const name = q.product_id?.[1] ?? 'Desconocido';
    const qty = q.quantity ?? 0;
    const uom = q.product_uom_id?.[1] ?? '';
    const existing = map.get(name);
    if (existing) existing.qty += qty;
    else map.set(name, { qty, uom });
  });
  console.log('🧾 Productos en AL4/Existencias/Estanteria A:');
  Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .forEach(([name, { qty, uom }]) => {
      console.log(`   • ${name}: ${qty} ${uom}`);
    });
}

main().catch((e) => {
  console.error('❌ Error:', e.message || e);
  process.exit(1);
});