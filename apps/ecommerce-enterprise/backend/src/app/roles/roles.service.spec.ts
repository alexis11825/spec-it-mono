import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PermissionEntity, RoleEntity } from '../auth/permission.entity';
import { User } from '../users/user.entity';
import { RolesService } from './roles.service';

function permiso(module: string, action: string): PermissionEntity {
  return { id: 0, module, action, description: null, isSystem: true } as PermissionEntity;
}

function rol(overrides: Partial<RoleEntity> = {}): RoleEntity {
  return {
    id: 1,
    name: 'gestor_tienda',
    displayName: 'Gestor de Tienda',
    description: 'rol',
    isSystem: true,
    permissions: [],
    ...overrides,
  } as RoleEntity;
}

describe('RolesService', () => {
  let service: RolesService;
  let rolRepo: Record<string, jest.Mock>;
  let permisoRepo: Record<string, jest.Mock>;
  let userRepo: Record<string, jest.Mock>;

  const todosLosPermisos: PermissionEntity[] = [
    permiso('pedidos', 'ver'),
    permiso('pedidos', 'crear'),
    permiso('pedidos', 'exportar'),
    permiso('productos', 'editar'),
    permiso('inventario', 'eliminar'),
    permiso('envios', 'ver'),
    permiso('cupones', 'crear'),
    permiso('resenas', 'editar'),
    permiso('resenas', 'eliminar'),
    permiso('usuarios', 'ver'),
    permiso('usuarios', 'editar'),
    permiso('auditoria', 'ver'),
    permiso('configuracion', 'editar'),
    permiso('conciliacion', 'exportar'),
    permiso('otros', 'ver'),
  ];

  beforeEach(async () => {
    rolRepo = {
      find: jest.fn(),
      findOne: jest.fn(),
      findOneBy: jest.fn(),
      create: jest.fn((datos) => ({ id: 10, ...datos })),
      save: jest.fn((datos) => Promise.resolve(datos)),
      remove: jest.fn(),
    };
    permisoRepo = { find: jest.fn() };
    userRepo = { count: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesService,
        { provide: getRepositoryToken(RoleEntity), useValue: rolRepo },
        { provide: getRepositoryToken(PermissionEntity), useValue: permisoRepo },
        { provide: getRepositoryToken(User), useValue: userRepo },
      ],
    }).compile();

    service = module.get(RolesService);
  });

  describe('garantizarRolesDelSistema', () => {
    it('no crea nada si todos los roles del sistema ya existen', async () => {
      rolRepo.find.mockResolvedValue([
        rol({ name: 'admin' }),
        rol({ name: 'gestor_tienda' }),
        rol({ name: 'editor_contenido' }),
        rol({ name: 'solo_lectura' }),
      ]);

      await service.garantizarRolesDelSistema();

      expect(permisoRepo.find).not.toHaveBeenCalled();
      expect(rolRepo.save).not.toHaveBeenCalled();
    });

    it('crea los roles faltantes con los permisos que le corresponden a cada uno', async () => {
      rolRepo.find.mockResolvedValue([]);
      permisoRepo.find.mockResolvedValue(todosLosPermisos);

      await service.garantizarRolesDelSistema();

      expect(rolRepo.save).toHaveBeenCalledTimes(4);
      const creados = rolRepo.create.mock.calls.map(([d]) => d);
      const admin = creados.find((r) => r.name === 'admin');
      const gestor = creados.find((r) => r.name === 'gestor_tienda');
      const editor = creados.find((r) => r.name === 'editor_contenido');
      const lectura = creados.find((r) => r.name === 'solo_lectura');

      const claves = (r: { permissions: PermissionEntity[] }) =>
        r.permissions.map((p) => `${p.module}:${p.action}`).sort();

      expect(claves(admin)).toHaveLength(todosLosPermisos.length);
      // Gestor: pedidos/productos/inventario/envios/cupones CRUD; resenas CRUD;
      // usuarios y auditoria solo ver; configuracion ver/editar; conciliacion CRUD;
      // no puede editar usuarios ni borrar otros módulos.
      expect(claves(gestor)).toEqual(
        [
          'pedidos:ver',
          'pedidos:crear',
          'productos:editar',
          'inventario:eliminar',
          'envios:ver',
          'cupones:crear',
          'resenas:editar',
          'resenas:eliminar',
          'usuarios:ver',
          'auditoria:ver',
          'configuracion:editar',
          'conciliacion:exportar',
        ].sort(),
      );
      expect(claves(editor)).toEqual(['productos:editar', 'resenas:editar'].sort());
      expect(claves(lectura)).toEqual(
        ['auditoria:ver', 'envios:ver', 'otros:ver', 'pedidos:ver', 'usuarios:ver'],
      );
    });

    it('no falla el arranque si la siembra lanza un error', async () => {
      rolRepo.find.mockRejectedValue(new Error('base caída'));
      await expect(service.onModuleInit()).resolves.toBeUndefined();
    });
  });

  describe('consultas', () => {
    it('lista roles con sus permisos ordenados por id', async () => {
      rolRepo.find.mockResolvedValue([rol()]);
      await expect(service.listarRoles()).resolves.toHaveLength(1);
      expect(rolRepo.find).toHaveBeenCalledWith({ relations: ['permissions'], order: { id: 'ASC' } });
    });

    it('lista permisos ordenados por módulo y acción', async () => {
      permisoRepo.find.mockResolvedValue(todosLosPermisos);
      await expect(service.listarPermisos()).resolves.toHaveLength(todosLosPermisos.length);
      expect(permisoRepo.find).toHaveBeenCalledWith({ order: { module: 'ASC', action: 'ASC' } });
    });

    it('obtenerRol devuelve el rol si existe', async () => {
      const encontrado = rol({ id: 5 });
      rolRepo.findOne.mockResolvedValue(encontrado);
      await expect(service.obtenerRol(5)).resolves.toBe(encontrado);
      expect(rolRepo.findOne).toHaveBeenCalledWith({ where: { id: 5 }, relations: ['permissions'] });
    });

    it('obtenerRol lanza NotFound si no existe', async () => {
      rolRepo.findOne.mockResolvedValue(null);
      await expect(service.obtenerRol(99)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('nombresDeRolesValidos devuelve los nombres', async () => {
      rolRepo.find.mockResolvedValue([{ name: 'admin' }, { name: 'gestor_tienda' }]);
      await expect(service.nombresDeRolesValidos()).resolves.toEqual(['admin', 'gestor_tienda']);
      expect(rolRepo.find).toHaveBeenCalledWith({ select: ['name'] });
    });

    it('etiquetaPanel devuelve la etiqueta usada en logs', () => {
      expect(RolesService.etiquetaPanel).toBe('PANEL');
    });
  });

  describe('obtenerClavesDeRol y tienePermisos', () => {
    it('devuelve el conjunto de claves modulo:accion del rol', async () => {
      rolRepo.findOne.mockResolvedValue(rol({ permissions: [permiso('pedidos', 'ver')] }));

      const claves = await service.obtenerClavesDeRol('gestor_tienda');

      expect([...claves]).toEqual(['pedidos:ver']);
    });

    it('devuelve conjunto vacío si el rol no existe', async () => {
      rolRepo.findOne.mockResolvedValue(null);
      await expect(service.obtenerClavesDeRol('fantasma')).resolves.toEqual(new Set());
    });

    it('cachea el resultado durante el TTL de 60 s', async () => {
      rolRepo.findOne.mockResolvedValue(rol({ permissions: [permiso('pedidos', 'ver')] }));
      const ahora = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);

      await service.obtenerClavesDeRol('gestor_tienda');
      ahora.mockReturnValue(1_030_000);
      await service.obtenerClavesDeRol('gestor_tienda');

      expect(rolRepo.findOne).toHaveBeenCalledTimes(1);
      ahora.mockReturnValue(1_061_000);
      await service.obtenerClavesDeRol('gestor_tienda');
      expect(rolRepo.findOne).toHaveBeenCalledTimes(2);
      ahora.mockRestore();
    });

    it('invalida la caché de un rol concreto y de todos', async () => {
      rolRepo.findOne.mockResolvedValue(rol({ permissions: [] }));

      await service.obtenerClavesDeRol('gestor_tienda');
      await service.obtenerClavesDeRol('editor_contenido');
      expect(rolRepo.findOne).toHaveBeenCalledTimes(2);

      service.invalidarCache('gestor_tienda');
      await service.obtenerClavesDeRol('gestor_tienda');
      await service.obtenerClavesDeRol('editor_contenido');
      expect(rolRepo.findOne).toHaveBeenCalledTimes(3);

      service.invalidarCache();
      await service.obtenerClavesDeRol('gestor_tienda');
      await service.obtenerClavesDeRol('editor_contenido');
      expect(rolRepo.findOne).toHaveBeenCalledTimes(5);
    });

    it('tienePermisos devuelve true si no se exige ninguno', async () => {
      await expect(service.tienePermisos('cualquiera', [])).resolves.toBe(true);
      expect(rolRepo.findOne).not.toHaveBeenCalled();
    });

    it('tienePermisos exige todos los permisos', async () => {
      rolRepo.findOne.mockResolvedValue(
        rol({
          permissions: [permiso('pedidos', 'ver'), permiso('resenas', 'editar')],
        }),
      );

      await expect(
        service.tienePermisos('gestor_tienda', [
          { module: 'pedidos', action: 'ver' },
          { module: 'resenas', action: 'editar' },
        ]),
      ).resolves.toBe(true);
      await expect(
        service.tienePermisos('gestor_tienda', [{ module: 'usuarios', action: 'editar' }]),
      ).resolves.toBe(false);
    });
  });

  describe('crear', () => {
    it('rechaza nombres inválidos', async () => {
      await expect(service.crear({ name: 'ab', displayName: 'X' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(service.crear({ name: 'Con espacios', displayName: 'X' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(service.crear({ name: '', displayName: 'X' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rechaza nombre visible vacío', async () => {
      await expect(service.crear({ name: 'mi_rol', displayName: '   ' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rechaza recrear un rol del sistema', async () => {
      await expect(
        service.crear({ name: 'admin', displayName: 'Admin' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rechaza un nombre ya existente', async () => {
      rolRepo.findOneBy.mockResolvedValue(rol({ name: 'mi_rol' }));
      await expect(
        service.crear({ name: 'mi_rol', displayName: 'Mi rol' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('crea el rol normalizando el nombre e ignorando la caché previa', async () => {
      rolRepo.findOneBy.mockResolvedValue(null);
      rolRepo.findOne.mockResolvedValue(rol({ name: 'mi_rol', displayName: 'Mi Rol', isSystem: false }));
      permisoRepo.find.mockResolvedValue([permiso('pedidos', 'ver')]);

      const creado = await service.crear({
        name: ' Mi_Rol ',
        displayName: ' Mi Rol ',
        description: 'descripción',
        permisos: ['pedidos:ver', 'pedidos:ver', ' '],
      });

      expect(rolRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'mi_rol',
          displayName: 'Mi Rol',
          description: 'descripción',
          isSystem: false,
        }),
      );
      expect(creado.name).toBe('mi_rol');
    });

    it('crea un rol sin permisos', async () => {
      rolRepo.findOneBy.mockResolvedValue(null);
      const creado = await service.crear({ name: 'vacio', displayName: 'Vacío' });
      expect(creado.permissions).toEqual([]);
    });

    it('rechaza permisos con formato inválido', async () => {
      rolRepo.findOneBy.mockResolvedValue(null);
      await expect(
        service.crear({ name: 'mi_rol', displayName: 'Rol', permisos: ['sin-dos-puntos'] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rechaza permisos inexistentes listando las claves desconocidas', async () => {
      rolRepo.findOneBy.mockResolvedValue(null);
      permisoRepo.find.mockResolvedValue([permiso('pedidos', 'ver')]);
      await expect(
        service.crear({
          name: 'mi_rol',
          displayName: 'Rol',
          permisos: ['pedidos:ver', 'modulo:accion'],
        }),
      ).rejects.toThrow('modulo:accion');
    });
  });

  describe('actualizar', () => {
    it('propaga NotFound si el rol no existe', async () => {
      rolRepo.findOne.mockResolvedValue(null);
      await expect(service.actualizar(99, { displayName: 'X' })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('no permite modificar roles del sistema', async () => {
      rolRepo.findOne.mockResolvedValue(rol({ isSystem: true }));
      await expect(service.actualizar(1, { displayName: 'Otro' })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('rechaza un displayName vacío', async () => {
      rolRepo.findOne.mockResolvedValue(rol({ isSystem: false }));
      await expect(service.actualizar(1, { displayName: '  ' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('actualiza displayName, description y permisos', async () => {
      rolRepo.findOne.mockResolvedValue(rol({ id: 2, name: 'mi_rol', isSystem: false }));
      permisoRepo.find.mockResolvedValue([permiso('resenas', 'ver')]);

      const actualizado = await service.actualizar(2, {
        displayName: ' Nuevo nombre ',
        description: null,
        permisos: ['resenas:ver'],
      });

      expect(actualizado.displayName).toBe('Nuevo nombre');
      expect(actualizado.description).toBeNull();
      expect(actualizado.permissions).toHaveLength(1);
      expect(rolRepo.save).toHaveBeenCalledWith(actualizado);
    });

    it('guarda aunque no se envíen cambios', async () => {
      const existente = rol({ id: 2, isSystem: false });
      rolRepo.findOne.mockResolvedValue(existente);
      await expect(service.actualizar(2, {})).resolves.toBe(existente);
    });
  });

  describe('eliminar', () => {
    it('no permite eliminar roles del sistema', async () => {
      rolRepo.findOne.mockResolvedValue(rol({ isSystem: true }));
      await expect(service.eliminar(1)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('no permite eliminar un rol asignado a usuarios', async () => {
      rolRepo.findOne.mockResolvedValue(rol({ id: 2, isSystem: false }));
      userRepo.count.mockResolvedValue(3);
      await expect(service.eliminar(2)).rejects.toBeInstanceOf(ConflictException);
    });

    it('elimina un rol sin usuarios y devuelve eliminado=true', async () => {
      const existente = rol({ id: 2, isSystem: false });
      rolRepo.findOne.mockResolvedValue(existente);
      userRepo.count.mockResolvedValue(0);

      await expect(service.eliminar(2)).resolves.toEqual({ eliminado: true });
      expect(rolRepo.remove).toHaveBeenCalledWith(existente);
    });
  });
});
