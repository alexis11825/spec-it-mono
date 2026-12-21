#!/usr/bin/env node
/**
 * Preflight de configuración por entorno (Fase 4.5).
 *
 * Verifica un fichero .env de staging/producción ANTES de desplegar:
 *   - variables críticas presentes y no vacías
 *   - sin localhost / 127.0.0.1 / 0.0.0.0 / *.local en URLs públicas
 *   - sin CORS_ORIGINS="*"
 *   - sin *_REJECT_UNAUTHORIZED=false
 *
 * Uso:
 *   node scripts/validate-env.mjs .env.staging
 *   node scripts/validate-env.mjs .env.production
 *
 * Salida: lista de errores y exit code 1 si hay alguno.
 */

import { readFileSync } from 'node:fs';

const archivo = process.argv[2];
if (!archivo) {
  console.error('Uso: node scripts/validate-env.mjs <ruta-al-.env>');
  process.exit(1);
}

let contenido;
try {
  contenido = readFileSync(archivo, 'utf8');
} catch {
  console.error(`No se pudo leer ${archivo}`);
  process.exit(1);
}

const env = {};
for (const linea of contenido.split(/\r?\n/)) {
  const limpia = linea.trim();
  if (!limpia || limpia.startsWith('#')) continue;
  const idx = limpia.indexOf('=');
  if (idx === -1) continue;
  const clave = limpia.slice(0, idx).trim();
  const valor = limpia.slice(idx + 1).trim();
  env[clave] = valor;
}

const entorno = env.NODE_ENV || '(sin NODE_ENV)';
const esDespliegue = entorno === 'staging' || entorno === 'production';
const errores = [];
const avisos = [];

const requeridas = [
  'NODE_ENV',
  'DB_HOST',
  'DB_PORT',
  'DB_USERNAME',
  'DB_PASSWORD',
  'DB_NAME',
  'REDIS_HOST',
  'REDIS_PORT',
  'CORS_ORIGINS',
  'FRONTEND_URL',
  'PAYMENT_WEBHOOK_URL',
  'PRODUCT_SERVICE_URL',
  'ORDER_SERVICE_URL',
  'PAYMENT_SERVICE_URL',
  'INVENTORY_SERVICE_URL',
  'NOTIFICATION_SERVICE_URL',
];

const urlsPublicas = ['CORS_ORIGINS', 'FRONTEND_URL', 'PAYMENT_WEBHOOK_URL'];
const urlsInternas = [
  'PRODUCT_SERVICE_URL',
  'ORDER_SERVICE_URL',
  'PAYMENT_SERVICE_URL',
  'INVENTORY_SERVICE_URL',
  'NOTIFICATION_SERVICE_URL',
];

const esHostLocal = valor => {
  if (!valor) return true;
  try {
    const host = new URL(valor).hostname.toLowerCase();
    return ['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(host) || host.endsWith('.local');
  } catch {
    return true;
  }
};

for (const clave of requeridas) {
  if (!env[clave]) {
    errores.push(`${clave} está vacía o no definida`);
  }
}

if (env.CORS_ORIGINS) {
  const origenes = env.CORS_ORIGINS.split(',').map(o => o.trim()).filter(Boolean);
  if (origenes.includes('*')) errores.push('CORS_ORIGINS contiene "*" (no permitido fuera de desarrollo)');
  for (const origen of origenes) {
    if (esHostLocal(origen)) errores.push(`CORS_ORIGINS contiene un origen no público: ${origen}`);
  }
}

if (esDespliegue) {
  for (const clave of urlsPublicas) {
    if (env[clave] && clave !== 'CORS_ORIGINS' && esHostLocal(env[clave])) {
      errores.push(`${clave} apunta a un host local/privado: ${env[clave]}`);
    }
  }
  for (const clave of urlsInternas) {
    if (env[clave] && (env[clave].includes('localhost') || env[clave].includes('127.0.0.1'))) {
      errores.push(
        `${clave} apunta a localhost (${env[clave]}); en ${entorno} debe usar el nombre interno del servicio`,
      );
    }
  }
  for (const [clave, valor] of Object.entries(env)) {
    if (clave.endsWith('_REJECT_UNAUTHORIZED') && valor === 'false') {
      errores.push(`${clave}=false deshabilita la verificación SSL en ${entorno}`);
    }
  }
  if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    errores.push('NODE_TLS_REJECT_UNAUTHORIZED=0 deshabilita la verificación SSL');
  }
} else {
  avisos.push(`NODE_ENV=${entorno}: no es un entorno desplegado; solo se valida lo básico`);
}

// Avisos de secretos que deben rellenarse antes de desplegar
for (const clave of ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'SEED_USER_PASSWORD']) {
  if (!env[clave]) avisos.push(`${clave} vacía (¿se inyecta desde el gestor de secretos?)`);
}
if (entorno === 'production' && env.ENZONA_MOCK === 'true') {
  errores.push('ENZONA_MOCK=true no está permitido en producción');
}

console.log(`== Preflight de ${archivo} (NODE_ENV=${entorno}) ==`);
if (avisos.length) {
  console.log('\nAvisos:');
  for (const aviso of avisos) console.log(`  - ${aviso}`);
}
if (errores.length) {
  console.error('\nErrores:');
  for (const error of errores) console.error(`  ✖ ${error}`);
  console.error(`\n${errores.length} error(es). No despliegues con esta configuración.`);
  process.exit(1);
}
console.log('\n✔ Configuración válida para despliegue.');