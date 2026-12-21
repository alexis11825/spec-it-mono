#!/usr/bin/env node
/**
 * Restauración verificable de PostgreSQL (Fase 4.4) — versión Node
 * multiplataforma (Windows / Linux), sin dependencia de gzip ni bash.
 *
 * - Crea una base LIMPIA (dropdb + createdb) con el nombre indicado.
 * - Restaura el dump (.sql.gz o .sql) y cuenta los errores de psql.
 * - Verifica tablas y filas de las tablas críticas.
 * - Si se pasa --verify-against <db_origen>, compara los conteos.
 *
 * Uso:
 *   node scripts/restore-postgres.mjs <dump.sql.gz> [db_destino] [--verify-against ecommerce]
 *
 * Ejemplo:
 *   node scripts/restore-postgres.mjs backups/20261219/postgres_x.sql.gz \
 *     ecommerce_restore_test --verify-against ecommerce
 *
 * Requiere: psql, createdb, dropdb en el PATH (cliente PostgreSQL 15) y Node 18+.
 * Credenciales: PG* del entorno o las DB_* del .env del proyecto.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const posicionales = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--verify-against');
const idxVerify = args.indexOf('--verify-against');
const contra = idxVerify >= 0 ? args[idxVerify + 1] : null;

const backupFile = posicionales[0];
const targetDb = posicionales[1] || 'ecommerce_restore_test';

if (!backupFile) {
  console.error('Uso: node scripts/restore-postgres.mjs <dump.sql.gz> [db_destino] [--verify-against <db_origen>]');
  process.exit(1);
}
if (!existsSync(backupFile)) {
  console.error(`ERROR: no existe el fichero ${backupFile}`);
  process.exit(1);
}

// Cargar .env del proyecto sin sobrescribir variables ya definidas
const envPath = '.env';
if (existsSync(envPath)) {
  for (const linea of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith('#')) continue;
    const i = limpia.indexOf('=');
    if (i === -1) continue;
    const clave = limpia.slice(0, i).trim();
    const valor = limpia.slice(i + 1).trim();
    if (!(clave in process.env)) process.env[clave] = valor;
  }
}

const pgEnv = {
  ...process.env,
  PGHOST: process.env.PGHOST || process.env.DB_HOST || 'localhost',
  PGPORT: process.env.PGPORT || process.env.DB_PORT || '5432',
  PGUSER: process.env.PGUSER || process.env.DB_USERNAME || 'postgres',
};
if (!pgEnv.PGPASSWORD && process.env.DB_PASSWORD) pgEnv.PGPASSWORD = process.env.DB_PASSWORD;

const baseTrabajo = process.env.DB_NAME || 'ecommerce';

function run(cmd, cmdArgs, extra = {}) {
  const res = spawnSync(cmd, cmdArgs, {
    env: pgEnv,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 512,
    windowsHide: true,
    ...extra,
  });
  if (res.error) {
    console.error(`ERROR ejecutando ${cmd}: ${res.error.message}`);
    console.error('¿Están psql/createdb/dropdb en el PATH?');
    process.exit(1);
  }
  return res;
}

console.log('== Restauración verificable de PostgreSQL ==');
console.log(`Dump:    ${backupFile}`);
console.log(`Destino: ${pgEnv.PGUSER}@${pgEnv.PGHOST}:${pgEnv.PGPORT}/${targetDb} (se crea desde cero)`);

if (targetDb === baseTrabajo) {
  console.error(`ERROR: el destino no puede ser la base de trabajo (${targetDb}). Usa otra (p. ej. ecommerce_restore_test).`);
  process.exit(1);
}

console.log(`[1/5] Eliminando ${targetDb} si existía...`);
run('dropdb', ['--if-exists', targetDb]);

console.log(`[2/5] Creando base limpia ${targetDb}...`);
const creada = run('createdb', [targetDb]);
if (creada.status !== 0) {
  console.error(`No se pudo crear ${targetDb}: ${creada.stderr}`);
  process.exit(1);
}

console.log('[3/5] Restaurando dump...');
const bytes = readFileSync(backupFile);
const esGzip = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
const sql = (esGzip ? gunzipSync(bytes) : bytes).toString('utf8');
console.log(`      Formato: ${esGzip ? 'gzip' : 'sql'} · ${(bytes.length / 1024).toFixed(1)} KB comprimidos · ${(sql.length / 1024).toFixed(1)} KB SQL`);

const restauracion = run('psql', ['-d', targetDb, '-v', 'ON_ERROR_STOP=0', '-q'], { input: sql });
const salida = `${restauracion.stdout || ''}\n${restauracion.stderr || ''}`;
const errores = salida.split(/\r?\n/).filter(l => /^psql:.*ERROR/.test(l));
console.log(`      psql exit=${restauracion.status} · líneas ERROR=${errores.length}`);
if (errores.length > 0) {
  console.log('      Primeros errores (revisar si son esperados, p. ej. extensiones):');
  for (const e of errores.slice(0, 5)) console.log(`        ${e}`);
}

console.log('[4/5] Verificando contenido...');
const q = (sqlQuery, db) => run('psql', ['-d', db, '-tAc', sqlQuery]).stdout.trim();

const tablas = q("SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'", targetDb);
console.log(`      Tablas en public: ${tablas}`);

const criticas = ['users', 'products', 'orders', 'order_items', 'payments', 'inventory_items', 'outbox_mensaje', 'migrations'];
for (const t of criticas) {
  // psql -tA devuelve booleanos como 't'/'f', no 'true'/'false'.
  const existe = q(`SELECT to_regclass('public.${t}') IS NOT NULL`, targetDb) === 't';
  if (!existe) {
    console.log(`      ${t}: (tabla no presente en el dump)`);
    continue;
  }
  const n = q(`SELECT count(*) FROM ${t}`, targetDb);
  let sufijo = '';
  if (contra) {
    const origen = q(`SELECT count(*) FROM ${t}`, contra);
    sufijo = origen === n ? ` = origen (${origen}) ✔` : ` ≠ origen (${origen}) ✖`;
  }
  console.log(`      ${t}: ${n} filas${sufijo}`);
}

console.log('[5/5] Resultado...');
if (restauracion.status !== 0) {
  console.error(`ADVERTENCIA: psql terminó con ${restauracion.status}; revisa los errores anteriores.`);
  process.exit(2);
}

console.log('');
console.log(`✔ Restauración completada en ${targetDb}.`);
console.log('  Registra la fecha y el resultado en docs/operacion/BACKUP_RESTORE.md.');
console.log(`  Limpieza: dropdb ${targetDb}`);