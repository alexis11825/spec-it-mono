const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 960 });
  await page.goto('https://expresssolutions.com/productos/', { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 1500));

  const out = await page.evaluate(() => {
    const clean = (s) => (s || '').replace(/<!--.*?-->/g, '').replace(/\s+/g, ' ').trim();

    const aside = document.querySelector('main > aside, main aside');
    const main = document.querySelector('main');
    const grid = document.querySelector('ul.products');
    const topArea = main ? [...main.children].map((c) => `${c.tagName.toLowerCase()}.${(c.className || '').toString().split(' ')[0]}`) : [];

    // zona entre header y h1
    const h1 = document.querySelector('h1');
    const before = [];
    if (main) {
      for (const el of main.querySelectorAll('*')) {
        const r = el.getBoundingClientRect();
        if (r.height > 20 && r.top < (h1?.getBoundingClientRect().top ?? 0) + 1 && r.width > 200) {
          before.push({ tag: el.tagName.toLowerCase(), cls: (el.className || '').toString().slice(0, 80), text: clean(el.innerText).slice(0, 90), h: Math.round(r.height), y: Math.round(r.top) });
        }
      }
    }

    const card = grid?.children[1];
    const cardHTML = card ? clean(card.outerHTML).slice(0, 2600) : null;

    const asideHTML = aside ? clean(aside.outerHTML).slice(0, 1800) : null;

    const trustSection = [...document.querySelectorAll('h2')].find((h) => /por qué comprar/i.test(h.innerText));
    const trustHTML = trustSection ? clean(trustSection.closest('section').outerHTML).slice(0, 1500) : null;

    const footerHTML = (() => {
      const f = document.querySelector('footer');
      return f ? clean(f.querySelector('footer, .es-pie')?.outerHTML || f.outerHTML).slice(0, 2500) : null;
    })();

    const topTR = [...document.querySelectorAll('header, header ~ *, main')].slice(0, 4).map((el) => {
      const cs = getComputedStyle(el);
      return { tag: el.tagName, bg: cs.backgroundColor, font: cs.fontSize, pad: cs.padding, marg: cs.margin };
    });

    return { topArea, before: before.slice(0, 14), cardHTML, asideHTML, trustHTML, footerHTML, topTR };
  });

  fs.writeFileSync(path.join(__dirname, 'design-snippets.json'), JSON.stringify(out, null, 2), 'utf8');
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
