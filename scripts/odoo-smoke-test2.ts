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
  console.log('🔍 Verificando conexión con Odoo…');
  console.log(`   URL: ${ODOO_URL}`);
  console.log(`   DB:  ${ODOO_DB}`);
  console.log(`   User: ${ODOO_USER}`);

  // 1️⃣ Autenticación usando jsonRpc common.authenticate
  console.log('\\n1️⃣ Autenticación…');
  const uid = await jsonRpc('common', 'authenticate', [
    ODOO_DB,
    ODOO_USER,
    ODOO_API_KEY,
    {}
  ]);
  if (!uid) {
    console.error('❌ Autenticación fallida: uid no recibido');
    process.exit(1);
  }
  console.log(`✅ Autenticación OK → uid=${uid}`);

  // 2️⃣ Leer productos
  console.log('\n2️⃣ Leyendo productos (product.product)…');
  const products = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'product.product', 'search_read',
    [[]],
    { fields: ['id', 'name', 'list_price'], limit: 3 },
  ]);
  console.log(`✅ Productos encontrados: ${products.length}`);
  products.forEach((p: any) => console.log(`   - [${p.id}] ${p.name} → $${p.list_price}`));

  // 3️⃣ Leer socios (res.partner)
  console.log('\n3️⃣ Leyendo socios (res.partner)…');
  const partners = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'res.partner', 'search_read',
    [],
    { domain: [['customer_rank', '>', 0]], fields: ['id', 'name', 'email'], limit: 3 },
  ]);
  console.log(`✅ Socios encontrados: ${partners.length}`);
  partners.forEach((p: any) => console.log(`   - [${p.id}] ${p.name} (${p.email || 'sin email'})`));

  // 4️⃣ Leer órdenes de venta
  console.log('\n4️⃣ Leyendo órdenes de venta (sale.order)…');
  const orders = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'sale.order', 'search_read',
    [[]],
    { fields: ['id', 'name', 'state', 'amount_total'], limit: 3 },
  ]);
  console.log(`✅ Órdenes encontradas: ${orders.length}`);
  orders.forEach((o: any) => console.log(`   - [${o.id}] ${o.name} → estado=${o.state} total=${o.amount_total}`));

  // 5️⃣ Listar productos en WH/Stock
  console.log('\n5️⃣ Listando productos en ubicación WH/Stock…');
  const locations = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'stock.location', 'search_read',
    [[['name', '=', 'WH/Stock']]],
    { fields: ['id', 'name', 'complete_name'], limit: 1 },
  ]);
  if (!locations || locations.length === 0) {
    console.log('   ⚠️  No se encontró la ubicación "WH/Stock".');
  } else {
    const locId = locations[0].id;
    console.log(`   📍 Ubicación: ${locations[0].complete_name || locations[0].name} (id=${locId})`);
    const quants = await jsonRpc('object', 'execute_kw', [
      ODOO_DB, uid, ODOO_API_KEY,
      'stock.quant', 'search_read',
      [[['location_id', '=', locId]]],
      { fields: ['product_id', 'quantity', 'product_uom_id', 'location_id'], limit: 1000 },
    ]);
    if (!quants || quants.length === 0) {
      console.log('   ❌ No se encontraron productos en WH/Stock.');
    } else {
      const productMap = new Map<string, { quantity: number; uom: string }>();
      quants.forEach((q: any) => {
        const name = q.product_id ? q.product_id[1] : 'Desconocido';
        const qty = q.quantity || 0;
        const uom = q.product_uom_id ? q.product_uom_id[1] : 'Unidades';
        const existing = productMap.get(name);
        if (existing) {
          existing.quantity += qty;
        } else {
          productMap.set(name, { quantity: qty, uom });
        }
      });
      const sorted = Array.from(productMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
      sorted.forEach(([name, data]) => {
        console.log(`   • ${name}: ${data.quantity} ${data.uom}`);
      });
      console.log(`   ✅ Total de productos distintos: ${productMap.size}`);
    }
  }

  console.log('\n🎉 Todas las pruebas de conexión a Odoo pasaron correctamente.');
}

main().catch((err) => {
  console.error('❌ Error:', err.message || err);
  process.exit(1);
});
