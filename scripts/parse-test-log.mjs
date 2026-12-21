/**
 * Resumen por proyecto a partir del log de `nx run-many --target=test --all`.
 *
 * Uso: node scripts/parse-test-log.mjs <ruta-al-log>
 * Imprime, por proyecto: suites, tests, tiempo y si Jest reportó umbrales de
 * cobertura incumplidos; al final, las tareas fallidas.
 */
import { readFileSync } from 'node:fs';

const raw = readFileSync(process.argv[2] ?? 'logs-3.1-final.log', 'utf8');
// Los logs de Nx/Jest traen códigos ANSI; se eliminan para poder parsear.
const plain = raw.replace(/\x1b\[[0-9;]*m/g, '');
const lines = plain.split(/\r?\n/);

let proj = '';
let suites = '';
let tests = '';
for (const l of lines) {
  const m = l.match(/^>\s*nx run (\S+):test/);
  if (m) {
    proj = m[1];
    suites = '';
    tests = '';
    continue;
  }
  if (/^Test Suites:/.test(l)) suites = l.replace(/^Test Suites:\s*/, '').trim();
  else if (/^Tests:/.test(l)) tests = l.replace(/^Tests:\s*/, '').trim();
  else if (/^Time:/.test(l)) {
    const time = l.replace(/^Time:\s*/, '').trim();
    console.log(`${proj} | suites: ${suites} | tests: ${tests} | time: ${time}`);
  }
  const thr = l.match(/Jest: .*coverage threshold.*not met.*/);
  if (thr) console.log(`  !! ${proj}: ${thr[0]}`);
}

const fails = plain.match(/Failed tasks:[\s\S]*?(?=\n\n|$)/);
console.log(fails ? `\n${fails[0].trim()}` : '\nSin Failed tasks');