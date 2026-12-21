import { Test, TestingModule } from '@nestjs/testing';
import { ReviewProxyController } from './review-proxy.controller';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { ExecutionContext } from '@nestjs/common';

describe('ReviewProxyController', () => {
  let controller: ReviewProxyController;
  let proxyService: HttpProxyService;

  // Simulamos los métodos del HttpProxyService
  const mockProxyService = {
    forward: jest.fn(),
  };

  // Mock del JwtAuthGuard para que siempre permita el paso en las rutas protegidas
  const mockJwtAuthGuard = {
    canActivate: jest.fn((context: ExecutionContext) => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReviewProxyController],
      providers: [
        {
          provide: HttpProxyService,
          useValue: mockProxyService,
        },
      ],
    })
      // Sobrescribimos el guard real con nuestro mock
      .overrideGuard(JwtAuthGuard)
      .useValue(mockJwtAuthGuard)
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ReviewProxyController>(ReviewProxyController);
    proxyService = module.get<HttpProxyService>(HttpProxyService);

    // Limpiamos los mocks antes de cada prueba
    jest.clearAllMocks();
  });

  it('debe estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('listarTodas', () => {
    it('debe llamar a proxy.forward para listar todas las reseñas (moderación)', async () => {
      const expectedResult = [{ id: 'rev-1', productId: 5, nombreProducto: 'Laptop HP' }];
      mockProxyService.forward.mockResolvedValue(expectedResult);

      const result = await controller.listarTodas();

      expect(mockProxyService.forward).toHaveBeenCalledWith('products', 'reviews', 'GET');
      expect(result).toEqual(expectedResult);
    });
  });

  describe('obtenerPorProducto', () => {
    it('debe llamar a proxy.forward con los parámetros correctos para obtener reseñas de un producto', async () => {
      const productId = 'prod-123';
      const expectedResult = [{ id: 'rev-1', rating: 5 }];
      mockProxyService.forward.mockResolvedValue(expectedResult);

      const result = await controller.obtenerPorProducto(productId);

      expect(mockProxyService.forward).toHaveBeenCalledWith(
        'products',
        `reviews/product/${productId}`,
        'GET',
      );
      expect(result).toEqual(expectedResult);
    });
  });

  describe('obtenerPorId', () => {
    it('debe llamar a proxy.forward con los parámetros correctos para obtener una reseña por ID', async () => {
      const reviewId = 'rev-456';
      const expectedResult = { id: reviewId, rating: 4 };
      mockProxyService.forward.mockResolvedValue(expectedResult);

      const result = await controller.obtenerPorId(reviewId);

      expect(mockProxyService.forward).toHaveBeenCalledWith(
        'products',
        `reviews/${reviewId}`,
        'GET',
      );
      expect(result).toEqual(expectedResult);
    });
  });

  describe('crear', () => {
    it('debe inyectar el ID del usuario desde req.user.id y el email como nombreUsuario', async () => {
      const body = { rating: 5, comment: 'Excelente producto' };
      const req = {
        user: {
          id: 42,
          email: 'juan@test.com',
          rol: 'customer',
        },
      };
      const expectedResult = { id: 'new-rev', ...body };
      mockProxyService.forward.mockResolvedValue(expectedResult);

      const result = await controller.crear(body, req);

      const expectedPayload = {
        ...body,
        usuarioId: 42,
        nombreUsuario: 'juan@test.com',
      };

      expect(mockProxyService.forward).toHaveBeenCalledWith(
        'products',
        'reviews',
        'POST',
        expectedPayload,
      );
      expect(result).toEqual(expectedResult);
    });

    it('debe usar "Usuario" como nombre por defecto si no hay email', async () => {
      const body = { rating: 2 };
      const req = {
        user: {
          id: 7,
          rol: 'customer',
        },
      };
      mockProxyService.forward.mockResolvedValue({ success: true });

      await controller.crear(body, req);

      const expectedPayload = {
        ...body,
        usuarioId: 7,
        nombreUsuario: 'Usuario',
      };

      expect(mockProxyService.forward).toHaveBeenCalledWith(
        'products',
        'reviews',
        'POST',
        expectedPayload,
      );
    });
  });

  describe('eliminar', () => {
    it('debe llamar a proxy.forward con los parámetros correctos para eliminar una reseña', async () => {
      const reviewId = 'rev-999';
      mockProxyService.forward.mockResolvedValue({ deleted: true });

      const result = await controller.eliminar(reviewId);

      expect(mockProxyService.forward).toHaveBeenCalledWith(
        'products',
        `reviews/${reviewId}`,
        'DELETE',
      );
      expect(result).toEqual({ deleted: true });
    });
  });
});