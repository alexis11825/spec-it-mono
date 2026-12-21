# Plantilla Supermarket23 (`apps/supermarket`)

Clon estático de la portada de <https://www.supermarket23.com/es/> en **HTML + Tailwind CSS, sin JavaScript**.

## Abrir la página

- Directo: abre `index.html` en el navegador.
- Con un servidor local (recomendado para el vídeo de fondo):

  ```bat
  npx serve apps\supermarket
  ```

## Estructura

```
apps/supermarket/
├─ index.html                 Portada generada (24 tarjetas de producto)
├─ src/tailwind.css           Fuente de Tailwind: tokens, fuentes y componentes
├─ assets/
│  ├─ css/styles.css          CSS compilado (Tailwind v4)
│  ├─ fonts/                  Plus Jakarta Sans (woff2, offline)
│  └─ img/
│     ├─ brand/               Logo, banderas y métodos de pago
│     ├─ hero/                Los 3 banners del slider principal
│     ├─ banners/             8 banners promocionales + fondo/vídeo de Navidad
│     ├─ categories/          4 banners de categorías
│     └─ products/            7 fotos de producto
└─ tools/
   ├─ build.js                Genera index.html desde los datos de la portada
   └─ build-css.js            Compila src/tailwind.css → assets/css/styles.css
```

## Regenerar

```bat
cd apps\supermarket
node tools\build.js
node tools\build-css.js
```

`build-css.js` usa la API de `tailwindcss` v4 que ya está en el monorepo, así que no hace falta instalar ni descargar la CLI.

## Qué es fiel al original y qué no

**Fiel:** estructura y orden de secciones, textos, categorías, cabecera de tres filas, chips, títulos con línea, rejillas de banners con sus proporciones, tarjetas de producto, footer de cuatro columnas, paleta (`#ffd54c`, `#232f3f`, `#131a22`, `#00529e`), tipografía Plus Jakarta Sans y precios con formato `63,20 US$`.

**Simplificado a propósito:**

- Todos los enlaces internos apuntan a `#`: solo existe la portada, no hay rutas de categoría, carrito ni checkout.
- Los carruseles (hero, estantes, "Nuestros productos") usan scroll horizontal nativo con `scroll-snap`; no hay flechas ni autoplay porque eso requeriría JavaScript.
- El selector de cantidad y los botones de carrito/favoritos son controles de maqueta: no modifican ningún estado.
- El sitio original carga los carruseles por API; ese contenido no era accesible al capturar la página, así que "Más vendidos", "Nuestros productos" y "Ofertas especiales" reutilizan los 7 productos reales que sí venían renderizados en la portada.
- No se incluyen el modal de "Lugar de entrega", los menús laterales ni el botón "volver arriba".
