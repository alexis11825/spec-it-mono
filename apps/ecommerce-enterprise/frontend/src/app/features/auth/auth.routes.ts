import { Routes } from '@angular/router';

export const AUTH_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'verify',
    loadComponent: () =>
      import('./verify-email.component').then((m) => m.VerifyEmailComponent),
  },
  {
    path: 'forgot-password',
    loadComponent: () =>
      import('./forgot-password.component').then((m) => m.ForgotPasswordComponent),
  },
  {
    path: 'reset-password',
    loadComponent: () =>
      import('./reset-password.component').then((m) => m.ResetPasswordComponent),
  },
  {
    path: 'mfa-verify',
    loadComponent: () =>
      import('./mfa-verify.component').then((m) => m.MfaVerifyComponent),
  },
];
