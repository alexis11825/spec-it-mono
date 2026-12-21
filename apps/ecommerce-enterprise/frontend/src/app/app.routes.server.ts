import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Configuración de renderizado SSR por ruta.
 *
 * - Las páginas de catálogo y auth se renderizan en el servidor (SSR)
 *   para mejorar SEO y tiempo de primera carga.
 * - Las páginas de cuenta, carrito y checkout se renderizan solo en cliente
 *   porque dependen de estado autenticado o interactivo.
 */
export const serverRoutes: ServerRoute[] = [
  // Ruta raíz — redirige a catálogo
  {
    path: '',
    renderMode: RenderMode.Client,
  },
  // Catálogo — SSR para SEO
  {
    path: 'catalog',
    renderMode: RenderMode.Server,
  },
  {
    path: 'catalog/:id',
    renderMode: RenderMode.Server,
  },
  // Autenticación — SSR para mejor experiencia de carga
  {
    path: 'auth',
    renderMode: RenderMode.Server,
  },
  {
    path: 'auth/register',
    renderMode: RenderMode.Server,
  },
  {
    path: 'auth/forgot-password',
    renderMode: RenderMode.Server,
  },
  // Carrito — solo cliente (estado interactivo)
  {
    path: 'cart',
    renderMode: RenderMode.Client,
  },
  // Checkout — solo cliente
  {
    path: 'checkout',
    renderMode: RenderMode.Client,
  },
  {
    path: 'checkout/success',
    renderMode: RenderMode.Client,
  },
  {
    path: 'checkout/cancel',
    renderMode: RenderMode.Client,
  },
  // Cuenta — solo cliente (estado autenticado)
  {
    path: 'account',
    renderMode: RenderMode.Client,
  },
  {
    path: 'account/profile',
    renderMode: RenderMode.Client,
  },
  {
    path: 'account/settings',
    renderMode: RenderMode.Client,
  },
  // Órdenes — solo cliente
  {
    path: 'orders',
    renderMode: RenderMode.Client,
  },
  {
    path: 'orders/:id',
    renderMode: RenderMode.Client,
  },
  // Lista de deseos — solo cliente
  {
    path: 'wishlist',
    renderMode: RenderMode.Client,
  },
  // Seguimiento público — solo cliente (consulta por guía)
  {
    path: 'rastreo',
    renderMode: RenderMode.Client,
  },
  {
    path: 'rastreo/:codigo',
    renderMode: RenderMode.Client,
  },
  // Admin — solo cliente (requiere autenticación admin)
  {
    path: 'admin',
    renderMode: RenderMode.Client,
  },
  {
    path: '**',
    renderMode: RenderMode.Client,
  },
];
