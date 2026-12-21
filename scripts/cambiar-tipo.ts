import axios from 'axios';

// ================= CONFIGURACIÓN =================
const ODOO_URL = 'http://<TU_IP_O_DOMINIO>:8069'; // Ej: http://localhost:8069
const ODOO_DB = '<NOMBRE_DE_TU_BASE_DE_DATOS>';
const ODOO_USER = '<TU_USUARIO>'; // Recomendado: admin
const ODOO_PASSWORD = '<TU_CONTRASEÑA>';

// Nombre exacto de la ubicación. Si tu Odoo está en español, suele ser 'ALM/Stock'
const LOCATION_NAME = 'WH/Stock'; 

const BATCH_SIZE = 100; 
// =================================================

interface OdooJsonRpcResponse {
    result?: any;
    error?: {
        code: number;
        message: string;
        data: { name: string; debug: string; message: string; }
    };
}

async function odooJsonRpc(service: string, method: string, args: any[]) {
    const url = `${ODOO_URL}/jsonrpc`;
    const params = { service, method, args };

    try {
        const response = await axios.post<OdooJsonRpcResponse>(url, {
            jsonrpc: '2.0', method: 'call', params: params, id: Math.floor(Math.random() * 1000000),
        });

        if (response.data.error) {
            const err = response.data.error;
            console.error(`Error de Odoo [${err.code}]: ${err.message}`);
            throw new Error(err.data.message);
        }
        return response.data.result;
    } catch (error) {
        console.error('Error en la petición HTTP:', error);
        throw error;
    }
}

async function main() {
    console.log('Iniciando sesión en Odoo...');
    const uid = await odooJsonRpc('common', 'authenticate', [ODOO_DB, ODOO_USER, ODOO_PASSWORD, {}]);
    if (!uid) throw new Error('Credenciales inválidas.');
    console.log(`Sesión iniciada. UID: ${uid}`);

    // 1. Buscar el ID de la ubicación WH/Stock
    console.log(`Buscando la ubicación '${LOCATION_NAME}'...`);
    const locationIds = await odooJsonRpc('object', 'execute_kw', [
        ODOO_DB, uid, ODOO_PASSWORD,
        'stock.location', 'search',
        [[['complete_name', '=', LOCATION_NAME]]],
        { limit: 1 }
    ]);

    if (locationIds.length === 0) {
        console.error(`No se encontró la ubicación '${LOCATION_NAME}'. ¿Está bien escrito? (Prueba con 'ALM/Stock' si está en español)`);
        process.exit(1);
    }
    const locationId = locationIds[0];
    console.log(`Ubicación encontrada. ID: ${locationId}`);

    // 2. Buscar productos (product.product) que tengan stock en esa ubicación
    console.log('Buscando productos con stock en esa ubicación...');
    const quants = await odooJsonRpc('object', 'execute_kw', [
        ODOO_DB, uid, ODOO_PASSWORD,
        'stock.quant', 'search_read',
        [[['location_id', '=', locationId]]],
        { fields: ['product_id'], limit: 0 } // Traer todos los quants
    ]);

    if (quants.length === 0) {
        console.log('No hay productos en esa ubicación. ¡Fin del script!');
        return;
    }

    // Extraer los IDs de los productos únicos (eliminando duplicados)
    const productProductIds = [...new Set(quants.map((q: any) => q.product_id[0]))];
    console.log(`Se encontraron ${productProductIds.length} productos distintos en ${LOCATION_NAME}.`);

    // 3. Filtrar: Obtener solo las plantillas (product.template) que sean actualmente 'consu'
    console.log('Filtrando productos que sean actualmente Consumibles...');
    const products = await odooJsonRpc('object', 'execute_kw', [
        ODOO_DB, uid, ODOO_PASSWORD,
        'product.product', 'search_read',
        [[['id', 'in', productProductIds], ['type', '=', 'consu']]],
        { fields: ['product_tmpl_id'] }
    ]);

    if (products.length === 0) {
        console.log('Todos los productos en esa ubicación ya son de tipo Almacenable o Servicio. ¡Nada que hacer!');
        return;
    }

    // Extraer los IDs de las plantillas únicas
    const templateIds = [...new Set(products.map((p: any) => p.product_tmpl_id[0]))];
    console.log(`Se actualizarán ${templateIds.length} productos de 'Consumible' a 'Almacenable'.`);

    // 4. Actualizar las plantillas en bloques
    let updatedCount = 0;
    for (let i = 0; i < templateIds.length; i += BATCH_SIZE) {
        const chunk = templateIds.slice(i, i + BATCH_SIZE);
        try {
            await odooJsonRpc('object', 'execute_kw', [
                ODOO_DB, uid, ODOO_PASSWORD,
                'product.template', 'write',
                [chunk, { type: 'product' }] // Cambiar a almacenable
            ]);
            updatedCount += chunk.length;
            console.log(`Progreso: ${updatedCount} / ${templateIds.length} productos actualizados...`);
        } catch (error) {
            console.error(`Error al actualizar el bloque. Continuando...`);
        }
    }

    console.log(`\n¡Proceso finalizado! Se actualizaron ${updatedCount} de ${templateIds.length} productos.`);
}

main().catch(err => console.error('Error fatal:', err));
