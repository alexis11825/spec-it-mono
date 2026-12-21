import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ActualizarUsuarioDto, CambiarPasswordDto } from './dto/actualizar-usuario.dto';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: UsersService;

  // Simulamos los métodos del UsersService
  const mockUsersService = {
    obtenerPorId: jest.fn(),
    actualizar: jest.fn(),
    cambiarPassword: jest.fn(),
    eliminarCuenta: jest.fn(),
  };

  // Mock del JwtAuthGuard para que siempre permita el paso
  const mockJwtAuthGuard = {
    canActivate: jest.fn((context: ExecutionContext) => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(mockJwtAuthGuard)
      .compile();

    controller = module.get<UsersController>(UsersController);
    usersService = module.get<UsersService>(UsersService);

    // Limpiamos los mocks antes de cada prueba
    jest.clearAllMocks();
  });

  it('debe estar definido', () => {
    expect(controller).toBeDefined();
  });

  // Helper para crear el objeto req.user
  const mockRequest = (userProps: { id: number; rol: string }) => ({
    user: userProps,
  });

  describe('obtenerMe', () => {
    it('debe retornar el perfil del usuario autenticado usando req.user.id', async () => {
      const req = mockRequest({ id: 5, rol: 'customer' });
      mockUsersService.obtenerPorId.mockResolvedValue({ id: 5, nombre: 'Alexis' });

      const result = await controller.obtenerMe(req as any);

      expect(usersService.obtenerPorId).toHaveBeenCalledWith(5);
      expect(result).toEqual({ id: 5, nombre: 'Alexis' });
    });

    it('debe funcionar para un admin también', async () => {
      const req = mockRequest({ id: 2, rol: 'admin' });
      mockUsersService.obtenerPorId.mockResolvedValue({ id: 2, nombre: 'Admin' });

      const result = await controller.obtenerMe(req as any);

      expect(usersService.obtenerPorId).toHaveBeenCalledWith(2);
      expect(result).toEqual({ id: 2, nombre: 'Admin' });
    });
  });

  describe('obtenerPorId', () => {
    it('debe permitir a un usuario obtener su propia información', async () => {
      const req = mockRequest({ id: 1, rol: 'user' });
      mockUsersService.obtenerPorId.mockResolvedValue({ id: 1, nombre: 'Juan' });

      const result = await controller.obtenerPorId('1', req as any);

      expect(usersService.obtenerPorId).toHaveBeenCalledWith(1);
      expect(result).toEqual({ id: 1, nombre: 'Juan' });
    });

    it('debe permitir a un admin obtener información de otro usuario', async () => {
      const req = mockRequest({ id: 99, rol: 'admin' });
      mockUsersService.obtenerPorId.mockResolvedValue({ id: 1, nombre: 'Juan' });

      const result = await controller.obtenerPorId('1', req as any);

      expect(usersService.obtenerPorId).toHaveBeenCalledWith(1);
      expect(result).toEqual({ id: 1, nombre: 'Juan' });
    });

    it('debe lanzar ForbiddenException si un usuario intenta ver otro perfil', () => {
      const req = mockRequest({ id: 2, rol: 'user' });

      expect(() => controller.obtenerPorId('1', req as any)).toThrow(ForbiddenException);
      expect(usersService.obtenerPorId).not.toHaveBeenCalled();
    });
  });

  describe('actualizar', () => {
    it('debe permitir a un usuario actualizar su propia cuenta', async () => {
      const req = mockRequest({ id: 1, rol: 'user' });
      const dto: ActualizarUsuarioDto = { nombre: 'Nuevo Nombre' } as any;
      mockUsersService.actualizar.mockResolvedValue({ id: 1, nombre: 'Nuevo Nombre' });

      const result = await controller.actualizar('1', dto, req as any);

      expect(usersService.actualizar).toHaveBeenCalledWith(1, dto as any);
      expect(result).toEqual({ id: 1, nombre: 'Nuevo Nombre' });
    });

    it('debe lanzar ForbiddenException si intenta actualizar otra cuenta sin ser admin', () => {
      const req = mockRequest({ id: 2, rol: 'user' });
      const dto: ActualizarUsuarioDto = { nombre: 'Hack' } as any;

      expect(() => controller.actualizar('1', dto, req as any)).toThrow(ForbiddenException);
      expect(usersService.actualizar).not.toHaveBeenCalled();
    });
  });

  describe('cambiarPassword', () => {
    it('debe permitir cambiar la contraseña de su propia cuenta', async () => {
      const req = mockRequest({ id: 1, rol: 'user' });
      const dto: CambiarPasswordDto = {
        passwordActual: 'old123',
        passwordNueva: 'new123',
      } as any;
      mockUsersService.cambiarPassword.mockResolvedValue({ success: true });

      const result = await controller.cambiarPassword('1', dto, req as any);

      expect(usersService.cambiarPassword).toHaveBeenCalledWith(1, 'old123', 'new123');
      expect(result).toEqual({ success: true });
    });

    it('debe lanzar ForbiddenException si intenta cambiar la contraseña de otro', () => {
      const req = mockRequest({ id: 2, rol: 'user' });
      const dto: CambiarPasswordDto = {
        passwordActual: 'old123',
        passwordNueva: 'new123',
      } as any;

      expect(() => controller.cambiarPassword('1', dto, req as any)).toThrow(ForbiddenException);
      expect(usersService.cambiarPassword).not.toHaveBeenCalled();
    });
  });

  describe('eliminarCuenta', () => {
    it('debe permitir a un usuario eliminar su propia cuenta', async () => {
      const req = mockRequest({ id: 1, rol: 'user' });
      mockUsersService.eliminarCuenta.mockResolvedValue({ deleted: true });

      const result = await controller.eliminarCuenta('1', req as any);

      expect(usersService.eliminarCuenta).toHaveBeenCalledWith(1);
      expect(result).toEqual({ deleted: true });
    });

    it('debe permitir a un admin eliminar la cuenta de otro usuario', async () => {
      const req = mockRequest({ id: 99, rol: 'admin' });
      mockUsersService.eliminarCuenta.mockResolvedValue({ deleted: true });

      const result = await controller.eliminarCuenta('1', req as any);

      expect(usersService.eliminarCuenta).toHaveBeenCalledWith(1);
      expect(result).toEqual({ deleted: true });
    });

    it('debe lanzar ForbiddenException si intenta eliminar otra cuenta sin ser admin', () => {
      const req = mockRequest({ id: 2, rol: 'user' });

      expect(() => controller.eliminarCuenta('1', req as any)).toThrow(ForbiddenException);
      expect(usersService.eliminarCuenta).not.toHaveBeenCalled();
    });
  });
});