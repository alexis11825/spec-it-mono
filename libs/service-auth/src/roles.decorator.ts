import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * Declara los roles permitidos para una ruta.
 * Uso: @Roles('admin') junto con ServiceJwtGuard.
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
