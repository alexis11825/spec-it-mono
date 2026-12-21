import { SetMetadata } from '@nestjs/common';

/**
 * Decorador para asignar permisos granulares por módulo y acción.
 *
 * Uso en controladores:
 *   @UseGuards(JwtAuthGuard, RolesGuard)
 *   @Permission('productos', 'ver')     // Sólo quien tenga 'productos:ver' puede acceder
 *   @Permission('pedidos', 'crear')     // o bien bloquear explícitamente
 *   @Permission('pedidos', 'eliminar')
 *
 * Si no se especifica @Permission(), se omite y el guard delega a @Roles().
 */
export const PERMISSIONS_KEY = 'permissions';
export const Permission = (module: string, action: string) =>
  SetMetadata(PERMISSIONS_KEY, [{ module, action }]);
