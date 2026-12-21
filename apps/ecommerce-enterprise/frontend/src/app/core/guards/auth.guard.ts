import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const authService = inject(AuthService);

  if (authService.autenticado()) {
    return true;
  }

  try {
    await authService.obtenerPerfil();
    if (authService.autenticado()) {
      return true;
    }
  } catch {
    // Token inválido o expirado
  }

  router.navigate(['/auth']);
  return false;
};
