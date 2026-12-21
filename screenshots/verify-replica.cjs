/* Renderiza la réplica, la captura y compara métricas clave contra el original */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const PAGE = 'file:///d:/spec-it-mono/screenshots/expresssolutions-replica/index.html';

const measure = async (page, url, isFile) => {
  const out = {};
  const r = isFile ? null : await page.goto(url, { waitUntil: 'networkidle2', timeout: 90000 });
  if (isFile) await page.goto(PAGE, { waitUntil: 'networkidle0', timeout: 60000 });
  await new Promise((res) => setTimeout(res, 700));
  return page.evaluate(() => {
    const g = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), bg: cs.backgroundColor, radius: cs.borderRadius };
    };
    return {
      status: null,
      pageH: Math.round(document.documentElement.scrollHeight),
      bodyBg: getComputedStyle(document.body).backgroundColor,
      topbar: g('header'),
      grid: g('.grid, ul.products'),
      gridCols: getComputedStyle(document.querySelector('.grid, ul.products')).gridTemplateColumns,
      card: g('.card, ul.products li'),
      h1: (() => {
        const h = document.querySelector('h1');
        const cs = getComputedStyle(h);
        return { size: cs.fontSize, weight: cs.fontWeight, text: h.innerText };
      })(),
      cardCount: document.querySelectorAll('.card, ul.products li').length,
      imgs: [...document.querySelectorAll('.grid img, ul.products img')].filter((i) => i.complete && i.naturalWidth > 0).length,
      footerBg: getComputedStyle(document.querySelector('footer')).backgroundColor,
    };
  });
};

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });

  // réplica desktop
  const pd = await browser.newPage();
  await pd.setViewport({ width: 1440, height: 960 });
  const replicaD = await measure(pd, null, true);
  await pd.screenshot({ path: path.join(__dirname, 'replica-desktop-1440.png'), fullPage: true });
  await pd.screenshot({ path: path.join(__dirname, 'replica-desktop-1440-fold.png'), fullPage: false });

  // réplica mobile
  const pm = await browser.newPage();
  await pm.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const replicaM = await measure(pm, null, true);
  await pm.screenshot({ path: path.join(__dirname, 'replica-mobile-390.png'), fullPage: true });
  await pm.close();

  // original para comparar (misma ventana)
  const p3 = await browser.newPage();
  await p3.setViewport({ width: 1440, height: 960 });
  const original = await measure(p3, 'https://expresssolutions.com/productos/', false);
  await p3.close();
  await pd.close();
  await browser.close();

  console.log('ORIGINAAL', JSON.stringify(original, null, 1));
  console.log('REPLICA-D', JSON.stringify(replicaD, null, 1));
  console.log('REPLICA-M', JSON.stringify(replicaM, null, 1));
  console.log('DIFF grid:', Math.abs((original.grid?.w || 0) - (replicaD.grid?.w || 0)), 'px | pageH:', original.pageH, 'vs', replicaD.pageH);
})().catch((e) => { console.error('VERIFY_FAILED', e); process.exit(1); });
