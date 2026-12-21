/**
 * Compila src/tailwind.css a assets/css/styles.css usando la API de Tailwind v4.
 * No requiere la CLI ni conexión: usa el paquete tailwindcss del monorepo.
 *
 * Uso: node tools/build-css.js
 */
const fs = require('fs');
const path = require('path');
const { compile } = require('tailwindcss');

const RAIZ = path.resolve(__dirname, '..');
const ENTRADA = path.join(RAIZ, 'src', 'tailwind.css');
const SALIDA = path.join(RAIZ, 'assets', 'css', 'styles.css');
const HTML = path.join(RAIZ, 'index.html');

/** Extrae los nombres de clase usados en el HTML (los necesita el escáner de Tailwind). */
function candidatos(html) {
  const clases = new Set();
  for (const m of html.matchAll(/class="([^"]*)"/g)) {
    for (const c of m[1].split(/\s+/)) {
      if (c && !c.includes('{') && !c.includes('}')) clases.add(c);
    }
  }
  return [...clases];
}

const resolverHoja = (id, basePath) => {
  let p;
  if (id === 'tailwindcss') p = require.resolve('tailwindcss/index.css');
  else if (id.startsWith('tailwindcss/')) p = require.resolve(`tailwindcss/${id.slice('tailwindcss/'.length)}`);
  else p = path.resolve(path.dirname(basePath), id);
  return { path: p, base: path.dirname(p), content: fs.readFileSync(p, 'utf8') };
};

(async () => {
  if (!fs.existsSync(HTML)) {
    throw new Error('Falta index.html: ejecuta antes «node tools/build.js»');
  }

  const compilador = await compile(fs.readFileSync(ENTRADA, 'utf8'), {
    base: RAIZ,
    loadStylesheet: async (id, basePath) => resolverHoja(id, basePath),
  });

  const lista = candidatos(fs.readFileSync(HTML, 'utf8'));
  const css = compilador.build(lista);

  fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
  fs.writeFileSync(SALIDA, css, 'utf8');

  console.log(`styles.css generado: ${(css.length / 1024).toFixed(1)} KB (${lista.length} clases)`);
})().catch((e) => {
  console.error('Error al compilar el CSS:', e);
  process.exit(1);
});
