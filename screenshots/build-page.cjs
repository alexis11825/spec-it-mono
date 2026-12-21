/* Genera el index.html de la réplica a partir de products.json */
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const data = JSON.parse(fs.readFileSync(path.join(DIR, 'products.json'), 'utf8'));

const esc = (s) =>
  (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const priceClean = (raw) => {
  if (!raw) return '';
  const m = raw.match(/Rango de precios: desde \$([\d.,]+) hasta \$([\d.,]+)/);
  if (m) return `$${m[1]} – $${m[2]}`;
  return raw.replace(/^El precio actual es:\s*/, '').replace(/^El precio original era:\s*/, '');
};

const svg = {
  pin: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>',
  search: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>',
  box: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7.5 4.3 9 5.2M4.6 7.2 12 3l7.4 4.2M12 17V3M4.6 7.2v9.6L12 21l7.4-4.2V7.2M9.4 5.5 3.9 8.7M14.6 5.5l5.5 3.2"></path></svg>',
  cart: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.6a1 1 0 0 0-.2-.6l-3.5-4.4a1 1 0 0 0-.8-.4H14"></path><circle cx="17" cy="18" r="2"></circle><circle cx="7" cy="18" r="2"></circle></svg>',
  user: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4.5 20.5c1-3.7 4-5.5 7.5-5.5s6.5 1.8 7.5 5.5"></path></svg>',
  chev: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>',
  truck: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.6a1 1 0 0 0-.2-.6l-3.5-4.4a1 1 0 0 0-.8-.4H14"></path><circle cx="17" cy="18" r="2"></circle><circle cx="7" cy="18" r="2"></circle></svg>',
  shield: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v5.5c0 4.3 2.9 8.2 7 9.5 4.1-1.3 7-5.2 7-9.5V6z"></path><path d="m9 12 2 2 4-4"></path></svg>',
  badge: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="5.5"></circle><path d="m8.5 13.5-1.5 7 5-2.5 5 2.5-1.5-7M9.8 8.8l1.6 1.6 3-3"></path></svg>',
  heart: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.3 4.9 13a4.8 4.8 0 0 1 6.8-6.8l.3.3.3-.3a4.8 4.8 0 0 1 6.8 6.8z"></path></svg>',
  star: '<svg viewBox="0 0 20 20" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M10 1.5 12.6 6.9l5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.8 1-5.8L1.5 7.8l5.9-.9z"></path></svg>',
  play: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M4 3.5v17c0 .8.9 1.3 1.6.9l14.2-8.5c.7-.4.7-1.4 0-1.8L5.6 2.6C4.9 2.2 4 2.7 4 3.5z"></path></svg>',
  apple: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M16.4 12.7c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.8-2-1.6-.2-3.1 1-3.9 1s-2-1-3.4-1c-1.7 0-3.4 1-4.3 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.3 2.5 1.3-.1 1.8-.9 3.4-.9s2 .9 3.4.8c1.4 0 2.3-1.2 3.2-2.5 1-1.4 1.4-2.7 1.5-2.8-.1 0-2.9-1.1-3-4zM13.8 4.6c.7-.9 1.2-2.1 1-3.3-1 0-2.3.7-3 1.5-.7.8-1.3 2-1.1 3.2 1.2.1 2.4-.5 3.1-1.4z"></path></svg>',
  fb: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M14 8h3V4h-3c-2.8 0-5 2.2-5 5v2H6v4h3v7h4v-7h3l1-4h-4V9c0-.6.4-1 1-1z"></path></svg>',
  ig: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5"></rect><circle cx="12" cy="12" r="4"></circle><circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none"></circle></svg>',
  tg: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M21.9 4.4 18.9 19c-.2 1-.8 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.2.3-.5.5-.9.5l.3-4.6L18.2 7c.4-.3-.1-.5-.6-.2L7.5 13.3l-4.4-1.4c-1-.3-1-1 .2-1.4l17.2-6.6c.8-.3 1.5.2 1.4 1.5z"></path></svg>',
  sort: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"></path></svg>',
  tagico: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"></path></svg>',
  money: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"></circle><path d="M12 7.5v9M9.2 9.8c.5-1 1.5-1.5 2.8-1.5 1.7 0 2.8.8 2.8 2 0 2.6-5.6 1.4-5.6 4 0 1.2 1.1 2 2.8 2 1.3 0 2.3-.5 2.8-1.5"></path></svg>',
  check: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"></circle><path d="m8.5 12.2 2.4 2.4 4.6-4.8"></path></svg>',
};

const sortOptions = [
  ['recientes', 'Ordenados por lo más reciente'],
  ['vendidos', 'Más vendidos'],
  ['valorados', 'Mejor valorados'],
  ['novedades', 'Novedades'],
  ['precio-asc', 'Menor precio'],
  ['precio-desc', 'Mayor precio'],
];

const cats = data.asideCats.filter((c) => c.name && c.localImg).slice(0, 8);
const catItems = cats
  .map((c, i) => `        <li>
          <a href="#" ${i === 3 ? 'aria-current="true"' : ''}>
            <img src="${c.localImg}" alt="" width="30" height="30" loading="lazy" decoding="async">
            <span>${esc(c.name)}</span>
          </a>
        </li>`)
  .join('\n');

const cards = data.items
  .map((it, i) => {
    const price = priceClean(it.price);
    const parts = [
      `      <li class="card">
        <div class="card__media">`,
    ];
    if (it.badge) parts.push(`          <span class="tag">${esc(it.badge)}</span>`);
    parts.push(`          <a href="${esc(it.link)}" aria-label="${esc(it.name)}">
            <img src="${it.localImg}" alt="${esc(it.name)}" width="400" height="480" loading="${i < 8 ? 'eager' : 'lazy'}" decoding="async">
          </a>
          <button class="wish" type="button" aria-label="Añadir a favoritos">${svg.heart}</button>
        </div>
        <div class="card__body">`);
    parts.push(`          <a class="card__title" href="${esc(it.link)}">${esc(it.name)}</a>`);
    if (it.bought) parts.push(`          <p class="card__bought">${esc(it.bought)}</p>`);
    parts.push(`          <p class="card__price">${esc(price)}${it.oldPrice ? ` <del>${esc(it.oldPrice)}</del>` : ''}</p>`);
    if (it.delivery) parts.push(`          <p class="card__delivery">${svg.truck}${esc(it.delivery)}</p>`);
    parts.push(`          <button class="btn-cart" type="button">${svg.cart}Agregar al carrito</button>`);
    parts.push('        </div>\n      </li>');
    return parts.join('\n');
  })
  .join('\n');

const trust = [
  { ico: svg.truck, b: 'Envíos rápidos', s: 'A toda Cuba' },
  { ico: svg.shield, b: 'Compra segura', s: 'Tus datos protegidos' },
  { ico: svg.badge, b: 'Garantía', s: 'Productos verificados' },
  { ico: svg.user, b: 'Miles de clientes', s: 'Satisfechos' },
];
const trustItems = trust
  .map(
    (t) => `        <li>
          ${t.ico}
          <b>${t.b}</b>
          <small>${t.s}</small>
        </li>`
  )
  .join('\n');

const footerCols = [
  ['Comprar', ['Tienda Express', 'Casillero en Miami', 'Recargas a Cuba', 'Descargar la app']],
  ['Ayuda', ['Centro de ayuda', 'Rastrear mi pedido', 'Garantías y devoluciones', 'Contactar con soporte']],
  ['Empresa', ['Programa de afiliados', 'Noticias y guías']],
  ['Legal', ['Términos y condiciones', 'Términos del casillero', 'Privacidad y cookies']],
];
const footerColHtml = footerCols
  .map(
    ([h, links]) => `      <nav class="footer__col" aria-label="${h}">
        <h2>${h}</h2>
        <ul>
${links.map((l) => `          <li><a href="#">${l}</a></li>`).join('\n')}
        </ul>
      </nav>`
  )
  .join('\n');

const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Productos — Tienda online</title>
  <meta name="description" content="Catálogo de productos: celulares, electrónica, electrodomésticos y más. Envío a toda Cuba en 1 a 2 días.">
  <meta name="color-scheme" content="light">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <a class="visually-hidden" href="#resultados">Saltar al contenido</a>

  <!-- ===== Barra superior flotante ===== -->
  <header class="topbar">
    <a class="brand" href="#" aria-label="Tienda, ir al inicio">
      <span class="brand__mark" aria-hidden="true">ES</span>
      <span class="brand__name">Express <span>Solutions</span></span>
    </a>

    <button class="deliver" type="button" aria-haspopup="true">
      ${svg.pin}
      <span>
        <span class="deliver__label">Entregar en</span>
        <span class="deliver__value">La Habana</span>
      </span>
    </button>

    <nav class="topnav" aria-label="Navegación principal">
      <a href="#">Casillero</a>
      <a href="#" aria-current="page">Tienda Express</a>
      <a href="#">Descargar APP</a>
      <a href="#">Ayuda</a>
    </nav>

    <div class="topbar__end">
      <button class="iconbtn" type="button" aria-label="Buscar productos">${svg.search}</button>
      <button class="iconbtn" type="button">${svg.box}<span>Pedidos</span></button>
      <button class="iconbtn iconbtn--cart" type="button" aria-label="Carrito de compras, 2 artículos">
        ${svg.cart}
        <span class="cart-count" aria-hidden="true">2</span>
      </button>
      <a class="account" href="#" aria-label="Cuenta de usuario">
        <span class="account__hello">Hola, inicia sesión</span>
        <span class="account__name">Mi cuenta</span>
      </a>
    </div>
  </header>

  <!-- ===== Lienzo blanco ===== -->
  <div class="sheet">
    <main class="shop" id="resultados">
      <!-- Filtros y categorías -->
      <aside class="filters" aria-label="Filtros y categorías">
        <section class="panel panel--cats">
          <h2 class="panel__head">${svg.tagico}<span>Categorías</span></h2>
          <div class="panel__body">
            <ul class="cats">
${catItems}
            </ul>
            <a class="cats__more" href="#">Ver más categorías ${svg.chev}</a>
          </div>
        </section>

        <section class="panel panel--price">
          <h2 class="panel__head">${svg.money}<span>Precio</span></h2>
          <div class="panel__body price-range">
            <label class="visually-hidden" for="precio-max">Precio máximo</label>
            <input type="range" id="precio-max" min="0" max="6000" value="3700" step="50">
            <div class="price-range__values">
              <span>$0</span>
              <span>$3,700</span>
            </div>
          </div>
        </section>

        <section class="panel panel--stock">
          <h2 class="panel__head">${svg.check}<span>Disponibilidad</span></h2>
          <div class="panel__body">
            <ul class="cats">
              <li><a href="#"><span style="width:30px"></span><span>Solo disponibles</span></a></li>
              <li><a href="#"><span style="width:30px"></span><span>En oferta</span></a></li>
            </ul>
          </div>
        </section>

        <section class="trust" aria-label="Ventajas de comprar aquí">
          <h2>Por qué comprar aquí</h2>
          <ul>
${trustItems}
          </ul>
        </section>
      </aside>

      <!-- Resultados -->
      <section class="results" aria-label="Resultados de productos">
        <nav class="crumbs" aria-label="Miga de pan">
          <a href="#">Inicio</a><span>/</span><a href="#" aria-current="page">Productos</a>
        </nav>

        <div class="results__head">
          <h1>Productos</h1>
          <span class="count-badge">574 artículos</span>
        </div>

        <div class="toolbar">
          <p class="toolbar__count">Mostrando <b>1–20</b> de <b>574</b> resultados</p>
          <div class="toolbar__right">
            <div class="select">
              <label class="visually-hidden" for="ordenar">Ordenar productos</label>
              <select id="ordenar" name="ordenar">
${sortOptions.map(([v, l]) => `                <option value="${v}"${v === 'recientes' ? ' selected' : ''}>${l}</option>`).join('\n')}
              </select>
              ${svg.chev}
            </div>
          </div>
        </div>

        <ul class="grid">
${cards}
        </ul>

        <nav class="pagination" aria-label="Paginación">
          <a href="#" aria-label="Página anterior">←</a>
          <a href="#" class="is-current" aria-current="page">1</a>
          <a href="#">2</a>
          <a href="#">3</a>
          <a href="#">4</a>
          <span class="is-gap" aria-hidden="true">…</span>
          <a href="#">27</a>
          <a href="#">28</a>
          <a href="#">29</a>
          <a href="#" aria-label="Página siguiente">→</a>
        </nav>
      </section>
    </main>
  </div>

  <!-- ===== Pie ===== -->
  <footer class="footer">
    <div class="footer__app">
      <span class="footer__app-ico" aria-hidden="true">ES</span>
      <div class="footer__app-txt">
        <strong>Todo tu comercio en tu teléfono</strong>
        <span>Compra, recarga y sigue cada paquete con un aviso en cada paso.</span>
      </div>
      <div class="stores">
        <a href="#" rel="noopener">${svg.play} Google Play</a>
        <a href="#" rel="noopener">${svg.apple} App Store</a>
      </div>
    </div>

    <div class="footer__main">
      <div class="footer__brand">
        <span class="footer__logo">Express <span>Solutions</span></span>
        <p>Compras desde EE. UU. y lo llevamos a Cuba. Tienda con entrega en La Habana en 1-2 días, casillero en Miami y recargas, con la misma cuenta en la web y en la app.</p>
        <div class="social">
          <a href="#" aria-label="Facebook">${svg.fb}</a>
          <a href="#" aria-label="Instagram">${svg.ig}</a>
          <a href="#" aria-label="Telegram">${svg.tg}</a>
        </div>
      </div>
${footerColHtml}
    </div>

    <div class="footer__bottom">
      <span>© 2026 Express Solutions — De Miami a las 15 provincias de Cuba</span>
      <span>Réplica de referencia HTML5/CSS3 generada a partir de una captura de pantalla</span>
    </div>
  </footer>
</body>
</html>
`;

fs.writeFileSync(path.join(DIR, 'expresssolutions-replica', 'index.html'), html, 'utf8');
console.log('index.html escrito:', html.length, 'bytes |', data.items.length, 'tarjetas |', cats.length, 'categorías');
