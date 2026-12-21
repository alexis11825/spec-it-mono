import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY, PERMISSIONS_KEY } from './roles.decorator';
import { RolesService } from '../roles/roles.service';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;
  let rolesService: { tienePermisos: jest.Mock; obtenerClavesDeRol: jest.Mock };

  beforeEach(() => {
    reflector = new Reflector();
    rolesService = {
      tienePermisos: jest.fn().mockResolvedValue(true),
      obtenerClavesDeRol: jest.fn().mockResolvedValue(new Set<string>()),
    };
    guard = new RolesGuard(reflector, rolesService as unknown as RolesService);
  });

  function makeContext(user?: any): ExecutionContext {
    return {
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;
  }

  /** Simula la metadata declarada con @Roles y @Permission. */
  function mockMetadata(meta: {
    roles?: string[];
    permissions?: Array<{ module: string; action: string }>;
  }): void {
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
      if (key === ROLES_KEY) return meta.roles as any;
      if (key === PERMISSIONS_KEY) return meta.permissions as any;
      return undefined as any;
    });
  }

  describe('sin metadata', () => {
    it('debe permitir el paso (la ruta solo exige JWT)', async () => {
      mockMetadata({});
      await expect(guard.canActivate(makeContext({ rol: 'customer' }))).resolves.toBe(true);
      expect(rolesService.tienePermisos).not.toHaveBeenCalled();
    });

    it('debe permitir con un array de roles vacío', async () => {
      mockMetadata({ roles: [] });
      await expect(guard.canActivate(makeContext({ rol: 'customer' }))).resolves.toBe(true);
    });
  });

  describe('bypass del administrador total', () => {
    it('debe permitir admin aunque se exija un rol distinto', async () => {
      mockMetadata({ roles: ['gestor_tienda'] });
      await expect(guard.canActivate(makeContext({ rol: 'admin' }))).resolves.toBe(true);
    });

    it('debe permitir admin sin consultar permisos granulares', async () => {
      mockMetadata({ permissions: [{ module: 'usuarios', action: 'editar' }] });
      await expect(guard.canActivate(makeContext({ rol: 'admin' }))).resolves.toBe(true);
      expect(rolesService.tienePermisos).not.toHaveBeenCalled();
    });
  });

  describe('@Roles', () => {
    it('debe permitir si el rol está en los requeridos', async () => {
      mockMetadata({ roles: ['admin', 'gestor_tienda'] });
      await expect(guard.canActivate(makeContext({ rol: 'gestor_tienda' }))).resolves.toBe(true);
    });

    it('debe denegar si el rol no está en los requeridos', async () => {
      mockMetadata({ roles: ['admin'] });
      await expect(guard.canActivate(makeContext({ rol: 'customer' }))).resolves.toBe(false);
    });

    it('debe lanzar si no hay usuario en la request', async () => {
      mockMetadata({ roles: ['admin'] });
      await expect(guard.canActivate(makeContext())).rejects.toThrow(
        'No autorizado: se requiere un rol',
      );
    });

    it('debe lanzar si el usuario no tiene rol', async () => {
      mockMetadata({ roles: ['admin'] });
      await expect(guard.canActivate(makeContext({}))).rejects.toThrow(
        'No autorizado: se requiere un rol',
      );
    });
  });

  describe('@Permission', () => {
    it('debe permitir si el rol posee el permiso requerido', async () => {
      mockMetadata({ permissions: [{ module: 'pedidos', action: 'ver' }] });
      await expect(guard.canActivate(makeContext({ rol: 'gestor_tienda' }))).resolves.toBe(true);
      expect(rolesService.tienePermisos).toHaveBeenCalledWith('gestor_tienda', [
        { module: 'pedidos', action: 'ver' },
      ]);
    });

    it('debe denegar con 403 si falta el permiso e indicar cuál', async () => {
      rolesService.tienePermisos.mockResolvedValue(false);
      mockMetadata({ permissions: [{ module: 'usuarios', action: 'editar' }] });

      await expect(guard.canActivate(makeContext({ rol: 'solo_lectura' }))).rejects.toThrow(
        ForbiddenException,
      );
      await expect(guard.canActivate(makeContext({ rol: 'solo_lectura' }))).rejects.toThrow(
        'usuarios:editar',
      );
    });

    it('debe lanzar si no hay usuario y se exige permiso', async () => {
      mockMetadata({ permissions: [{ module: 'pedidos', action: 'ver' }] });
      await expect(guard.canActivate(makeContext())).rejects.toThrow(
        'No autorizado: se requiere un permiso',
      );
    });

    it('debe cerrar el paso si falla la consulta de permisos (fail-closed)', async () => {
      rolesService.tienePermisos.mockRejectedValue(new Error('bd caída'));
      mockMetadata({ permissions: [{ module: 'pedidos', action: 'ver' }] });

      await expect(guard.canActivate(makeContext({ rol: 'gestor_tienda' }))).rejects.toThrow(
        'No se pudieron verificar los permisos del usuario',
      );
    });
  });

  describe('@Roles + @Permission', () => {
    it('debe exigir ambas condiciones', async () => {
      rolesService.tienePermisos.mockResolvedValue(false);
      mockMetadata({
        roles: ['admin', 'gestor_tienda'],
        permissions: [{ module: 'pedidos', action: 'eliminar' }],
      });

      await expect(guard.canActivate(makeContext({ rol: 'gestor_tienda' }))).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});