const path = require('path');
const puppeteer = require('puppeteer');
const fs = require('fs');

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 960 });
  await page.goto('https://expresssolutions.com/productos/', { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 1200));

  const info = await page.evaluate(() => {
    const info = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        sel,
        rect: { x: Math.round(r.x), y: Math.round(r.y + window.scrollY), w: Math.round(r.width), h: Math.round(r.height) },
        bg: cs.backgroundColor,
        pad: cs.padding,
        radius: cs.borderRadius,
        display: cs.display,
        cols: cs.gridTemplateColumns,
        gap: cs.gap,
        font: cs.fontSize + '/' + cs.fontWeight,
      };
    };
    const sideSections = [...document.querySelectorAll('.es-shop-sec')].map((s) => ({
      head: s.querySelector('summary')?.innerText.trim(),
      h: Math.round(s.getBoundingClientRect().height),
      open: s.hasAttribute('open'),
      body: (s.querySelector('.es-shop-sec-body')?.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 200),
    }));

    return {
      trust: info('.es-shop-trust'),
      bar: info('.es-shop-barra'),
      count: info('.woocommerce-result-count'),
      pag: info('.woocommerce-pagination'),
      crumbs: info('.es-shop-crumbs'),
      head: info('.es-shop-head'),
      side: info('.es-shop-side'),
      panel: info('.es-shop-panel'),
      footer: info('footer'),
      appBanner: info('.es-pie__app'),
      hero: info('.es-shop-hero'),
      notices: (document.querySelector('.woocommerce-notices-wrapper')?.innerText || '').trim(),
      sideSections,
      pageH: Math.round(document.documentElement.scrollHeight),
      mainH: Math.round((document.querySelector('main')?.getBoundingClientRect().height) || 0),
      trustText: (document.querySelector('.es-shop-trust')?.innerText || '').replace(/\s+/g, ' ').trim(),
      footerText: (document.querySelector('footer')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 900),
    };
  });

  console.log(JSON.stringify(info, null, 1));
  fs.writeFileSync(path.join(__dirname, 'layout-map.json'), JSON.stringify(info, null, 2), 'utf8');
  await browser.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
