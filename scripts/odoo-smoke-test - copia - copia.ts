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

  // 1️⃣ Autenticación
  console.log('\n1️⃣ Autenticación…');
  const authPayload = {
    jsonrpc: '2.0',
    method: 'call',
    params: { db: ODOO_DB, login: ODOO_USER, password: ODOO_API_KEY },
  };
  const { data: authData } = await axios.post(
    `${ODOO_URL}/web/session/authenticate`,
    authPayload,
    { headers: { 'Content-Type': 'application/json' }, timeout: 15000 },
  );
  if (authData.error) {
    console.error('❌ Autenticación fallida:', JSON.stringify(authData.error));
    process.exit(1);
  }
  const uid = authData.result?.uid;
  if (!uid) {
    console.error('❌ No se recibió uid. Credenciales incorrectas o usuario no existe.');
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
    [['customer_rank', '>', 0]],
    { fields: ['id', 'name', 'email'], limit: 3 },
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

  console.log('\n🎉 Todas las pruebas de conexión a Odoo pasaron correctamente.');
}

main().catch((err) => {
  console.error('❌ Error:', err.message || err);
  process.exit(1);
});
