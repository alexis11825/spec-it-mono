import { Test, TestingModule } from '@nestjs/testing';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { UnauthorizedException, BadRequestException } from '@nestjs/common';
import { OrderController } from './order.controller';
import { CrearOrdenCommand } from './commands/crear-orden.command';
import { ActualizarEstadoCommand } from './commands/actualizar-estado.command';
import { ServiceUser } from '@project/service-auth';
import { RedisService } from '@project/redis';
import { OrderService } from './order.service';
import { OrderPdfService } from './order-pdf.service';

describe('OrderController', () => {
  let controller: OrderController;
  let commandBus: CommandBus;
  let queryBus: QueryBus;

  const mockUser: ServiceUser = { id: 42, email: 'test@test.com', rol: 'customer' };

  const mockRequest = (authHeader?: string, user?: ServiceUser) =>
    ({
      headers: authHeader ? { authorization: authHeader } : {},
      user: user ?? undefined,
    }) as any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrderController],
      providers: [
        { provide: CommandBus, useValue: { execute: jest.fn() } },
        { provide: QueryBus, useValue: { execute: jest.fn() } },
        { provide: OrderService, useValue: { obtenerPorIdYUserId: jest.fn() } },
        { provide: OrderPdfService, useValue: { generarHtmlOrden: jest.fn() } },
        { provide: RedisService, useValue: { get: jest.fn(), set: jest.fn() } },
      ],
    }).compile();

    controller = module.get<OrderController>(OrderController);
    commandBus = module.get<CommandBus>(CommandBus);
    queryBus = module.get<QueryBus>(QueryBus);
  });

  it('debería estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('obtenerTodas', () => {
    it('debería ejecutar ListarOrdenesQuery con userId del usuario autenticado (customer)', () => {
      (queryBus.execute as jest.Mock).mockResolvedValue({ data: [], total: 0 });
      controller.obtenerTodas(mockRequest('Bearer token', mockUser));
      expect(queryBus.execute).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 42 }),
      );
    });

    it('debería ejecutar ListarOrdenesQuery sin userId cuando el usuario es admin', () => {
      (queryBus.execute as jest.Mock).mockResolvedValue({ data: [], total: 0 });
      const adminUser: ServiceUser = { id: 1, email: 'admin@tienda.com', rol: 'admin' };
      controller.obtenerTodas(mockRequest('Bearer token', adminUser));
      expect(queryBus.execute).toHaveBeenCalledWith(
        expect.objectContaining({ userId: undefined }),
      );
    });

    it('debería lanzar UnauthorizedException sin user en request', () => {
      expect(() => controller.obtenerTodas(mockRequest())).toThrow(UnauthorizedException);
    });

    it('debería propagar status, rango de fechas y búsqueda a la query', () => {
      (queryBus.execute as jest.Mock).mockResolvedValue({ data: [], total: 0 });
      controller.obtenerTodas(
        mockRequest('Bearer token', mockUser),
        '1',
        '20',
        'paid',
        '2026-01-01',
        '2026-12-31',
        undefined,
        '  ana  ',
      );
      expect(queryBus.execute).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'paid',
          from: '2026-01-01',
          to: '2026-12-31',
          q: 'ana',
        }),
      );
    });

    it('debería rechazar una fecha mal formada en vez de llegar a PostgreSQL', () => {
      expect(() =>
        controller.obtenerTodas(mockRequest('Bearer token', mockUser), undefined, undefined, undefined, 'ayer'),
      ).toThrow(BadRequestException);
    });
  });

  describe('obtenerPorId', () => {
    it('debería ejecutar ObtenerOrdenQuery con el ID numérico y userId (customer)', () => {
      (queryBus.execute as jest.Mock).mockResolvedValue({ id: 1 });
      controller.obtenerPorId('1', mockRequest('Bearer token', mockUser));
      expect(queryBus.execute).toHaveBeenCalledWith(
        expect.objectContaining({ id: 1, userId: 42 }),
      );
    });

    it('debería ejecutar ObtenerOrdenQuery sin userId cuando el usuario es admin', () => {
      (queryBus.execute as jest.Mock).mockResolvedValue({ id: 1 });
      const adminUser: ServiceUser = { id: 1, email: 'admin@tienda.com', rol: 'admin' };
      controller.obtenerPorId('1', mockRequest('Bearer token', adminUser));
      expect(queryBus.execute).toHaveBeenCalledWith(
        expect.objectContaining({ id: 1, userId: undefined }),
      );
    });

    it('debería lanzar UnauthorizedException sin user en request', () => {
      expect(() => controller.obtenerPorId('1', mockRequest())).toThrow(UnauthorizedException);
    });
  });

  describe('crear', () => {
    it('debería lanzar UnauthorizedException sin user en request', () => {
      const dto = { items: [], userId: 1 };
      expect(() => controller.crear(dto, mockRequest())).toThrow(UnauthorizedException);
    });

    it('debería ejecutar CrearOrdenCommand con usuario autenticado', () => {
      const dto = {
        items: [{ productId: 1, quantity: 2, price: 10 }],
        userId: 42,
      };

      (commandBus.execute as jest.Mock).mockResolvedValue({ id: 1 });
      controller.crear(dto, mockRequest('Bearer token', mockUser));

      expect(commandBus.execute).toHaveBeenCalledWith(
        expect.any(CrearOrdenCommand),
      );
    });
  });

  describe('actualizarEstado', () => {
    it('debería ejecutar ActualizarEstadoCommand', () => {
      (commandBus.execute as jest.Mock).mockResolvedValue({ id: 1, status: 'confirmed' });
      controller.actualizarEstado('1', { status: 'confirmed' as any }, mockRequest('Bearer token', mockUser));
      expect(commandBus.execute).toHaveBeenCalledWith(
        expect.any(ActualizarEstadoCommand),
      );
    });
  });
});
