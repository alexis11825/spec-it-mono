/* Genera un fragmento HTML autocontenido (solo body) para previsualizar como Artifact:
   CSS inline + imágenes embebidas como data URIs */
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const page = fs.readFileSync(path.join(DIR, 'expresssolutions-replica', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(DIR, 'expresssolutions-replica', 'styles.css'), 'utf8');

const body = page.split('<body>')[1].split('</body>')[0];

const mime = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const cache = new Map();
const inlined = body.replace(/src="(assets\/img\/[^"]+)"/g, (m, rel) => {
  if (cache.has(rel)) return `src="${cache.get(rel)}"`;
  const abs = path.join(DIR, 'expresssolutions-replica', rel.replace(/\//g, path.sep));
  const buf = fs.readFileSync(abs);
  const uri = `data:${mime[path.extname(abs)]};base64,${buf.toString('base64')}`;
  cache.set(rel, uri);
  return `src="${uri}"`;
});

const fragment = `<style>\n${css}\n</style>\n${inlined}`;
const out = path.join(DIR, 'expresssolutions-replica', 'preview.html');
fs.writeFileSync(out, fragment, 'utf8');
console.log('preview.html escrito:', (fragment.length / 1024).toFixed(0), 'KB,', cache.size, 'imágenes embebidas');
