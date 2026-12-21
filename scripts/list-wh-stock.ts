
import http from 'http';
import https from 'https';

// ==========================================
// Tipos e Interfaces para Odoo
// ==========================================

// En Odoo JSON-RPC, un campo many2one se devuelve como [id, name] o false
type OdooMany2one = [number, string] | false;

interface OdooConfig {
  url: string;
  db: string;
  username: string;
  password: string;
}

interface OdooLocation {
  id: number;
  name: string;
  complete_name: string;
}

interface OdooQuant {
  id: number;
  product_id: OdooMany2one;
  quantity: number;
  product_uom_id: OdooMany2one;
  location_id: OdooMany2one;
}

interface ProductAggregate {
  quantity: number;
  uom: string;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: number;
  result?: any;
  error?: {
    code: number;
    message: string;
    data: any;
  };
}

// ==========================================
// Configuración de Conexión
// ==========================================

// Credenciales vía variables de entorno (nombres canónicos ODOO_USER / ODOO_API_KEY).
// Nunca en texto plano en el código: Fase 0 de higiene de secretos.
const ODOO_USER = process.env.ODOO_USER;
const ODOO_API_KEY = process.env.ODOO_API_KEY;
if (!ODOO_USER || !ODOO_API_KEY) {
  console.error('Faltan ODOO_USER y/o ODOO_API_KEY en el entorno (ver .env.example)');
  process.exit(1);
}

const ODOO_CONFIG: OdooConfig = {
  url: process.env.ODOO_URL || 'http://localhost:8069',
  db: process.env.ODOO_DB || 'odoo',
  username: ODOO_USER,
  password: ODOO_API_KEY
};

const LOCATION_NAME: string = 'WH/stock';

// ==========================================
// Funciones Auxiliares
// ==========================================

/**
 * Realiza una petición JSON-RPC a Odoo
 */
async function jsonRpc(url: string, params: Record<string, any>): Promise<any> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({
      jsonrpc: '2.0',
      method: 'call',
      params: params,
      id: Math.floor(Math.random() * 1000000000)
    });

    const protocol = url.startsWith('https') ? https : http;
    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
      }
    };

    const req = protocol.request(url, options, (res) => {
      let body: string = '';
      res.on('data', (chunk: string) => { body += chunk; });
      res.on('end', () => {
        try {
          const response: JsonRpcResponse = JSON.parse(body);
          if (response.error) {
            reject(new Error(`Error JSON-RPC: ${JSON.stringify(response.error)}`));
          } else {
            resolve(response.result);
          }
        } catch (e: any) {
          reject(new Error(`Error parseando respuesta: ${e.message}`));
        }
      });
    });

    req.on('error', (e: Error) => { reject(e); });
    req.write(data);
    req.end();
  });
}

/**
 * Autentica en Odoo y devuelve el uid del usuario
 */
async function authenticate(): Promise<number> {
  const params = {
    service: 'common',
    method: 'login',
    args: [ODOO_CONFIG.db, ODOO_CONFIG.username, ODOO_CONFIG.password]
  };
  
  const uid: number = await jsonRpc(`${ODOO_CONFIG.url}/jsonrpc`, params);
  return uid;
}

/**
 * Busca la ubicación por nombre
 */
async function findLocationByName(uid: number): Promise<OdooLocation[]> {
  const params = {
    service: 'object',
    method: 'execute_kw',
    args: [
      ODOO_CONFIG.db,
      uid,
      ODOO_CONFIG.password,
      'stock.location',
      'search_read',
      [[['name', '=', LOCATION_NAME]]],
      { fields: ['id', 'name', 'complete_name'], limit: 1 }
    ]
  };
  
  return await jsonRpc(`${ODOO_CONFIG.url}/jsonrpc`, params);
}

/**
 * Lista productos en una ubicación específica
 */
async function listProductsInLocation(uid: number, locationId: number): Promise<OdooQuant[]> {
  const params = {
    service: 'object',
    method: 'execute_kw',
    args: [
      ODOO_CONFIG.db,
      uid,
      ODOO_CONFIG.password,
      'stock.quant',
      'search_read',
      [[['location_id', '=', locationId]]],
      { 
        fields: ['product_id', 'quantity', 'product_uom_id', 'location_id'],
        limit: 1000 // Ajusta según necesites
      }
    ]
  };
  
  return await jsonRpc(`${ODOO_CONFIG.url}/jsonrpc`, params);
}

/**
 * Formatea y muestra los resultados
 */
function displayResults(products: OdooQuant[], locationInfo: OdooLocation[]): void {
  console.log('\n' + '='.repeat(60));
  console.log(`📦 Productos en ubicación: ${locationInfo[0].complete_name || locationInfo[0].name}`);
  console.log('='.repeat(60) + '\n');
  
  if (!products || products.length === 0) {
    console.log('❌ No se encontraron productos en esta ubicación.');
    return;
  }
  
  // Agrupar por producto usando un Map tipado
  const productMap = new Map<string, ProductAggregate>();
  
  products.forEach((item: OdooQuant) => {
    // Validar y extraer nombre del producto (many2one)
    const productName = item.product_id ? item.product_id[1] : 'Producto desconocido';
    const quantity = item.quantity || 0;
    const uom = item.product_uom_id ? item.product_uom_id[1] : 'Unidades';
    
    if (productMap.has(productName)) {
      const existing = productMap.get(productName)!;
      existing.quantity += quantity;
    } else {
      productMap.set(productName, { quantity, uom });
    }
  });
  
  // Mostrar productos ordenados por nombre
  const sortedProducts = Array.from(productMap.entries()).sort((a, b) => 
    a[0].localeCompare(b[0])
  );
  
  sortedProducts.forEach(([name, data]) => {
    console.log(`• ${name}: ${data.quantity} ${data.uom}`);
  });
  
  console.log('\n' + '-'.repeat(60));
  console.log(`Total de productos distintos: ${productMap.size}`);
  console.log('-'.repeat(60) + '\n');
}

// ==========================================
// Función Principal
// ==========================================

async function main(): Promise<void> {
  try {
    console.log('🔄 Conectando a Odoo...');
    
    // Autenticar
    const uid: number = await authenticate();
    console.log(`✅ Autenticación exitosa. UID: ${uid}`);
    
    // Buscar ubicación
    const locationInfo: OdooLocation[] = await findLocationByName(uid);
    
    if (!locationInfo || locationInfo.length === 0) {
      console.log(`❌ No se encontró la ubicación "${LOCATION_NAME}".`);
      console.log('💡 Verifica que el nombre de la ubicación sea exactamente "WH/Stock".');
      return;
    }
    
    console.log(`📍 Ubicación encontrada: ${locationInfo[0].complete_name || locationInfo[0].name}`);
    
    // Listar productos
    const products: OdooQuant[] = await listProductsInLocation(uid, locationInfo[0].id);
    displayResults(products, locationInfo);
    
  } catch (error: any) {
    console.error('\n❌ Error:', error.message);
    console.error('\n💡 Posibles soluciones:');
    console.error('  • Verifica las credenciales de conexión');
    console.error('  • Asegúrate de que la URL de Odoo sea correcta');
    console.error('  • Comprueba que la ubicación WH/Stock exista');
    console.error('  • Revisa los permisos del usuario en Odoo');
    process.exit(1);
  }
}

// Ejecutar script
main();
