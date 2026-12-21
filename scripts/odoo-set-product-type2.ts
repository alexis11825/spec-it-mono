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
  console.log(`✅ Autenticado uid=${uid}`);

  const products = await jsonRpc('object', 'execute_kw', [
    ODOO_DB,
    uid,
    ODOO_API_KEY,
    'product.product',
    'search_read',
    [[]],
    { fields: ['id', 'name', 'type'] },
  ]);

  const nonProductIds = products
    .filter((p: any) => p.type !== 'product')
    .map((p: any) => p.id);

  if (!nonProductIds.length) {
    console.log('✅ No hay productos que requieran cambio de tipo.');
    return;
  }

  console.log(`🔧 Actualizando ${nonProductIds.length} productos a type='product'`);

  const BATCH = 50;
  for (let i = 0; i < nonProductIds.length; i += BATCH) {
    const batch = nonProductIds.slice(i, i + BATCH);
    await jsonRpc('object', 'execute_kw', [
      ODOO_DB,
      uid,
      ODOO_API_KEY,
      'product.product',
      'write',
      [batch, { type: 'product' }],
    ]);
    console.log(`✅ IDs actualizados: ${batch.join(', ')}`);
  }

  console.log('🎉 Todos los productos fueron cambiados a type="product".');
}

main().catch((e) => {
  console.error('❌ Error:', e.message || e);
  process.exit(1);
});
