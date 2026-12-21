import { AuthGuard } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';

/**
 * Autenticación opcional para rutas públicas.
 *
 * Si la petición trae un token válido, Passport deja `req.user` disponible; si
 * no lo trae (o es inválido) la petición continúa como anónima en lugar de
 * responder 401. Se usa en `GET /coupons/validate`: el carrito de invitado
 * debe poder validar un cupón, pero el `userId` con el que se comprueba el
 * límite por usuario tiene que salir del token y no de la query.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = unknown>(_err: unknown, user: TUser): TUser {
    // Passport entrega `false` (no `null`) cuando no hay usuario; ambos casos
    // significan "anónimo" y deben continuar sin excepción.
    return (user || null) as TUser;
  }
}
