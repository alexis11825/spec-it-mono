import { SetMetadata } from '@nestjs/common';
import { PERMISSIONS_KEY } from './permission.decorator';

/**
 * Decorador para asignar roles requeridos a un controlador o método.
 *
 * Uso:
 *   @Roles('admin')
 *   @Post()
 *   crearProducto() { ... }
 */
export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Re-exporta la clave de metadata de permisos desde el decorador de permisos.
 * Se usará en RolesGuard para verificar permisos granulares.
 */
export { PERMISSIONS_KEY };
