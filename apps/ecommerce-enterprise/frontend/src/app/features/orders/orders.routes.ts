import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';

export const ORDERS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./orders.component').then((m) => m.OrdersComponent),
    canActivate: [authGuard],
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./order-detail.component').then((m) => m.OrderDetailComponent),
    canActivate: [authGuard],
  },
];
