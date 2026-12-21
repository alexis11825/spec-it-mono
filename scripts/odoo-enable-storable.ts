/**
 * Habilita inventario en productos Odoo 18:
 * 1. Cancela movimientos de stock reservados
 * 2. Establece is_storable=True en templates consu
 * 3. Crea stock.quant iniciales en WH/Stock
 * 4. Verifica el resultado
 */
import 'dotenv/config';
import axios from 'axios';

const ODOO_URL = process.env.ODOO_URL || 'http://localhost:8069';
const ODOO_DB = process.env.ODOO_DB || 'odoo';
const ODOO_USER = process.env.ODOO_USER || '';
const ODOO_API_KEY = process.env.ODOO_API_KEY || '';

async function jsonRpc(service: string, method: string, args: any[]) {
  const payload = { jsonrpc: '2.0', method: 'call', params: { service, method, args } };
  const { data } = await axios.post(`${ODOO_URL}/jsonrpc`, payload, {
    headers: { 'Content-Type': 'application/json' }, timeout: 30000,
  });
  if (data.error) throw new Error(data.error.data?.message || JSON.stringify(data.error));
  return data.result;
}

async function main() {
  const uid = await jsonRpc('common', 'authenticate', [ODOO_DB, ODOO_USER, ODOO_API_KEY, {}]);
  if (!uid) { console.error('❌ Autenticación fallida'); process.exit(1); }
  console.log(`✅ Autenticado uid=${uid}`);

  // ── Paso 1: Cancelar pickings reservados/asignados ──
  console.log('\n📋 Paso 1: Buscando pickings con estado assigned/confirmed...');
  const pickings = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'stock.picking', 'search_read',
    [[['state', 'in', ['assigned', 'confirmed']]]],
    { fields: ['id', 'name', 'state'] },
  ]);
  console.log(`   Encontrados ${pickings.length} pickings activos`);

  for (const p of pickings) {
    // Unreserve first
    try {
      await jsonRpc('object', 'execute_kw', [
        ODOO_DB, uid, ODOO_API_KEY,
        'stock.picking', 'do_unreserve',
        [[p.id]],
      ]);
      console.log(`   ↩ Unreserve picking ${p.name} (${p.id})`);
    } catch (e: any) {
      console.log(`   ⚠ No se pudo unreserve picking ${p.id}: ${e.message?.substring(0, 80)}`);
    }
    // Cancel
    try {
      await jsonRpc('object', 'execute_kw', [
        ODOO_DB, uid, ODOO_API_KEY,
        'stock.picking', 'action_cancel',
        [[p.id]],
      ]);
      console.log(`   🗑 Cancelado picking ${p.name} (${p.id})`);
    } catch (e: any) {
      console.log(`   ⚠ No se pudo cancelar picking ${p.id}: ${e.message?.substring(0, 80)}`);
    }
  }

  // Also cancel draft stock moves
  const moves = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'stock.move', 'search_read',
    [[['state', 'in', ['draft', 'assigned', 'confirmed']]]],
    { fields: ['id', 'product_id', 'state'], limit: 200 },
  ]);
  console.log(`   Encontrados ${moves.length} stock moves activos`);
  if (moves.length > 0) {
    const moveIds = moves.map((m: any) => m.id);
    // Unreserve
    try {
      await jsonRpc('object', 'execute_kw', [
        ODOO_DB, uid, ODOO_API_KEY,
        'stock.move', 'write',
        [moveIds, { state: 'draft' }],
      ]);
    } catch {}
    // Cancel
    try {
      await jsonRpc('object', 'execute_kw', [
        ODOO_DB, uid, ODOO_API_KEY,
        'stock.move', 'write',
        [moveIds, { state: 'cancel' }],
      ]);
      console.log(`   🗑 ${moveIds.length} stock moves cancelados`);
    } catch (e: any) {
      console.log(`   ⚠ Error cancelando moves: ${e.message?.substring(0, 100)}`);
    }
  }

  // ── Paso 2: Habilitar is_storable en templates consu ──
  console.log('\n📋 Paso 2: Habilitando is_storable en productos consumibles...');
  const templates = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'product.template', 'search_read',
    [[['type', '=', 'consu'], ['is_storable', '=', false]]],
    { fields: ['id', 'name', 'type', 'is_storable'] },
  ]);
  console.log(`   ${templates.length} templates necesitan is_storable=True`);

  if (templates.length > 0) {
    for (const tmpl of templates) {
      try {
        await jsonRpc('object', 'execute_kw', [
          ODOO_DB, uid, ODOO_API_KEY,
          'product.template', 'write',
          [[tmpl.id], { is_storable: true }],
        ]);
        console.log(`   ✅ ${tmpl.name} (tmpl ${tmpl.id}) → is_storable=True`);
      } catch (e: any) {
        console.error(`   ❌ ${tmpl.name} (tmpl ${tmpl.id}): ${e.message?.substring(0, 120)}`);
      }
    }
  }

  // ── Paso 3: Buscar ubicación WH/Stock ──
  console.log('\n📋 Paso 3: Ubicación WH/Stock...');
  const locations = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'stock.location', 'search_read',
    [[['usage', '=', 'internal']]],
    { fields: ['id', 'complete_name', 'usage'] },
  ]);
  const whStock = locations.find((l: any) => l.complete_name === 'WH/Stock');
  if (!whStock) {
    console.error('❌ No se encontró WH/Stock con usage=internal');
    console.log('Ubicaciones internas:', locations.map((l: any) => `${l.complete_name} (id=${l.id})`));
    process.exit(1);
  }
  console.log(`   📍 WH/Stock: id=${whStock.id}, usage=${whStock.usage}`);

  // ── Paso 4: Verificar stock.quant existentes ──
  console.log('\n📋 Paso 4: Stock actual en Odoo...');
  const quants = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'stock.quant', 'search_read',
    [[['quantity', '>', 0]]],
    { fields: ['product_id', 'quantity', 'location_id'], limit: 100 },
  ]);
  console.log(`   📊 ${quants.length} registros de stock.quant con cantidad > 0:`);
  for (const q of quants) {
    const prodName = Array.isArray(q.product_id) ? q.product_id[1] : q.product_id;
    const locName = Array.isArray(q.location_id) ? q.location_id[1] : q.location_id;
    console.log(`   ${prodName}: ${q.quantity} en ${locName}`);
  }

  // ── Paso 5: Crear stock.quant para productos almacenables sin quant ──
  console.log('\n📋 Paso 5: Creando stock.quant para productos sin inventario...');
  const storableProducts = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'product.product', 'search_read',
    [[['is_storable', '=', true], ['active', '=', true]]],
    { fields: ['id', 'name', 'type', 'is_storable'] },
  ]);
  console.log(`   ${storableProducts.length} productos almacenables`);

  // Productos que ya tienen quant
  const quantProductIds = new Set(quants.map((q: any) => Array.isArray(q.product_id) ? q.product_id[0] : q.product_id));
  const productsWithoutQuant = storableProducts.filter((p: any) => !quantProductIds.has(p.id));
  console.log(`   ${productsWithoutQuant.length} productos almacenables SIN stock.quant`);

  if (productsWithoutQuant.length > 0) {
    for (const p of productsWithoutQuant.slice(0, 20)) {
      try {
        await jsonRpc('object', 'execute_kw', [
          ODOO_DB, uid, ODOO_API_KEY,
          'stock.quant', 'create',
          [{
            product_id: p.id,
            quantity: 50,
            location_id: whStock.id,
          }],
        ]);
        console.log(`   ✅ Stock creado: ${p.name} → 50 uds en WH/Stock`);
      } catch (e: any) {
        console.error(`   ❌ ${p.name}: ${e.message?.substring(0, 120)}`);
      }
    }
  }

  // ── Resumen final ──
  console.log('\n' + '═'.repeat(60));
  console.log('📊 RESUMEN FINAL');
  const finalQuants = await jsonRpc('object', 'execute_kw', [
    ODOO_DB, uid, ODOO_API_KEY,
    'stock.quant', 'search_read',
    [[['quantity', '>', 0], ['location_id', '=', whStock.id]]],
    { fields: ['product_id', 'quantity'], limit: 100 },
  ]);
  console.log(`Productos con stock en WH/Stock: ${finalQuants.length}`);
  for (const q of finalQuants) {
    const name = Array.isArray(q.product_id) ? q.product_id[1] : q.product_id;
    console.log(`  📦 ${name}: ${q.quantity} uds`);
  }
  console.log('═'.repeat(60));
}

main().catch((e) => { console.error('❌ Error:', e.message || e); process.exit(1); });
