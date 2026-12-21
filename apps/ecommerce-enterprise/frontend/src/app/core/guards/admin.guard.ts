import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

/**
 * Roles con acceso al panel. El backend sigue siendo la fuente de verdad:
 * cada endpoint valida sus permisos granulares, aquí solo se evita que un
 * cliente entre a una pantalla que no le corresponde.
 */
const ROLES_DEL_PANEL = ['admin', 'gestor_tienda', 'editor_contenido', 'solo_lectura'];

export const adminGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const authService = inject(AuthService);

  if (!authService.autenticado()) {
    try {
      await authService.obtenerPerfil();
    } catch {
      router.navigate(['/auth']);
      return false;
    }
  }

  if (ROLES_DEL_PANEL.includes(authService.usuario()?.rol ?? '')) {
    return true;
  }

  router.navigate(['/catalog']);
  return false;
};