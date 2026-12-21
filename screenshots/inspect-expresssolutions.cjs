/* Extrae la especificación de diseño de la página capturada */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const URL = 'https://expresssolutions.com/productos/';

const pick = (el, props) => {
  if (!el) return null;
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  const out = {};
  for (const p of props) out[p] = cs[p];
  out._rect = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  out._tag = el.tagName.toLowerCase();
  out._cls = (el.className || '').toString().slice(0, 160);
  out._text = (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 90);
  return out;
};

const BOX = ['backgroundColor', 'backgroundImage', 'color', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'borderRadius', 'padding', 'margin', 'boxShadow', 'border', 'display', 'gap', 'gridTemplateColumns', 'justifyContent', 'alignItems', 'maxWidth', 'textAlign', 'letterSpacing', 'textTransform'];

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 960 });
  await page.setExtraHTTPHeaders({ 'Accept-Language': 'es-ES,es;q=0.9' });
  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 2000));

  const spec = await page.evaluate((BOX) => {
    const pickIn = (el, props) => {
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const out = {};
      for (const p of props) out[p] = cs[p];
      out._rect = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      out._tag = el.tagName.toLowerCase();
      out._cls = (el.className || '').toString().slice(0, 160);
      out._text = (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 90);
      return out;
    };

    const header = document.querySelector('header');
    const headerInner = header?.firstElementChild;

    // localizar la rejilla de productos: contenedor con muchas tarjetas
    const cards = [...document.querySelectorAll('article, li, div')].filter((el) => {
      const h2 = el.querySelector('h2');
      return h2 && el.querySelector('img') && el.getBoundingClientRect().width > 150 && el.getBoundingClientRect().width < 420;
    });
    // quedarse con las tarjetas de menor profundidad relativa (no contenedores)
    const cardEl = cards.sort((a, b) => a.getBoundingClientRect().width - b.getBoundingClientRect().width)[3] || cards[0];
    const grid = cardEl?.parentElement;
    const gridParent = grid?.parentElement;

    const cardInfo = cardEl
      ? {
          card: pickIn(cardEl, BOX),
          img: pickIn(cardEl.querySelector('img'), BOX),
          title: pickIn(cardEl.querySelector('h2, h3, a'), BOX),
          prices: [...cardEl.querySelectorAll('span, div, p, strong, b')]
            .filter((el) => /S\$|\$\s?\d|CUP|USD|€/.test(el.innerText || '') && (el.innerText || '').length < 30)
            .slice(0, 6)
            .map((el) => pickIn(el, ['color', 'fontSize', 'fontWeight', 'textDecorationLine', 'backgroundColor', 'borderRadius', 'padding', 'fontFamily'])),
          buttons: [...cardEl.querySelectorAll('button, a')].filter((b) => (b.innerText || '').trim()).slice(0, 4).map((b) => pickIn(b, BOX)),
          badges: [...cardEl.querySelectorAll('span, div, p')]
            .filter((el) => /%|\boff\b|nuevo|oferta/i.test(el.innerText || '') && (el.innerText || '').length < 20)
            .slice(0, 4)
            .map((el) => ({ text: el.innerText.trim(), ...pickIn(el, ['color', 'backgroundColor', 'fontSize', 'fontWeight', 'borderRadius', 'padding']) })),
        }
      : null;

    // datos de todas las tarjetas
    const products = [...(grid ? grid.children : [])].slice(0, 24).map((el) => {
      const img = el.querySelector('img');
      const h = el.querySelector('h2, h3');
      const priceLike = [...el.querySelectorAll('*')]
        .map((n) => (n.children.length === 0 ? (n.innerText || '').trim() : ''))
        .filter((t) => t && /\d/.test(t) && t.length < 40);
      return {
        name: h ? h.innerText.trim().replace(/\s+/g, ' ') : null,
        img: img ? img.currentSrc || img.src : null,
        imgAlt: img ? img.alt : null,
        texts: [...new Set(priceLike)].slice(0, 8),
        links: [...el.querySelectorAll('a')].map((a) => a.getAttribute('href')).slice(0, 3),
      };
    });

    const sections = [...document.querySelectorAll('section')].slice(0, 8).map((s) =>
      pickIn(s, ['backgroundColor', 'padding', 'margin', 'maxWidth'])
    );

    return {
      pageBg: getComputedStyle(document.body).backgroundColor,
      bodyFont: getComputedStyle(document.body).fontFamily,
      bodyTextColor: getComputedStyle(document.body).color,
      header: pickIn(header, BOX),
      headerInner: pickIn(headerInner, BOX),
      headerChildren: header ? [...header.querySelectorAll(':scope > *')].slice(0, 8).map((c) => pickIn(c, BOX)) : [],
      topbarLinks: [...document.querySelectorAll('header a, header button')].slice(0, 20).map((a) => ({
        text: (a.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40),
        tag: a.tagName.toLowerCase(),
        ...pickIn(a, ['color', 'fontSize', 'fontWeight', 'backgroundColor', 'borderRadius', 'padding']),
      })),
      h1: pickIn(document.querySelector('h1'), BOX),
      breadcrumb: pickIn(document.querySelector('nav[aria-label*="breadcrumb" i], .breadcrumb, ol'), BOX),
      filtersBar: pickIn(document.querySelector('[class*="filter"], [class*="toolbar"], [class*="sort"]'), BOX),
      grid: pickIn(grid, BOX),
      gridParent: pickIn(gridParent, BOX),
      gridChildCount: grid ? grid.children.length : 0,
      card: cardInfo,
      products,
      sections,
      footer: pickIn(document.querySelector('footer'), BOX),
      footerCols: [...document.querySelectorAll('footer h2, footer h3, footer h4')].slice(0, 8).map((h) => ({
        heading: h.innerText.trim(),
        links: [...h.parentElement.querySelectorAll('a')].slice(0, 12).map((a) => a.innerText.trim()).filter(Boolean),
      })),
      trustBar: [...document.querySelectorAll('h2')]
        .filter((h) => /por qué comprar/i.test(h.innerText || ''))
        .map((h) => ({ heading: h.innerText.trim(), items: [...h.parentElement.querySelectorAll('h3, p, strong')].slice(0, 12).map((n) => n.innerText.trim().replace(/\s+/g, ' ').slice(0, 80)) })),
      colorsUsed: (() => {
        const counts = new Map();
        document.querySelectorAll('*').forEach((el) => {
          const cs = getComputedStyle(el);
          for (const v of [cs.backgroundColor, cs.color]) {
            if (!v || v === 'rgba(0, 0, 0, 0)') continue;
            const r = el.getBoundingClientRect();
            counts.set(v, (counts.get(v) || 0) + Math.max(1, Math.round((r.width * r.height) / 5000)));
          }
        });
        return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
      })(),
      fontsUsed: (() => {
        const m = new Map();
        document.querySelectorAll('h1,h2,h3,p,a,span,button,body').forEach((el) => {
          const cs = getComputedStyle(el);
          const k = `${cs.fontFamily.split(',')[0]} | ${cs.fontSize} | ${cs.fontWeight}`;
          m.set(k, (m.get(k) || 0) + 1);
        });
        return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
      })(),
    };
  }, BOX);

  fs.writeFileSync(path.join(__dirname, 'design-spec.json'), JSON.stringify(spec, null, 2), 'utf8');
  console.log(fs.readFileSync(path.join(__dirname, 'design-spec.json'), 'utf8').slice(0, 12000));
  await browser.close();
})().catch((e) => {
  console.error('SPEC_FAILED:', e.stack || e);
  process.exit(1);
});
