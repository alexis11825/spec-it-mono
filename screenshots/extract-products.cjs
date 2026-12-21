const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 960 });
  await page.goto('https://expresssolutions.com/productos/', { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 1500));

  const data = await page.evaluate(() => {
    const grid = document.querySelector('ul.products');
    const items = [...grid.children].map((li) => {
      const q = (s) => li.querySelector(s);
      const txt = (s) => (q(s)?.innerText || '').trim().replace(/\s+/g, ' ');
      const badgeEl = [...li.querySelectorAll('*')].find(
        (n) => n.children.length === 0 && /^-\d+%$/.test((n.innerText || '').trim())
      );
      const cats = (li.className.match(/product_cat-([a-z0-9-]+)/g) || []).map((c) => c.replace('product_cat-', ''));
      return {
        name: txt('h2'),
        price: txt('.price ins') || txt('.price'),
        oldPrice: (() => {
          const del = q('.price del');
          return del ? del.innerText.trim() : null;
        })(),
        badge: badgeEl ? badgeEl.innerText.trim() : null,
        bought: txt('.es-amz-bought'),
        delivery: txt('.es-amz-delivery'),
        img: q('img')?.src || null,
        rating: q('.star-rating, [class*="rating"]')?.getAttribute('aria-label') || null,
        cats,
        link: q('a')?.getAttribute('href') || null,
      };
    });

    const asideCats = [...document.querySelectorAll('.es-shop-cat')].map((a) => ({
      name: a.innerText.trim(),
      img: a.querySelector('img')?.src || null,
    }));

    const toolbar = document.querySelector('.es-shop-barra')?.innerText.trim().replace(/\s+/g, ' ') || null;
    const crumbs = document.querySelector('.es-shop-crumbs')?.innerText.trim().replace(/\s+/g, ' ') || null;
    const count = document.querySelector('.woocommerce-result-count')?.innerText.trim() || null;
    const sort = [...document.querySelectorAll('.es-shop-barra select option')].map((o) => o.innerText.trim());
    const pagination = document.querySelector('.woocommerce-pagination')?.innerText.trim().replace(/\s+/g, ' ') || null;

    return { items, asideCats, toolbar, crumbs, count, sort, pagination };
  });

  const dir = path.join(__dirname, 'expresssolutions-replica', 'assets', 'img');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'products.json'), JSON.stringify(data, null, 2), 'utf8');

  // descargar imágenes de producto y de categoría
  const dl = async (url, file) => {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://expresssolutions.com/' } });
    if (!r.ok) { console.log('FAIL', r.status, url); return; }
    const buf = Buffer.from(await r.arrayBuffer());
    fs.writeFileSync(path.join(dir, file), buf);
    console.log('ok', file, buf.length);
  };

  let i = 0;
  for (const it of data.items.slice(0, 16)) {
    if (!it.img) continue;
    const ext = it.img.split('.').pop().split('?')[0];
    await dl(it.img, `p${String(++i).padStart(2, '0')}.${ext}`);
    it.localImg = `assets/img/p${String(i).padStart(2, '0')}.${ext}`;
  }
  let c = 0;
  for (const cat of data.asideCats.slice(0, 8)) {
    if (!cat.img) continue;
    const ext = cat.img.split('.').pop().split('?')[0];
    await dl(cat.img, `cat${String(++c).padStart(2, '0')}.${ext}`);
    cat.localImg = `assets/img/cat${String(c).padStart(2, '0')}.${ext}`;
  }

  fs.writeFileSync(path.join(__dirname, 'products.json'), JSON.stringify(data, null, 2), 'utf8');
  console.log('---');
  console.log('items:', data.items.length, 'cats:', data.asideCats.length);
  console.log('count:', data.count, '| pagination:', data.pagination, '| sort:', data.sort.join(' / '));
  console.log(JSON.stringify(data.items.slice(0, 4), null, 1));
  await browser.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
