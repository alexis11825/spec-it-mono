import { Test, TestingModule } from '@nestjs/testing';
import { ProductService } from './product.service';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Product } from './product.entity';
import { RedisService } from '@project/redis';

const mockRepo = () => ({
  find: jest.fn(),
  findOneBy: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue({
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getRawMany: jest.fn().mockResolvedValue([{ categoria: 'Laptops' }]),
  }),
});

const mockRedis = () => ({
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue('OK'),
  del: jest.fn().mockResolvedValue(1),
  keys: jest.fn().mockResolvedValue([]),
});

describe('ProductService', () => {
  let service: ProductService;
  let repo;
  let redis: ReturnType<typeof mockRedis>;

  beforeEach(async () => {
    redis = mockRedis();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductService,
        { provide: getRepositoryToken(Product), useFactory: mockRepo },
        { provide: RedisService, useValue: redis },
      ],
    }).compile();

    service = module.get(ProductService);
    repo = module.get(getRepositoryToken(Product));
  });

  it('debe estar definido', () => expect(service).toBeDefined());

  describe('obtenerTodos', () => {
    it('retorna productos activos', async () => {
      repo.find.mockResolvedValue([{ id: 1, activo: true }]);
      const result = await service.obtenerTodos();
      expect(result).toEqual([{ id: 1, activo: true }]);
    });
  });

  describe('obtenerPorId', () => {
    it('retorna un producto existente', async () => {
      repo.findOneBy.mockResolvedValue({ id: 1, activo: true });
      const result = await service.obtenerPorId(1);
      expect(result).toEqual({ id: 1, activo: true });
    });

    it('lanza NotFoundException si no existe', async () => {
      repo.findOneBy.mockResolvedValue(null);
      await expect(service.obtenerPorId(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('crear', () => {
    it('crea un producto válido', async () => {
      repo.create.mockReturnValue({ nombre: 'Test' });
      repo.save.mockResolvedValue({ id: 1, nombre: 'Test' });
      const result = await service.crear({ nombre: 'Test', stock: 5 });
      expect(result.id).toBe(1);
    });

    it('rechaza stock negativo', async () => {
      await expect(service.crear({ stock: -1 } as any)).rejects.toThrow(BadRequestException);
    });
  });

  describe('actualizar', () => {
    it('actualiza un producto existente', async () => {
      const producto = { id: 1, activo: true, nombre: 'Old' };
      repo.findOneBy.mockResolvedValue(producto);
      repo.save.mockImplementation(async (p) => p);
      const result = await service.actualizar(1, { nombre: 'Updated' });
      expect(result.nombre).toBe('Updated');
    });

    it('rechaza stock negativo', async () => {
      repo.findOneBy.mockResolvedValue({ id: 1, activo: true });
      await expect(service.actualizar(1, { stock: -5 } as any)).rejects.toThrow(BadRequestException);
    });

    it('permite reactivar un producto oculto', async () => {
      const producto = { id: 1, activo: false };
      repo.findOneBy.mockResolvedValue(producto);
      repo.save.mockImplementation(async (p) => p);
      const result = await service.actualizar(1, { activo: true });
      expect(result.activo).toBe(true);
    });

    it('lanza NotFoundException si el producto no existe', async () => {
      repo.findOneBy.mockResolvedValue(null);
      await expect(service.actualizar(999, { activo: true })).rejects.toThrow(NotFoundException);
    });
  });

  describe('eliminar', () => {
    it('soft-delete un producto', async () => {
      const producto = { id: 1, activo: true };
      repo.findOneBy.mockResolvedValue(producto);
      repo.save.mockImplementation(async (p) => p);
      const result = await service.eliminar(1);
      expect(result.eliminado).toBe(true);
    });

    it('lanza NotFoundException si el producto no existe', async () => {
      repo.findOneBy.mockResolvedValue(null);
      await expect(service.eliminar(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('obtenerCategorias', () => {
    it('retorna categorías distintas', async () => {
      const result = await service.obtenerCategorias();
      expect(result).toEqual(['Laptops']);
    });
  });

  describe('obtenerCatalogoCompleto', () => {
    it('retorna productos con stockDisponible', async () => {
      repo.find.mockResolvedValue([{ id: 1, activo: true, stock: 10 }]);
      const result = await service.obtenerCatalogoCompleto();
      expect(result[0].stockDisponible).toBe(10);
    });

    it('usa caché si existe', async () => {
      redis.get.mockResolvedValue(JSON.stringify([{ id: 1, stockDisponible: 5 }]));
      const result = await service.obtenerCatalogoCompleto();
      expect(result[0].stockDisponible).toBe(5);
      expect(repo.find).not.toHaveBeenCalled();
    });
  });
});
