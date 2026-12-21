import { Test, TestingModule } from '@nestjs/testing';
import { ReviewController } from './review.controller';
import { ReviewService } from './review.service';

describe('ReviewController', () => {
  let controller: ReviewController;
  let reviewService: { obtenerTodos: jest.Mock; obtenerPorProducto: jest.Mock; obtenerPorId: jest.Mock; crear: jest.Mock; eliminar: jest.Mock };

  beforeEach(async () => {
    reviewService = {
      obtenerTodos: jest.fn().mockResolvedValue([]),
      obtenerPorProducto: jest.fn().mockResolvedValue([]),
      obtenerPorId: jest.fn().mockResolvedValue({ id: 1, comentario: 'Bueno' }),
      crear: jest.fn().mockResolvedValue({ id: 1, calificacion: 5, comentario: 'Excelente' }),
      eliminar: jest.fn().mockResolvedValue({ eliminado: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReviewController],
      providers: [{ provide: ReviewService, useValue: reviewService }],
    }).compile();

    controller = module.get(ReviewController);
  });

  it('debe estar definido', () => {
    expect(controller).toBeDefined();
  });

  it('obtenerTodos delega al servicio (listado de moderación)', async () => {
    reviewService.obtenerTodos.mockResolvedValue([{ id: 1, productId: 5, nombreProducto: 'Laptop HP' }]);
    const result = await controller.obtenerTodos();
    expect(reviewService.obtenerTodos).toHaveBeenCalled();
    expect(result.length).toBe(1);
  });

  it('obtenerPorProducto delega al servicio con productId numérico', async () => {
    reviewService.obtenerPorProducto.mockResolvedValue([{ id: 1, productId: 5 }]);
    const result = await controller.obtenerPorProducto('5');
    expect(reviewService.obtenerPorProducto).toHaveBeenCalledWith(5);
    expect(result.length).toBe(1);
  });

  it('obtenerPorId delega al servicio con id numérico', async () => {
    reviewService.obtenerPorId.mockResolvedValue({ id: 3, comentario: 'OK' });
    const result = await controller.obtenerPorId('3');
    expect(reviewService.obtenerPorId).toHaveBeenCalledWith(3);
    expect(result.id).toBe(3);
  });

  it('crear delega al servicio con el DTO', async () => {
    const dto = { productId: 1, calificacion: 5, comentario: 'Excelente', usuarioId: 1, nombreUsuario: 'Test' };
    reviewService.crear.mockResolvedValue({ id: 1, ...dto });
    const result = await controller.crear(dto as any);
    expect(reviewService.crear).toHaveBeenCalledWith(dto);
    expect(result.id).toBe(1);
  });

  it('eliminar delega al servicio con id numérico', async () => {
    await controller.eliminar('7');
    expect(reviewService.eliminar).toHaveBeenCalledWith(7);
  });
});
