/* Captura de referencia del sitio indicado (solo lectura, no interactúa con formularios) */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const URL = 'https://expresssolutions.com/productos/';
const OUT = __dirname;

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let y = 0;
      const step = 400;
      const timer = setInterval(() => {
        window.scrollBy(0, step);
        y += step;
        if (y >= document.body.scrollHeight + 1200) {
          clearInterval(timer);
          window.scrollTo(0, 0);
          resolve();
        }
      }, 60);
    });
  });
  await new Promise((r) => setTimeout(r, 1500));
}

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=es-ES'],
  });

  const results = [];

  for (const cfg of [
    { name: 'desktop-1440', width: 1440, height: 960, mobile: false },
    { name: 'mobile-390', width: 390, height: 844, mobile: true },
  ]) {
    const page = await browser.newPage();
    await page.setUserAgent(UA);
    await page.setViewport({
      width: cfg.width,
      height: cfg.height,
      deviceScaleFactor: 1,
      isMobile: cfg.mobile,
      hasTouch: cfg.mobile,
    });
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'es-ES,es;q=0.9' });

    const resp = await page.goto(URL, { waitUntil: 'networkidle2', timeout: 90000 });
    await autoScroll(page);
    // cerrar avisos de cookies si aparecen (evita tapar el layout capturado)
    for (const sel of ['#onetrust-accept-btn-handler', 'button[aria-label*="acept" i]']) {
      const el = await page.$(sel);
      if (el) {
        try {
          await el.click();
          await new Promise((r) => setTimeout(r, 800));
          break;
        } catch {}
      }
    }

    const title = await page.title();
    const meta = await page.evaluate(() => {
      const heading = document.querySelector('h1')?.innerText?.trim() ?? null;
      const bodyBg = getComputedStyle(document.body).backgroundColor;
      const primaryBtn = document.querySelector(
        'button, .btn, [class*="button"]'
      );
      return {
        heading,
        bodyBg,
        docTitle: document.title,
        scrollHeight: document.documentElement.scrollHeight,
        firstButtonBg: primaryBtn ? getComputedStyle(primaryBtn).backgroundColor : null,
        firstButtonText: primaryBtn ? primaryBtn.innerText.trim().slice(0, 40) : null,
        headings: [...document.querySelectorAll('h1,h2,h3')]
          .slice(0, 25)
          .map((h) => `${h.tagName}: ${h.innerText.trim().replace(/\s+/g, ' ').slice(0, 70)}`),
        navItems: [...document.querySelectorAll('nav a, header a')]
          .slice(0, 30)
          .map((a) => a.innerText.trim().replace(/\s+/g, ' ').slice(0, 40))
          .filter(Boolean),
      };
    });

    fs.writeFileSync(path.join(OUT, `page-${cfg.name}.html`), await page.content(), 'utf8');

    await page.screenshot({
      path: path.join(OUT, `expresssolutions-productos-${cfg.name}.png`),
      fullPage: true,
    });
    // viewport-only (above the fold)
    await page.evaluate(() => window.scrollTo(0, 0));
    await new Promise((r) => setTimeout(r, 600));
    await page.screenshot({
      path: path.join(OUT, `expresssolutions-productos-${cfg.name}-fold.png`),
      fullPage: false,
    });

    results.push({ viewport: cfg.name, status: resp && resp.status(), title, meta });
    await page.close();
  }

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'page-analysis.json'), JSON.stringify(results, null, 2), 'utf8');
  console.log(JSON.stringify(results, null, 2));
})().catch((e) => {
  console.error('CAPTURE_FAILED:', e && e.stack ? e.stack : e);
  process.exit(1);
});
