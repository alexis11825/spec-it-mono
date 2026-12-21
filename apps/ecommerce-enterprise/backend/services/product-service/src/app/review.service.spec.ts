import { Test, TestingModule } from '@nestjs/testing';
import { ReviewService } from './review.service';
import { Review } from './review.entity';
import { Product } from './product.entity';
import { NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';

const mockReviewRepo = () => ({
  find: jest.fn(),
  findOneBy: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  remove: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue({
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getRawOne: jest.fn().mockResolvedValue({ promedio: '4.50' }),
  }),
});

const mockProductRepo = () => ({
  findOneBy: jest.fn(),
  update: jest.fn(),
});

describe('ReviewService', () => {
  let service: ReviewService;
  let reviewRepo: any;
  let productRepo: any;

  beforeEach(async () => {
    reviewRepo = mockReviewRepo();
    productRepo = mockProductRepo();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewService,
        { provide: getRepositoryToken(Review), useValue: reviewRepo },
        { provide: getRepositoryToken(Product), useValue: productRepo },
      ],
    }).compile();

    service = module.get(ReviewService);
  });

  it('debe estar definido', () => expect(service).toBeDefined());

  it('crear reseña para producto existente', async () => {
    productRepo.findOneBy.mockResolvedValue({ id: 1, activo: true });
    reviewRepo.create.mockReturnValue({ productId: 1, calificacion: 5, comentario: 'Excelente' });
    reviewRepo.save.mockResolvedValue({ id: 1, productId: 1, calificacion: 5 });
    const result = await service.crear({ productId: 1, calificacion: 5, comentario: 'Excelente', usuarioId: 1, nombreUsuario: 'Test' } as any);
    expect(result.id).toBe(1);
  });

  it('crear reseña para producto inexistente lanza NotFoundException', async () => {
    productRepo.findOneBy.mockResolvedValue(null);
    await expect(service.crear({ productId: 999, calificacion: 5, comentario: 'X', usuarioId: 1, nombreUsuario: 'T' } as any))
      .rejects.toThrow(NotFoundException);
  });

  it('obtenerPorProducto retorna reseñas', async () => {
    reviewRepo.find.mockResolvedValue([{ id: 1, productId: 1 }]);
    const result = await service.obtenerPorProducto(1);
    expect(result.length).toBe(1);
  });

  it('obtenerTodos incluye el nombre del producto para moderación', async () => {
    reviewRepo.find.mockResolvedValue([
      { id: 1, productId: 5, comentario: 'Bueno', product: { id: 5, nombre: 'Laptop HP' } },
      { id: 2, productId: 6, comentario: 'Malo', product: null },
    ]);

    const result = await service.obtenerTodos();

    expect(reviewRepo.find).toHaveBeenCalledWith({
      relations: ['product'],
      order: { createdAt: 'DESC' },
      take: 200,
    });
    expect(result[0].nombreProducto).toBe('Laptop HP');
    expect(result[1].nombreProducto).toBeNull();
  });

  it('eliminar reseña existente', async () => {
    reviewRepo.findOneBy.mockResolvedValue({ id: 1, productId: 1 });
    reviewRepo.remove.mockResolvedValue(undefined);
    const result = await service.eliminar(1);
    expect(result.eliminado).toBe(true);
  });

  it('obtenerPorId lanza NotFoundException si no existe', async () => {
    reviewRepo.findOneBy.mockResolvedValue(null);
    await expect(service.obtenerPorId(999)).rejects.toThrow(NotFoundException);
  });
});
