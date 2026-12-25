#!/usr/bin/env node
/**
 * Crea o actualiza el Secret `ecommerce-secrets` del namespace `ecommerce`
 * a partir de un fichero .env (por defecto `.env`).
 *
 * Uso:
 *   node scripts/k8s-secret.mjs --env-file .env.staging --dry-run
 *   node scripts/k8s-secret.mjs --env-file .env.staging
 *
 * - Valida que las claves requeridas por los manifiestos existan y no sean
 *   CHANGE_ME (o estén vacías) antes de tocar el clúster.
 * - `--dry-run` valida y lista las claves sin llamar a kubectl ni imprimir
 *   valores.
 * - Sin `--dry-run`, el manifest viaja por stdin a `kubectl apply -f -`; no
 *   se escribe ningún fichero con secretos en disco.
 *
 * Requisito previo: `kubectl apply -f k8s/namespace.yaml` (namespace `ecommerce`).
 */
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import dotenv from 'dotenv';

const NAMESPACE = 'ecommerce';
const NOMBRE_SECRET = 'ecommerce-secrets';

const CLAVES_REQUERIDAS = [
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'DB_USERNAME',
  'DB_PASSWORD',
  'REDIS_PASSWORD',
  'ODOO_URL',
  'ODOO_DB',
  'ODOO_USER',
  'ODOO_API_KEY',
  'ENZONA_MERCHANT_UUID',
  'ENZONA_API_KEY',
  'ENZONA_SECRET',
  'CONSUMER_KEY',
  'CONSUMER_SECRET',
  'SEED_USER_PASSWORD',
  'GRAFANA_ADMIN_PASSWORD',
];

// Solo se incluyen si están definidas y con valor real (p. ej. durante una rotación).
const CLAVES_OPCIONALES = [
  'JWT_SECRET_PREVIOUS',
  'JWT_REFRESH_SECRET_PREVIOUS',
];

function parsearArgumentos(argv) {
  const opciones = { envFile: '.env', dryRun: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--env-file') {
      opciones.envFile = argv[++i] ?? '';
    } else if (arg.startsWith('--env-file=')) {
      opciones.envFile = arg.slice('--env-file='.length);
    } else if (arg === '--dry-run') {
      opciones.dryRun = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Uso: node scripts/k8s-secret.mjs [--env-file .env] [--dry-run]\n' +
          'Crea/actualiza el Secret ecommerce-secrets en el namespace ecommerce.',
      );
      process.exit(0);
    } else {
      console.error(`Argumento no reconocido: ${arg}`);
      process.exit(2);
    }
  }

  if (!opciones.envFile) {
    console.error('--env-file requiere una ruta');
    process.exit(2);
  }

  return opciones;
}

function leerValores(envFile) {
  let contenido;
  try {
    contenido = readFileSync(envFile, 'utf8');
  } catch {
    console.error(`No se pudo leer el fichero de entorno: ${envFile}`);
    process.exit(1);
  }
  // Las variables de entorno no vacías tienen prioridad sobre el fichero
  // (útil para sobreescribir DB_HOST/REDIS_HOST sin editarlo). Las vacías se
  // ignoran para no tapar el valor del fichero con una variable heredada vacía.
  const valores = dotenv.parse(contenido);
  for (const clave of [...CLAVES_REQUERIDAS, ...CLAVES_OPCIONALES]) {
    const desdeEntorno = process.env[clave];
    if (desdeEntorno && desdeEntorno.trim()) valores[clave] = desdeEntorno;
  }
  return valores;
}

function construirDatos(valores) {
  const faltantes = [];
  const placeholders = [];
  const datos = {};

  for (const clave of CLAVES_REQUERIDAS) {
    const valor = valores[clave] ?? '';
    const limpio = valor.trim();
    if (!limpio) {
      faltantes.push(clave);
    } else if (limpio.toUpperCase() === 'CHANGE_ME') {
      placeholders.push(clave);
    } else {
      datos[clave] = valor;
    }
  }

  for (const clave of CLAVES_OPCIONALES) {
    const valor = valores[clave] ?? '';
    const limpio = valor.trim();
    if (!limpio) continue;
    if (limpio.toUpperCase() === 'CHANGE_ME') {
      placeholders.push(clave);
    } else {
      datos[clave] = valor;
    }
  }

  if (faltantes.length || placeholders.length) {
    if (faltantes.length) {
      console.error(
        `Claves requeridas ausentes o vacías: ${faltantes.join(', ')}`,
      );
    }
    if (placeholders.length) {
      console.error(`Claves con valor CHANGE_ME: ${placeholders.join(', ')}`);
    }
    console.error('Corrige el fichero de entorno antes de crear el Secret.');
    process.exit(1);
  }

  return datos;
}

function construirManifest(datos) {
  const lineas = [
    'apiVersion: v1',
    'kind: Secret',
    'metadata:',
    `  name: ${NOMBRE_SECRET}`,
    `  namespace: ${NAMESPACE}`,
    'type: Opaque',
    'stringData:',
  ];
  for (const [clave, valor] of Object.entries(datos)) {
    lineas.push(`  ${clave}: ${JSON.stringify(String(valor))}`);
  }
  return `${lineas.join('\n')}\n`;
}

function main() {
  const { envFile, dryRun } = parsearArgumentos(process.argv.slice(2));
  const valores = leerValores(envFile);
  const datos = construirDatos(valores);
  const claves = Object.keys(datos);

  if (dryRun) {
    console.log('Simulación (--dry-run): no se llama a kubectl.');
    console.log(`Fichero de entorno: ${envFile}`);
    console.log(`Secret: ${NAMESPACE}/${NOMBRE_SECRET}`);
    console.log(`Claves validadas (${claves.length}): ${claves.join(', ')}`);
    return;
  }

  const manifest = construirManifest(datos);
  const resultado = spawnSync('kubectl', ['apply', '-f', '-'], {
    input: manifest,
    stdio: ['pipe', 'inherit', 'inherit'],
    encoding: 'utf8',
  });

  if (resultado.error) {
    console.error(
      `No se pudo ejecutar kubectl: ${resultado.error.message}. ` +
        'Instala kubectl y configura el kubeconfig, o usa --dry-run para validar solo.',
    );
    process.exit(1);
  }
  process.exit(resultado.status ?? 1);
}

main();
