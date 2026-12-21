import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';

export const CHECKOUT_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./checkout.component').then((m) => m.CheckoutComponent),
    canActivate: [authGuard],
  },
  {
    path: 'success',
    loadComponent: () =>
      import('./checkout-success.component').then((m) => m.CheckoutSuccessComponent),
  },
  {
    path: 'cancel',
    loadComponent: () =>
      import('./checkout-cancel.component').then((m) => m.CheckoutCancelComponent),
  },
];
