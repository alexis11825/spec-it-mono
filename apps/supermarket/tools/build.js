/**
 * Genera apps/supermarket/index.html a partir de los datos de la portada.
 *
 * La página es 100% estática: HTML + CSS compilado con Tailwind, sin JavaScript.
 * Uso: node tools/build.js
 */
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/* ------------------------------------------------------------------ */
/* Datos reales de la portada de supermarket23.com/es                  */
/* ------------------------------------------------------------------ */

const P = {
  pierna: {
    nombre: 'Pierna trasera de cerdo nacional MCH (7.71 kg / 17 lb)',
    marca: 'MCH',
    precio: '63,20',
    peso: '3,72',
    img: 'pierna-cerdo.jpg',
  },
  vino: {
    nombre: 'Vino rosado espumoso Demi Sec La Baronne (750 ml)',
    marca: 'La Baronne',
    precio: '5,77',
    img: 'vino-baronne.jpg',
  },
  encanto: {
    nombre: 'Cesta "Encanto navideño" Doña Rita',
    marca: 'Doña Rita',
    precio: '38,89',
    img: 'cesta-encanto.jpg',
  },
  turron: {
    nombre: 'Turrón duro de almendras - Alicante - Calidad Suprema YEYA (150 g / 5.3 oz)',
    marca: 'YEYA',
    precio: '4,48',
    img: 'turron.jpg',
  },
  surtida: {
    nombre: 'Cesta navideña surtida # 3 Bejucaleño (1 U)',
    marca: 'Bejucaleño',
    precio: '50,45',
    img: 'cesta-surtida.jpg',
  },
  dulce: {
    nombre: 'Cesta Dulce Navidad Doña Rita',
    marca: 'Doña Rita',
    precio: '30,63',
    img: 'cesta-dulce.jpg',
  },
  brindis: {
    nombre: 'Combo Brindis de Oro',
    marca: 'LACASA',
    precio: '13,41',
    img: 'combo-brindis.jpg',
  },
};

const CHIPS = [
  'Huevo', 'Pollo', 'Arroz', 'Aceite', 'Navidad', 'Piernas de cerdo',
  'Combos YEYA', 'Conservas y enlatados', 'Equipos recargables', 'Helados YEYA',
  'Café', 'Leche', 'Yogur', 'Productos YEYA', 'Jugos', 'Queso', 'Leche en polvo',
  'Galletas', 'Detergente', 'Azúcar', 'Salchichas', 'Frijoles', 'Carne de res',
  'Carnes', 'Cerdo',
];

const HERO = [
  'refrescos15.jpg',
  'habana22.jpg',
  '21dic.jpg',
];

const GRID_1 = [
  { img: 'cestas.jpg', alt: 'Cestas de Navidad', area: 'first' },
  { img: 'navidad.jpg', alt: '', area: 'second' },
  { img: 'tarjetas-regalo.jpg', alt: 'Tarjetas de regalo', area: 'third' },
  { img: 'ecoflow.jpg', alt: 'Ecoflow', area: 'fourth' },
];

const GRID_2 = [
  { img: 'panetone.jpg', alt: 'Panetón', area: 'first' },
  { img: 'panales-adulto.jpg', alt: '', area: 'second' },
  { img: 'cerdo.jpg', alt: '', area: 'third' },
  { img: 'sopas.jpg', alt: 'Sopas', area: 'fourth' },
];

const CATEGORIAS = [
  { img: 'vitaminas.jpg', alt: 'Vitaminas' },
  { img: 'aseo.jpg', alt: 'Aseo' },
  { img: 'muebles.jpg', alt: 'Muebles' },
  { img: 'televisores.jpg', alt: 'Televisores' },
];

const TIENDA = [
  'Productos rebajados', 'Productos con envío gratis', 'Mapa del sitio',
  'Términos y condiciones', 'Política de privacidad', 'Política de entregas',
  'Tiempos y tarifas de entrega', 'Política de devoluciones', 'Métodos de pago',
  'Limpiar datos',
];

const CLIENTE = [
  'Entrar a mi cuenta', 'Registrarme', 'Mi cuenta', 'Mis órdenes',
  'Mis destinatarios', 'Mi carro de compras', 'Mi lista de deseos',
];

const INTERES = [
  'Compras online', 'Combos de Alimentos', 'Tarifas de Entrega',
  'Entregas Días Específicos',
];

/* ------------------------------------------------------------------ */
/* Piezas de la plantilla                                             */
/* ------------------------------------------------------------------ */

const SPRITE = `
<svg xmlns="http://www.w3.org/2000/svg" class="hidden" aria-hidden="true">
  <symbol id="i-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
    <circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.6-3.6"></path>
  </symbol>
  <symbol id="i-user" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
    <circle cx="12" cy="8" r="4"></circle><path d="M4.5 20.5c0-3.6 3.4-6.5 7.5-6.5s7.5 2.9 7.5 6.5"></path>
  </symbol>
  <symbol id="i-cart" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M2 3h2.4l2.5 11.3a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 1.9-1.4L22 7H6"></path>
    <circle cx="9" cy="20" r="1.5"></circle><circle cx="18" cy="20" r="1.5"></circle>
  </symbol>
  <symbol id="i-pay" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
    <rect x="2" y="5" width="20" height="14" rx="2"></rect><path d="M2 10h20"></path>
  </symbol>
  <symbol id="i-phone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21.5 16.9v2.8a2 2 0 0 1-2.2 2 19.7 19.7 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.7 19.7 0 0 1 1.6 4a2 2 0 0 1 2-2.2h2.8a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.6a2 2 0 0 1-.5 2.1L7.4 9.4a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.8.3 1.7.6 2.6.7a2 2 0 0 1 1.7 2Z"></path>
  </symbol>
  <symbol id="i-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <path d="M6 3l5 5-5 5"></path>
  </symbol>
  <symbol id="i-chevron-down" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <path d="M3 6l5 5 5-5"></path>
  </symbol>
  <symbol id="i-truck" viewBox="0 0 20 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
    <path d="M1 1h10v9H1z"></path><path d="M11 4h4l3 3v3h-7z"></path>
    <circle cx="4" cy="12" r="1.5"></circle><circle cx="14" cy="12" r="1.5"></circle>
  </symbol>
  <symbol id="i-heart" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
    <path d="M12 20.3 3.9 12.2a5 5 0 0 1 7.1-7.1l1 1 1-1a5 5 0 0 1 7.1 7.1Z"></path>
  </symbol>
  <symbol id="i-minus" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
    <path d="M2 6h8"></path>
  </symbol>
  <symbol id="i-plus" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
    <path d="M6 2v8M2 6h8"></path>
  </symbol>
  <symbol id="i-fb" viewBox="0 0 10 16" fill="currentColor">
    <path d="M8.72 9l.44-2.88H6.38V4.25c0-.81.37-1.56 1.62-1.56h1.28V.22S8.13 0 7.03 0C4.75 0 3.25 1.41 3.25 3.91V6.13H.69V9h2.56v7h3.13V9h2.34Z"></path>
  </symbol>
  <symbol id="i-ig" viewBox="0 0 15 15" fill="none" stroke="currentColor" stroke-width="1.2">
    <rect x="1" y="1" width="13" height="13" rx="4"></rect>
    <circle cx="7.5" cy="7.5" r="3.2"></circle>
    <circle cx="11.4" cy="3.6" r="0.8" fill="currentColor" stroke="none"></circle>
  </symbol>
  <symbol id="i-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
    <path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z"></path>
    <circle cx="12" cy="10" r="2.5"></circle>
  </symbol>
</svg>`;

function icono(id, clases) {
  return `<svg class="${clases}" aria-hidden="true"><use href="#${id}"></use></svg>`;
}

function tarjeta(p, opciones = {}) {
  const etiqueta = opciones.etiqueta
    ? `<span class="absolute left-0 top-0 inline-flex items-center gap-1 rounded-[3px] bg-white/95 px-1.5 py-[3px] text-[11px] font-medium leading-4 text-dark">
         ${icono('i-truck', 'h-[13px] w-4')}
         Antes del 31/12
       </span>`
    : '';

  return `
    <article class="product-card">
      <a href="#" class="block">
        <div class="relative aspect-square overflow-hidden">
          <img src="assets/img/products/${p.img}" alt="${esc(p.nombre)}" loading="lazy" width="233" height="233" class="h-full w-full object-contain">
          ${etiqueta}
        </div>
      </a>
      <h3 class="product-name"><a href="#">${esc(p.nombre)}</a></h3>
      <p class="text-[12px] font-medium uppercase leading-[14px] text-dark">
        <a href="#" class="hover:text-[#222]">${esc(p.marca)}</a>
      </p>
      <div class="mt-[5px] flex flex-wrap items-center gap-2">
        <span class="text-[18px] font-extrabold leading-4 text-ink">${p.precio}&nbsp;US$</span>
      </div>
      <div class="mt-1.5 min-h-5 text-[12px] text-ink/70">${p.peso ? `${p.peso}&nbsp;US$/lb` : '&nbsp;'}</div>
      <div class="mt-auto flex items-center justify-between border-t border-dotted border-[#e2e2e2] pb-2 pt-1.5">
        <div class="flex items-center gap-1.5">
          <div class="qty-control">
            <button type="button" aria-label="Disminuir cantidad en uno" disabled>${icono('i-minus', 'h-3.5 w-3.5')}</button>
            <input type="number" value="1" min="1" aria-label="Cantidad">
            <button type="button" aria-label="Aumentar cantidad en uno">${icono('i-plus', 'h-3.5 w-3.5')}</button>
          </div>
          <button type="button" title="Adicionar al carro de compras" aria-label="Adicionar al carro de compras" class="text-[#a9a9a9] transition-colors hover:text-alert">
            ${icono('i-cart', 'h-[22px] w-[22px]')}
          </button>
        </div>
        <a href="#" title="Adicionar a lista de deseos" aria-label="Adicionar a lista de deseos" class="text-[#a9a9a9] transition-colors hover:text-alert">
          ${icono('i-heart', 'h-[22px] w-[22px]')}
        </a>
      </div>
    </article>`;
}

function estante(lista, opciones = {}) {
  return `<div class="shelf no-scrollbar">${lista.map((p) => tarjeta(p, opciones)).join('')}</div>`;
}

function banner(item, clases = '') {
  return `
    <a href="#" class="banner-tile ${item.area || ''} ${clases}" aria-label="${esc(item.alt || 'Ver promoción')}">
      <img src="assets/img/banners/${item.img}" alt="${esc(item.alt)}" loading="lazy">
    </a>`;
}

/* ------------------------------------------------------------------ */
/* Documento                                                          */
/* ------------------------------------------------------------------ */

const chips = CHIPS.map(
  (c) => `<a href="#" class="chip">${esc(c)}</a>`
).join('');

const hero = HERO.map(
  (img, i) => `
    <a id="hero-${i + 1}" href="#" class="w-full shrink-0 snap-center">
      <img src="assets/img/hero/${img}" width="1920" height="520" alt="Promoción ${i + 1}" class="aspect-[1920/520] w-full object-cover">
    </a>`
).join('');

const puntos = HERO.map(
  (_, i) => `<a href="#hero-${i + 1}" class="slider-dot ${i === 0 ? 'is-active' : ''}" aria-label="Ir a la diapositiva ${i + 1}"></a>`
).join('');

const columnas = (titulo, items) => `
  <div class="col-span-2 md:col-span-1">
    <h3 class="mb-[18px] text-[16px] font-medium leading-[19px] text-brand">${titulo}</h3>
    <ul>
      ${items.map((i) => `<li class="leading-[30px]"><a href="#" class="text-[14px] text-white hover:text-brand">${esc(i)}</a></li>`).join('')}
    </ul>
  </div>`;

const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Agencia Supermarket23. Tienda Online de Envios a Cuba.</title>
  <meta name="description" content="Tienda online con envíos a Cuba: alimentos, carnes, bebidas, aseo, hogar y electrodomésticos. Pago en USD.">
  <link rel="icon" href="assets/img/brand/logo-supermarket23.png">
  <link rel="stylesheet" href="assets/css/styles.css">
</head>
<body class="text-sm text-ink">
${SPRITE}

<header>
  <!-- Barra superior: logo, buscador y acciones -->
  <div class="flex h-16 items-center gap-2 bg-navy px-4">
    <a href="#" class="shrink-0" aria-label="Inicio">
      <img src="assets/img/brand/logo-supermarket23.png" alt="Inicio" class="h-8 w-auto sm:h-10">
    </a>
    <button type="button" class="hidden h-10 shrink-0 items-center gap-1.5 rounded-[5px] bg-brand px-2.5 text-sm text-dark transition-colors hover:bg-brand-hover sm:flex">
      <span>Categorías</span>
      ${icono('i-chevron', 'h-3 w-3')}
    </button>
    <form class="flex h-10 min-w-0 flex-1" role="search">
      <input type="search" name="keyword" placeholder="Buscar en la tienda ..." aria-label="Buscar en la tienda" class="min-w-0 flex-1 rounded-l-[5px] bg-white px-3 text-sm text-ink outline-none placeholder:text-gray-400">
      <button type="submit" aria-label="Buscar" class="-ml-1 z-10 rounded-r-[5px] bg-brand px-2.5 transition-colors hover:bg-brand-hover">
        ${icono('i-search', 'h-6 w-6 text-dark')}
      </button>
    </form>
    <div class="ml-3 flex items-center gap-4 text-white">
      <a href="#" class="flex items-center gap-2 text-[13px] leading-4 hover:text-brand">
        ${icono('i-user', 'h-5 w-5')}
        <span class="hidden sm:block">Entrar<br>Registrar</span>
      </a>
      <a href="#" class="relative hover:text-brand" aria-label="Carro de compras">
        ${icono('i-cart', 'h-6 w-6')}
        <span class="absolute -right-2.5 -top-[7px] h-[19px] w-[19px] rounded-full bg-alert text-center text-[11px] font-extrabold leading-[19px] text-white">0</span>
      </a>
      <a href="#" class="flex items-center gap-1.5 text-sm hover:text-brand">
        ${icono('i-pay', 'h-6 w-6')}
        <span class="hidden sm:inline">Pagar</span>
      </a>
    </div>
  </div>

  <!-- Menú secundario -->
  <div class="flex h-[50px] items-center gap-5 bg-dark px-4 text-[14px] text-white">
    <nav aria-label="Menú principal" class="hidden items-center gap-4 lg:flex">
      <a href="#" class="font-medium text-brand hover:underline">Todos los productos</a>
      <a href="#" class="flex items-center gap-1.5 hover:text-brand">
        Renta de autos
        <span class="rounded-full bg-[#c60b1e] px-1.5 py-[1px] text-[10px] font-bold leading-4">NEW</span>
      </a>
      <a href="#" class="font-medium text-brand hover:underline">Comprar de nuevo</a>
      <a href="#" class="hover:text-brand">Ayuda</a>
      <a href="#" class="hover:text-brand">Sobre nosotros</a>
      <a href="#" class="hover:text-brand">Contacto</a>
    </nav>
    <div class="hidden items-center gap-4 xl:flex">
      <a href="#" class="hover:text-brand" aria-label="Facebook">${icono('i-fb', 'h-[18px] w-[11px]')}</a>
      <a href="#" class="hover:text-brand" aria-label="Instagram">${icono('i-ig', 'h-[18px] w-[18px]')}</a>
    </div>
    <div class="ml-auto flex items-center gap-4">
      <a href="#" class="flex h-[30px] items-center gap-1.5 rounded px-1.5 ring-1 ring-white/50 hover:ring-brand">
        <img src="assets/img/brand/flag-es.png" alt="Español" width="25" height="18" class="h-[18px] w-[25px]">
        ${icono('i-chevron-down', 'h-3 w-3')}
      </a>
      <a href="#" class="flex h-[30px] items-center gap-1.5 rounded px-1.5 text-sm ring-1 ring-white/50 hover:ring-brand">
        USD ${icono('i-chevron-down', 'h-3 w-3')}
      </a>
      <a href="tel:+18009872381" class="hidden text-[22px] leading-7 hover:text-brand md:block">1-800 987 2381</a>
    </div>
  </div>

  <!-- Chips de categorías -->
  <nav aria-label="Categorías destacadas" class="no-scrollbar flex items-center gap-2 overflow-x-auto bg-brand px-4 py-[5px]">
    ${chips}
  </nav>
</header>

<main>
  <!-- Slider principal -->
  <section class="mb-[50px] mt-5">
    <div class="container-home">
      <div class="relative">
        <div class="no-scrollbar flex snap-x snap-mandatory scroll-smooth overflow-x-auto">
          ${hero}
        </div>
        <div class="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-2.5">
          ${puntos}
        </div>
      </div>
    </div>
  </section>

  <!-- Rejilla de promociones 1 -->
  <section class="mt-[30px] mb-[50px]">
    <div class="container-home">
      <div class="banners-grid-4">
        ${GRID_1.map((b) => banner(b)).join('')}
      </div>
    </div>
  </section>

  <!-- Más vendidos en la última hora -->
  <section class="mb-[30px]">
    <div class="container-home">
      <div class="section-title">
        <h2 class="font-medium">Más vendidos en la última hora</h2>
      </div>
      ${estante([P.pierna, P.vino, P.turron, P.encanto, P.brindis])}
    </div>
  </section>

  <!-- Rejilla de promociones 2 -->
  <section class="mt-[30px] mb-[50px]">
    <div class="container-home">
      <div class="banners-grid-4">
        ${GRID_2.map((b) => banner(b)).join('')}
      </div>
    </div>
  </section>

  <!-- Ofertas de Navidad (fondo animado) -->
  <section class="relative isolate mb-[50px] overflow-hidden pb-[30px]" style="background-image:url('assets/img/banners/navidad-fondo.jpg');background-position:center;background-size:cover">
    <video class="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover" src="assets/img/banners/navidad-fondo.mp4" poster="assets/img/banners/navidad-fondo.jpg" autoplay muted loop playsinline aria-hidden="true"></video>
    <div class="container-home pt-10">
      <div class="section-title section-title-light">
        <h2>OFERTAS DE NAVIDAD</h2>
      </div>
      ${estante([P.pierna, P.vino, P.encanto, P.turron, P.surtida, P.dulce, P.brindis], { etiqueta: true })}
      <div class="mt-6 text-center">
        <a href="#" class="inline-flex items-center justify-center rounded-[5px] border-2 border-dark bg-white px-5 py-2 text-[15px] font-bold text-dark transition-colors hover:border-brand hover:text-brand">Ver todas</a>
      </div>
    </div>
  </section>

  <!-- Categorías que te pueden interesar -->
  <section class="mt-[30px] mb-[50px]">
    <div class="container-home">
      <div class="section-title">
        <h2>Categorías que te pueden interesar</h2>
      </div>
      <div class="banners-grid-line">
        ${CATEGORIAS.map((c) => `<a href="#" class="banner-tile" aria-label="${esc(c.alt)}"><img src="assets/img/categories/${c.img}" alt="${esc(c.alt)}" loading="lazy"></a>`).join('')}
      </div>
    </div>
  </section>

  <!-- Nuestros productos -->
  <section class="mb-[50px] mt-[50px]">
    <div class="container-home">
      <div class="section-title flex-wrap">
        <h2><span>Nuestros</span>Productos</h2>
        <ul class="tab-pill" role="tablist">
          <li><a href="#" role="tab" aria-selected="true">Alimentos</a></li>
          <li><a href="#" role="tab" aria-selected="false">Carnes de Res</a></li>
          <li><a href="#" role="tab" aria-selected="false">Carne de Cerdo</a></li>
        </ul>
      </div>
      <div class="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
        ${[P.pierna, P.vino, P.encanto, P.turron, P.surtida, P.dulce, P.brindis].map((p) => tarjeta(p)).join('')}
      </div>
    </div>
  </section>

  <!-- Ofertas especiales -->
  <section class="mb-[50px]">
    <div class="container-home">
      <div class="section-title">
        <h2>Ofertas <span>Especiales</span></h2>
      </div>
      ${estante([P.surtida, P.pierna, P.dulce, P.vino, P.turron])}
    </div>
  </section>
</main>

<footer class="bg-footer">
  <div class="mx-auto w-full max-w-[1140px] px-[15px]">
    <div class="grid grid-cols-2 gap-x-6 gap-y-8 py-[48px] pb-[27px] md:grid-cols-4">
      <div class="col-span-2 md:col-span-1">
        <p class="mb-4 text-sm leading-[25px] text-white">
          <span class="block text-[16px] font-medium leading-[19px] text-brand">Ayuda?</span>
          <span class="block">Llama al:</span>
          <a href="tel:+18009872381" class="hover:text-brand">1-800 987 2381</a>
        </p>
        <p class="text-sm text-white"><a href="#" class="hover:text-brand">Vende con nosotros</a></p>
      </div>
      ${columnas('Tienda', TIENDA)}
      ${columnas('Cliente', CLIENTE)}
      <div class="col-span-2 md:col-span-1">
        ${columnas('Links de Interés', INTERES)}
        <div class="mt-6">
          <img src="assets/img/brand/metodos-pago.png" alt="Métodos de pago" class="w-full max-w-[260px]">
        </div>
      </div>
    </div>
    <div class="border-t border-[#f0f0f0] py-[15px] pb-5">
      <p class="text-center text-sm leading-[30px] text-[#969696]">
        Copyright © 2026. www.supermarket23.com. Todos los derechos reservados.
      </p>
    </div>
  </div>
</footer>

</body>
</html>
`;

fs.writeFileSync(path.join(RAIZ, 'index.html'), html, 'utf8');
console.log(`index.html generado: ${(html.length / 1024).toFixed(1)} KB`);
