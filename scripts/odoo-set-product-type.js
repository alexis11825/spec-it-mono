require('dotenv').config();
const axios = require('axios');

const ODOO_URL = process.env.ODOO_URL || 'http://localhost:8069';
const ODOO_DB = process.env.ODOO_DB || 'odoo';
const ODOO_USER = process.env.ODOO_USER || '';
const ODOO_API_KEY = process.env.ODOO_API_KEY || '';

async function jsonRpc(service, method, args) {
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

  // Obtener todos los productos con su plantilla asociada
  const products = await jsonRpc('object', 'execute_kw', [
    ODOO_DB,
    uid,
    ODOO_API_KEY,
    'product.product',
    'search_read',
    [[]],
    { fields: ['id', 'name', 'type', 'product_tmpl_id'] },
  ]);

  // Filtrar los que NO son tipo 'product' y que tengan plantilla
  const toUpdate = products.filter(p => p.type !== 'product' && p.product_tmpl_id);
  if (!toUpdate.length) {
    console.log('✅ No hay productos que necesiten cambio de tipo.');
    return;
  }

  console.log(`🔧 Intentando actualizar ${toUpdate.length} productos a type='product'`);

  for (const prod of toUpdate) {
    const tmplId = Array.isArray(prod.product_tmpl_id) ? prod.product_tmpl_id[0] : prod.product_tmpl_id;
    try {
      await jsonRpc('object', 'execute_kw', [
        ODOO_DB,
        uid,
        ODOO_API_KEY,
        'product.template',
        'write',
        [[tmplId], { type: 'product' }],
      ]);
      console.log(`✅ Producto ${prod.id} (plantilla ${tmplId}) actualizado`);
    } catch (e) {
      console.warn(`⚠️  No se pudo actualizar producto ${prod.id}: ${e.message}`);
    }
  }

  console.log('🎉 Proceso finalizado.');
}

main().catch(e => {
  console.error('❌ Error inesperado:', e.message || e);
  process.exit(1);
});
