import { Test, TestingModule } from '@nestjs/testing';
import { AdminUsersController } from './admin-users.controller';
import { UsersService } from '../users/users.service';
import { AuthService } from '../auth/auth.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Reflector } from '@nestjs/core';

describe('AdminUsersController', () => {
  let controller: AdminUsersController;
  let usersService: jest.Mocked<UsersService>;
  let authService: { invitarUsuarioPanel: jest.Mock; reenviarInvitacion: jest.Mock };

  const mockUsersService = {
    findAll: jest.fn(),
    listarClientesPaginados: jest.fn(),
    actualizarSegmento: jest.fn(),
    recalcularTodosSegmentos: jest.fn(),
    exportarCsvClientesCrm: jest.fn(),
  };

  beforeEach(async () => {
    authService = {
      invitarUsuarioPanel: jest.fn(),
      reenviarInvitacion: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminUsersController],
      providers: [
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
        {
          provide: AuthService,
          useValue: authService,
        },
        Reflector, // Necesario para el RolesGuard
      ],
    })
      // Sobrescribimos los guards para aislar la lógica del controlador
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AdminUsersController>(AdminUsersController);
    usersService = module.get(UsersService);
  });

  it('debe estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('listar()', () => {
    it('debe llamar a usersService.findAll y retornar los usuarios', async () => {
      // Arrange
      const resultadoEsperado = [{ id: 1, nombre: 'Admin User' }];
      mockUsersService.findAll.mockResolvedValue(resultadoEsperado);

      // Act
      const resultado = await controller.listar();

      // Assert
      expect(usersService.findAll).toHaveBeenCalledTimes(1);
      expect(resultado).toEqual(resultadoEsperado);
    });
  });

  describe('CRM segmentación', () => {
    describe('listarClientes', () => {
      it('debe llamar a listarClientesPaginados con parámetros paginación', async () => {
        const params = { page: 1, limit: 20, segmento: undefined, busqueda: undefined };
        mockUsersService.listarClientesPaginados.mockResolvedValue({ data: [], total: 0 });

        await controller.listarClientes('1', '20', undefined, undefined);

        expect(usersService.listarClientesPaginados).toHaveBeenCalledWith({ page: 1, limit: 20, segmento: undefined, busqueda: undefined, sortBy: 'createdAt', sortOrder: 'DESC' });
      });

      it('debe pasar filtros de segmento y búsqueda al servicio', async () => {
        const results = Array.from({ length: 2 }, () => ({ data: [], total: 0 }));
        mockUsersService.listarClientesPaginados.mockResolvedValue(results[1]);

        await controller.listarClientes('2', '10', 'active', 'joh');

        expect(usersService.listarClientesPaginados).toHaveBeenLastCalledWith({ page: 2, limit: 10, segmento: 'active', busqueda: 'joh', sortBy: 'createdAt', sortOrder: 'DESC' });
      });
    });

    describe('actualizarSegmento', () => {
      it('debe llamar a actualizarSegmento con el id y el segmento', async () => {
        const dto = { segmento: 'vip' as any };
        mockUsersService.actualizarSegmento.mockResolvedValue({ id: 1, segmento: 'vip' });

        await expect(controller.actualizarSegmento('1', dto)).resolves.toEqual({ id: 1, segmento: 'vip' });

        expect(usersService.actualizarSegmento).toHaveBeenCalledWith(1, dto.segmento);
      });
    });

    describe('recalcularSegmentos', () => {
      it('debe llamar a recalcularTodosSegmentos', async () => {
        mockUsersService.recalcularTodosSegmentos.mockResolvedValue(['active', 'vip', 'new']);

        await controller.recalcularSegmentos({});

        expect(usersService.recalcularTodosSegmentos).toHaveBeenCalledTimes(1);
      });
    });

    describe('exportarCsvClientesCrm', () => {
      it('debe llamar a exportarCsvClientesCrm y llamar al servicio', async () => {
        const resMock = { setHeader: jest.fn(), send: jest.fn() } as any;
        mockUsersService.exportarCsvClientesCrm.mockResolvedValue('id,nombre\n1,Usuario');

        await expect(controller.exportarCsvClientesCrm(resMock)).resolves.toBeUndefined();

        expect(usersService.exportarCsvClientesCrm).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('invitaciones al panel', () => {
    it('invitar() debe delegar en authService.invitarUsuarioPanel', async () => {
      const dto = { nombre: 'Ana', email: 'ana@tienda.cu', rol: 'gestor_tienda' };
      authService.invitarUsuarioPanel.mockResolvedValue({
        mensaje: 'Invitación enviada',
        email: dto.email,
        rol: dto.rol,
      });

      await expect(controller.invitar(dto)).resolves.toEqual({
        mensaje: 'Invitación enviada',
        email: dto.email,
        rol: dto.rol,
      });

      expect(authService.invitarUsuarioPanel).toHaveBeenCalledWith(dto);
    });

    it('reinvitar() debe delegar en authService.reenviarInvitacion con el id numérico', async () => {
      authService.reenviarInvitacion.mockResolvedValue({ mensaje: 'reenviada', email: 'ana@tienda.cu' });

      await controller.reinvitar('12');

      expect(authService.reenviarInvitacion).toHaveBeenCalledWith(12);
    });
  });
});