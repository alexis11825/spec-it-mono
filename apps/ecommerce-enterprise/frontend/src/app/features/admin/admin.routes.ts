import { Routes } from '@angular/router';
import { adminGuard } from '../../core/guards/admin.guard';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./admin-dashboard.component').then(m => m.AdminDashboardComponent),
    children: [
      { path: '', loadComponent: () => import('./admin-overview.component').then(m => m.AdminOverviewComponent) },
      { path: 'analisis', loadComponent: () => import('./admin-analisis.component').then(m => m.AdminAnalisisComponent) },
      { path: 'products', loadComponent: () => import('./admin-products.component').then(m => m.AdminProductsComponent) },
      { path: 'orders', loadComponent: () => import('./admin-orders.component').then(m => m.AdminOrdersComponent) },
      { path: 'orders/:id', loadComponent: () => import('./admin-order-detail.component').then(m => m.AdminOrderDetailComponent) },
      { path: 'users', loadComponent: () => import('./admin-users.component').then(m => m.AdminUsersComponent) },
      { path: 'coupons', loadComponent: () => import('./admin-coupons.component').then(m => m.AdminCouponsComponent) },
      { path: 'inventory', loadComponent: () => import('./admin-inventory.component').then(m => m.AdminInventoryComponent) },
      { path: 'audit', loadComponent: () => import('./admin-audit.component').then(m => m.AdminAuditComponent) },
      { path: 'exchange-rates', loadComponent: () => import('./admin-exchange-rates.component').then(m => m.AdminExchangeRatesComponent) },
      { path: 'conciliacion', loadComponent: () => import('./admin-conciliacion.component').then(m => m.AdminConciliacionComponent) },
      { path: 'qr-estatico', loadComponent: () => import('./admin-qr-estatico.component').then(m => m.AdminQRStaticoComponent) },
      { path: 'reviews', loadComponent: () => import('./admin-reviews.component').then(m => m.AdminReviewsComponent) },
      { path: 'pickup-locations', loadComponent: () => import('./admin-pickup-locations.component').then(m => m.AdminPickupLocationsComponent) },
      { path: 'shipping-zones', loadComponent: () => import('./admin-shipping-zones.component').then(m => m.AdminShippingZonesComponent) },
      { path: 'config', loadComponent: () => import('./admin-config.component').then(m => m.AdminConfigComponent) },
      { path: 'stats', loadComponent: () => import('./admin-stats.component').then(m => m.AdminStatsDashboardComponent) },
    ],
    canActivate: [adminGuard],
  },
];
