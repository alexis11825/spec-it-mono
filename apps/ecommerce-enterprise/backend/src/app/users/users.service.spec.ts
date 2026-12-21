import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { UsersService } from './users.service';
import { User } from './user.entity';
import { RolesService } from '../roles/roles.service';

const mockUser: User = {
  id: 1,
  nombre: 'Alexis',
  apellido: 'García',
  telefono: '+53555123456',
  avatar: null,
  direcciones: null,
  monedaPreferida: 'CUP',
  idiomaPreferido: 'es',
  notificacionesEmail: true,
  notificacionesOrdenes: true,
  email: 'alexis@test.com',
  passwordHash: '$2b$10$hashed',
  refreshTokenHash: null,
  activo: true,
  emailVerificado: true,
  activationToken: null,
  activationTokenExpiresAt: null,
  resetToken: null,
  resetTokenExpiresAt: null,
  mfaEnabled: false,
  totpSecret: null,
  rol: 'customer',
  segmento: null,
  notas: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  version: 1,
};

const mockQueryBuilder = {
  where: jest.fn().mockReturnThis(),
  getMany: jest.fn(),
};

const mockRepo = {
  findOneBy: jest.fn(),
  find: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  remove: jest.fn(),
  update: jest.fn(),
  count: jest.fn(),
  query: jest.fn(),
  createQueryBuilder: jest.fn(() => mockQueryBuilder),
};

const haceDias = (dias: number) => new Date(Date.now() - dias * 86_400_000);

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: mockRepo },
        {
          provide: RolesService,
          useValue: {
            nombresDeRolesValidos: jest.fn().mockResolvedValue(['admin', 'customer', 'usuario']),
          },
        },
      ],
    }).compile();
    service = module.get<UsersService>(UsersService);
  });

  it('debe estar definido', () => expect(service).toBeDefined());

  describe('obtenerPorEmail', () => {
    it('debe retornar usuario por email', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(mockUser);
      const result = await service.obtenerPorEmail('alexis@test.com');
      expect(result).toEqual(mockUser);
      expect(mockRepo.findOneBy).toHaveBeenCalledWith({ email: 'alexis@test.com' });
    });

    it('debe retornar null si no existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      expect(await service.obtenerPorEmail('no@existe.com')).toBeNull();
    });
  });

  describe('obtenerEntidadPorId', () => {
    it('debe retornar usuario por id', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(mockUser);
      expect(await service.obtenerEntidadPorId(1)).toEqual(mockUser);
    });

    it('debe retornar null si no existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      expect(await service.obtenerEntidadPorId(999)).toBeNull();
    });
  });

  describe('crear', () => {
    it('debe crear un usuario nuevo', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      mockRepo.create.mockReturnValue(mockUser);
      mockRepo.save.mockResolvedValueOnce(mockUser);

      const result = await service.crear({ email: 'alexis@test.com', nombre: 'Alexis' });
      expect(result).toEqual(mockUser);
      expect(mockRepo.create).toHaveBeenCalled();
      expect(mockRepo.save).toHaveBeenCalled();
    });

    it('debe lanzar ConflictException si el email ya existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(mockUser);
      await expect(service.crear({ email: 'alexis@test.com' })).rejects.toThrow(ConflictException);
    });
  });

  describe('obtenerPorId', () => {
    it('debe retornar usuario sin campos sensibles', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(mockUser);
      const result = await service.obtenerPorId(1);
      expect((result as any).passwordHash).toBeUndefined();
      expect((result as any).refreshTokenHash).toBeUndefined();
      expect(result.email).toBe('alexis@test.com');
    });

    it('debe lanzar NotFoundException si no existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.obtenerPorId(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('actualizar', () => {
    it('debe actualizar campos editables', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser });
      mockRepo.save.mockImplementation(async (u) => u);

      const result = await service.actualizar(1, { nombre: 'Nuevo Nombre' });
      expect(result.nombre).toBe('Nuevo Nombre');
      expect((result as any).passwordHash).toBeUndefined();
    });

    it('debe lanzar NotFoundException si no existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.actualizar(999, { nombre: 'X' })).rejects.toThrow(NotFoundException);
    });

    it('no debe actualizar campos no editables', async () => {
      const saved = { ...mockUser };
      mockRepo.findOneBy.mockResolvedValueOnce(saved);
      mockRepo.save.mockImplementation(async (u) => u);

      await service.actualizar(1, { nombre: 'Nuevo' } as any);
      expect(mockRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ nombre: 'Nuevo' }),
      );
    });

    it('NO debe permitir cambiar el rol vía actualizar (escalada de privilegios)', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser });
      mockRepo.save.mockImplementation(async (u) => u);

      const result = await service.actualizar(1, { rol: 'admin' } as any);
      expect(result.rol).toBe('customer');
    });
  });

  describe('actualizarRol', () => {
    it('debe actualizar el rol del usuario', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser });
      mockRepo.save.mockImplementation(async (u) => u);

      const result = await service.actualizarRol(1, 'admin');
      expect(result.rol).toBe('admin');
      expect((result as any).passwordHash).toBeUndefined();
    });

    it('debe lanzar NotFoundException si el usuario no existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.actualizarRol(999, 'admin')).rejects.toThrow(NotFoundException);
    });

    it('debe rechazar roles no válidos', async () => {
      await expect(service.actualizarRol(1, 'superadmin')).rejects.toThrow(BadRequestException);
      expect(mockRepo.findOneBy).not.toHaveBeenCalled();
    });
  });

  describe('cambiarPassword', () => {
    it('debe lanzar NotFoundException si el usuario no existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.cambiarPassword(999, 'old', 'new')).rejects.toThrow(NotFoundException);
    });

    it('debe lanzar BadRequestException si la contraseña actual es incorrecta', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(mockUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(false);

      await expect(service.cambiarPassword(1, 'wrong', 'new')).rejects.toThrow(BadRequestException);
    });
  });

  describe('eliminarCuenta', () => {
    it('debe eliminar el usuario', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(mockUser);
      mockRepo.remove.mockResolvedValueOnce(mockUser);
      await service.eliminarCuenta(1);
      expect(mockRepo.remove).toHaveBeenCalledWith(mockUser);
    });

    it('debe lanzar NotFoundException si no existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.eliminarCuenta(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('debe retornar todos los usuarios sin campos sensibles', async () => {
      mockRepo.find.mockResolvedValueOnce([mockUser]);
      const result = await service.findAll();
      expect(result).toHaveLength(1);
      expect((result[0] as any).passwordHash).toBeUndefined();
      expect((result[0] as any).refreshTokenHash).toBeUndefined();
    });
  });

  describe('obtenerPorActivationToken', () => {
    it('debe retornar usuario por activationToken', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser, activationToken: 'test-token' });
      const result = await service.obtenerPorActivationToken('test-token');
      expect(result).toMatchObject({ activationToken: 'test-token' });
      expect(mockRepo.findOneBy).toHaveBeenCalledWith({ activationToken: 'test-token' });
    });

    it('debe retornar null si no existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      expect(await service.obtenerPorActivationToken('bad-token')).toBeNull();
    });
  });

  describe('actualizarVerificacion', () => {
    it('debe poner emailVerificado=true, activo=true y activationToken=null', async () => {
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });

      await service.actualizarVerificacion(1);

      expect(mockRepo.update).toHaveBeenCalledWith(1, {
        emailVerificado: true,
        activo: true,
        activationToken: null,
        activationTokenExpiresAt: null,
      });
    });
  });

  describe('actualizarActivationToken', () => {
    it('debe actualizar el activationToken y su expiración', async () => {
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });
      const expiresAt = new Date(Date.now() + 86400000);

      await service.actualizarActivationToken(1, 'new-uuid-token', expiresAt);

      expect(mockRepo.update).toHaveBeenCalledWith(1, { activationToken: 'new-uuid-token', activationTokenExpiresAt: expiresAt });
    });

    it('debe limpiar token y expiración al pasar nulls', async () => {
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });

      await service.actualizarActivationToken(1, null, null);

      expect(mockRepo.update).toHaveBeenCalledWith(1, { activationToken: null, activationTokenExpiresAt: null });
    });
  });

  describe('obtenerPorResetToken', () => {
    it('debe retornar usuario por resetToken', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser, resetToken: 'reset-uuid-token' });
      const result = await service.obtenerPorResetToken('reset-uuid-token');
      expect(result).toMatchObject({ resetToken: 'reset-uuid-token' });
      expect(mockRepo.findOneBy).toHaveBeenCalledWith({ resetToken: 'reset-uuid-token' });
    });

    it('debe retornar null si no existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      expect(await service.obtenerPorResetToken('bad-token')).toBeNull();
    });
  });

  describe('actualizarResetToken', () => {
    it('debe actualizar el resetToken y su expiración', async () => {
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });
      const expiresAt = new Date(Date.now() + 3600000);

      await service.actualizarResetToken(1, 'reset-uuid-token', expiresAt);

      expect(mockRepo.update).toHaveBeenCalledWith(1, { resetToken: 'reset-uuid-token', resetTokenExpiresAt: expiresAt });
    });

    it('debe limpiar resetToken y expiración al pasar nulls', async () => {
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });

      await service.actualizarResetToken(1, null, null);

      expect(mockRepo.update).toHaveBeenCalledWith(1, { resetToken: null, resetTokenExpiresAt: null });
    });
  });

  describe('actualizarPasswordYResetToken', () => {
    it('debe actualizar passwordHash y limpiar resetToken', async () => {
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });

      await service.actualizarPasswordYResetToken(1, 'new-hash');

      expect(mockRepo.update).toHaveBeenCalledWith(1, { passwordHash: 'new-hash', resetToken: null, resetTokenExpiresAt: null });
    });
  });

  describe('count', () => {
    it('debe retornar el conteo de usuarios', async () => {
      mockRepo.count = jest.fn().mockResolvedValueOnce(5);
      expect(await service.count()).toBe(5);
    });
  });

  describe('recalcularSegmento (criterios reales de órdenes)', () => {
    it('debe devolver admin sin consultar órdenes', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser, rol: 'admin' });

      await expect(service.recalcularSegmento(1)).resolves.toBe('admin');
      expect(mockRepo.query).not.toHaveBeenCalled();
    });

    it('debe lanzar NotFoundException si el usuario no existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.recalcularSegmento(99)).rejects.toThrow(NotFoundException);
    });

    it('new: sin órdenes y registrado hace menos de 30 días', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser, segmento: null, createdAt: haceDias(10) });
      mockRepo.query.mockResolvedValueOnce([]);
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });

      await expect(service.recalcularSegmento(1)).resolves.toBe('new');
      expect(mockRepo.update).toHaveBeenCalledWith(1, { segmento: 'new' });
    });

    it('churned: sin órdenes y registrado hace más de 365 días', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser, segmento: null, createdAt: haceDias(400) });
      mockRepo.query.mockResolvedValueOnce([]);
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });

      await expect(service.recalcularSegmento(1)).resolves.toBe('churned');
      expect(mockRepo.update).toHaveBeenCalledWith(1, { segmento: 'churned' });
    });

    it('active: con una orden válida en los últimos 90 días', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser, segmento: null });
      mockRepo.query
        .mockResolvedValueOnce([{ userId: 1, ordenes90: 1, ordenes365: 1, ultimaOrden: haceDias(10), ticketPromedio: '100' }])
        .mockResolvedValueOnce([{ p80: '500' }]);
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });

      await expect(service.recalcularSegmento(1)).resolves.toBe('active');
      expect(mockRepo.update).toHaveBeenCalledWith(1, { segmento: 'active' });
    });

    it('vip: con más de 5 órdenes en el último año', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser, segmento: null });
      mockRepo.query
        .mockResolvedValueOnce([{ userId: 1, ordenes90: 6, ordenes365: 6, ultimaOrden: haceDias(5), ticketPromedio: '50' }])
        .mockResolvedValueOnce([{ p80: '1000' }]);
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });

      await expect(service.recalcularSegmento(1)).resolves.toBe('vip');
      expect(mockRepo.update).toHaveBeenCalledWith(1, { segmento: 'vip' });
    });

    it('vip: con ticket promedio por encima del P80', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser, segmento: null });
      mockRepo.query
        .mockResolvedValueOnce([{ userId: 1, ordenes90: 1, ordenes365: 2, ultimaOrden: haceDias(20), ticketPromedio: '900' }])
        .mockResolvedValueOnce([{ p80: '500' }]);
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });

      await expect(service.recalcularSegmento(1)).resolves.toBe('vip');
    });

    it('inactive: última orden hace 120 días (hueco 90–180)', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser, segmento: null });
      mockRepo.query
        .mockResolvedValueOnce([{ userId: 1, ordenes90: 0, ordenes365: 2, ultimaOrden: haceDias(120), ticketPromedio: '100' }])
        .mockResolvedValueOnce([{ p80: '500' }]);
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });

      await expect(service.recalcularSegmento(1)).resolves.toBe('inactive');
      expect(mockRepo.update).toHaveBeenCalledWith(1, { segmento: 'inactive' });
    });

    it('churned: última orden hace más de 365 días', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser, segmento: null });
      mockRepo.query
        .mockResolvedValueOnce([{ userId: 1, ordenes90: 0, ordenes365: 0, ultimaOrden: haceDias(400), ticketPromedio: '100' }])
        .mockResolvedValueOnce([{ p80: '500' }]);
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });

      await expect(service.recalcularSegmento(1)).resolves.toBe('churned');
      expect(mockRepo.update).toHaveBeenCalledWith(1, { segmento: 'churned' });
    });

    it('no debe escribir si el segmento calculado ya coincide', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...mockUser, segmento: 'active' });
      mockRepo.query
        .mockResolvedValueOnce([{ userId: 1, ordenes90: 1, ordenes365: 1, ultimaOrden: haceDias(10), ticketPromedio: '100' }])
        .mockResolvedValueOnce([{ p80: '500' }]);

      await expect(service.recalcularSegmento(1)).resolves.toBe('active');
      expect(mockRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('recalcularTodosSegmentos', () => {
    it('debe recalcular a todos los clientes no-admin y sobrescribir segmentos viejos', async () => {
      mockQueryBuilder.getMany.mockResolvedValueOnce([
        { ...mockUser, id: 1, segmento: 'inactive', createdAt: haceDias(400) },
        { ...mockUser, id: 2, segmento: 'active', createdAt: haceDias(10) },
      ]);
      mockRepo.query
        .mockResolvedValueOnce([])               // estadísticas agrupadas: sin órdenes
        .mockResolvedValueOnce([{ p80: null }]); // P80 sin datos
      mockRepo.update.mockResolvedValue({ affected: 1 });

      const resultado = await service.recalcularTodosSegmentos();

      expect(mockQueryBuilder.where).toHaveBeenCalledWith('u.rol != :admin', { admin: 'admin' });
      expect(resultado).toEqual(['churned', 'new']);
      expect(mockRepo.update).toHaveBeenCalledTimes(2);
      expect(mockRepo.update).toHaveBeenCalledWith(1, { segmento: 'churned' });
      expect(mockRepo.update).toHaveBeenCalledWith(2, { segmento: 'new' });
    });

    it('no debe actualizar a los clientes cuyo segmento no cambia', async () => {
      mockQueryBuilder.getMany.mockResolvedValueOnce([
        { ...mockUser, id: 1, segmento: 'new', createdAt: haceDias(10) },
      ]);
      mockRepo.query
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ p80: null }]);

      const resultado = await service.recalcularTodosSegmentos();

      expect(resultado).toEqual(['new']);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });
  });
});
