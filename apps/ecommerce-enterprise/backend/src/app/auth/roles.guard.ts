import { CanActivate, ExecutionContext, Injectable, ForbiddenException, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, PERMISSIONS_KEY } from './roles.decorator';
import { RolesService } from '../roles/roles.service';

/**
 * Guard que verifica rol y/o permiso granular por módulo y acción.
 *
 * Sintaxis combinada:
 *   @UseGuards(JwtAuthGuard, RolesGuard)
 *   @Roles('admin', 'gestor_tienda')
 *   @Permission('productos', 'ver')      // Requiere además este permiso
 *   @Post()
 *   crearProducto() { ... }
 *
 * Flujo de protección:
 *   1. `admin` (Administrador Total) hace bypass: equivale a tener todo permiso
 *   2. Si hay @Roles, verificar que `user.rol` esté en la lista → denegar si no
 *   3. Si hay @Permission, verificar que el rol del usuario tenga esos permisos
 *      granulares (RolesService, con caché de 60 s) → denegar si falta alguno
 *   4. Sin @Roles ni @Permission → permitir (la ruta se protege solo con JWT)
 *
 * El guard es fail-closed: si no se puede consultar los permisos, deniega.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly rolesService: RolesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rolesRequeridos = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const permisosRequeridos = this.reflector.getAllAndOverride<{ module: string; action: string }[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    const { user } = context.switchToHttp().getRequest();

    // 1. El administrador total no se limita por permisos
    if (user?.rol === 'admin') {
      return true;
    }

    // 2. Verificar que el rol esté en la lista de roles requeridos
    if (rolesRequeridos && rolesRequeridos.length > 0) {
      if (!user || !user.rol) {
        throw new ForbiddenException('No autorizado: se requiere un rol');
      }
      if (!rolesRequeridos.includes(user.rol)) {
        return false;
      }
    }

    // 3. Verificar permisos granulares
    if (permisosRequeridos && permisosRequeridos.length > 0) {
      if (!user || !user.rol) {
        throw new ForbiddenException('No autorizado: se requiere un permiso');
      }

      let autorizado: boolean;
      try {
        autorizado = await this.rolesService.tienePermisos(user.rol, permisosRequeridos);
      } catch (err: any) {
        // Fail-closed: ante un fallo al consultar permisos no se concede acceso
        this.logger.error(
          `No se pudieron verificar los permisos de "${user.rol}": ${err?.message}`,
        );
        throw new ForbiddenException('No se pudieron verificar los permisos del usuario');
      }

      if (!autorizado) {
        const faltantes = permisosRequeridos.map((p) => `${p.module}:${p.action}`).join(', ');
        throw new ForbiddenException(`No autorizado: falta el permiso ${faltantes}`);
      }
    }

    return true;
  }
}
