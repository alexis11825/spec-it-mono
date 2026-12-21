import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

/**
 * Impide que `PATCH /users/:id` acepte un cambio de rol.
 *
 * Tiene que ser un guard y no una validación del DTO: los guards se ejecutan
 * antes de los pipes, y el `ValidationPipe` global (whitelist +
 * forbidNonWhitelisted) rechazaría `rol` con un 400 genérico, indistinguible
 * de un campo desconocido. Aquí el intento de escalada de privilegios se
 * responde como lo que es, un 403.
 *
 * El rol solo se cambia en `PATCH /admin/users/:id/rol` (RolesGuard + admin).
 */
@Injectable()
export class RolInmutableGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const body: unknown = request?.body;

    if (body && typeof body === 'object' && 'rol' in body) {
      throw new ForbiddenException(
        'El rol no se puede modificar desde este endpoint. Use PATCH /api/v1/admin/users/:id/rol.',
      );
    }

    return true;
  }
}
