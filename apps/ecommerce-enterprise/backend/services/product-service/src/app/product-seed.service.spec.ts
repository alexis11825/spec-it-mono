import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Product } from './product.entity';
import { ProductSeedService } from './product-seed.service';

describe('ProductSeedService', () => {
  let service: ProductSeedService;
  let repo: { count: jest.Mock; save: jest.Mock };
  let configService: { get: jest.Mock };

  beforeEach(async () => {
    repo = { count: jest.fn(), save: jest.fn() };
    configService = { get: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductSeedService,
        { provide: getRepositoryToken(Product), useValue: repo },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get(ProductSeedService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  it('no ejecuta seed si SEED_ENABLED no es "true"', async () => {
    configService.get.mockReturnValue('false');
    await service.onModuleInit();
    expect(repo.count).not.toHaveBeenCalled();
  });

  it('no ejecuta seed si SEED_ENABLED es undefined', async () => {
    configService.get.mockReturnValue(undefined);
    await service.onModuleInit();
    expect(repo.count).not.toHaveBeenCalled();
  });

  it('salta seed si ya existen productos', async () => {
    configService.get.mockReturnValue('true');
    repo.count.mockResolvedValue(5);
    await service.onModuleInit();
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('crea productos si la tabla está vacía y SEED_ENABLED=true', async () => {
    configService.get.mockReturnValue('true');
    repo.count.mockResolvedValue(0);
    repo.save.mockResolvedValue(undefined);
    await service.onModuleInit();
    expect(repo.save).toHaveBeenCalledTimes(1);
    const savedProducts = repo.save.mock.calls[0][0];
    expect(savedProducts.length).toBe(6);
    expect(savedProducts[0].nombre).toBe('Café Cubano 100g');
  });

  it('maneja errores de BD sin lanzar excepción', async () => {
    configService.get.mockReturnValue('true');
    repo.count.mockRejectedValue(new Error('DB not available'));
    await expect(service.onModuleInit()).resolves.not.toThrow();
  });
});
