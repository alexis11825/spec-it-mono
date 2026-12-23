import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import { IS_PUBLIC_KEY } from './public.decorator';
import { ROLES_KEY } from './roles.decorator';

export interface ServiceUser {
  id: number;
  email?: string;
  rol?: string;
}

/**
 * Guard de verificación JWT para los microservicios internos.
 *
 * Verifica la FIRMA del token Bearer (reenviado por el API Gateway) usando
 * el mismo JWT_SECRET que el gateway. No lo sustituye: garantiza que ningún
 * microservicio acepte peticiones sin autenticar aunque su puerto sea
 * alcanzable directamente (sin pasar por el gateway).
 *
 * Rutas excluidas:
 * - Marcadas con @Public() (webhooks de pasarelas, health, catálogos públicos)
 * - Endpoints de health (sondas Docker/K8s)
 * - /metrics (scrape de Prometheus, que no lleva JWT)
 */
@Injectable()
export class ServiceJwtGuard implements CanActivate {
  private readonly logger = new Logger(ServiceJwtGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const esPublico = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (esPublico) return true;

    const request = context.switchToHttp().getRequest();
    const url: string = request.url ?? '';
    if (url.includes('/health') || /^\/metrics(\/|\?|$)/.test(url)) return true;

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      this.logger.error('JWT_SECRET no definido — rechazando petición');
      throw new UnauthorizedException('Servicio sin configuración de autenticación');
    }

    const authHeader: string | undefined = request.headers?.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token de autorización requerido');
    }

    const token = authHeader.slice('Bearer '.length);
    let payload: { sub?: number | string; email?: string; rol?: string };
    try {
      payload = jwt.verify(token, secret) as typeof payload;
    } catch {
      throw new UnauthorizedException('Token inválido o expirado');
    }

    if (payload.sub === undefined || payload.sub === null) {
      throw new UnauthorizedException('Token sin sujeto (sub)');
    }

    const user: ServiceUser = {
      id: typeof payload.sub === 'number' ? payload.sub : parseInt(String(payload.sub), 10),
      email: payload.email,
      rol: payload.rol,
    };
    request.user = user;

    const rolesRequeridos = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (rolesRequeridos?.length && !rolesRequeridos.includes(user.rol ?? '')) {
      throw new ForbiddenException('No tiene permisos para acceder a este recurso');
    }

    return true;
  }
}
