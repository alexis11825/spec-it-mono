import { Test, TestingModule } from '@nestjs/testing';
import { ProductController } from './product.controller';
import { ProductService } from './product.service';
import { OdooSyncService } from './odoo-sync.service';
import { CommandBus, QueryBus } from '@nestjs/cqrs';

describe('ProductController', () => {
  let controller: ProductController;
  let commandBus: CommandBus;
  let queryBus: QueryBus;
  let productService: ProductService;
  let odooSyncService: OdooSyncService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductController],
      providers: [
        { provide: CommandBus, useValue: { execute: jest.fn() } },
        { provide: QueryBus, useValue: { execute: jest.fn() } },
        { provide: ProductService, useValue: { obtenerCatalogoCompleto: jest.fn(), obtenerCategorias: jest.fn(), obtenerConStock: jest.fn() } },
        { provide: OdooSyncService, useValue: { syncProducts: jest.fn().mockResolvedValue(undefined) } },
      ],
    }).compile();

    controller = module.get(ProductController);
    commandBus = module.get(CommandBus);
    queryBus = module.get(QueryBus);
    productService = module.get(ProductService);
    odooSyncService = module.get(OdooSyncService);
  });

  it('debe estar definido', () => {
    expect(controller).toBeDefined();
  });

  it('obtenerTodos delega al queryBus', async () => {
    (queryBus.execute as jest.Mock).mockResolvedValue([{ id: 1 }]);
    const result = await controller.obtenerTodos();
    expect(queryBus.execute).toHaveBeenCalled();
    expect(result).toEqual([{ id: 1 }]);
  });

  it('obtenerCatalogoCompleto delega al service', async () => {
    (productService.obtenerCatalogoCompleto as jest.Mock).mockResolvedValue([{ id: 1, stockDisponible: 10 }]);
    const result = await controller.obtenerCatalogoCompleto();
    expect(productService.obtenerCatalogoCompleto).toHaveBeenCalled();
    expect(result).toEqual([{ id: 1, stockDisponible: 10 }]);
  });

  it('obtenerCategorias delega al service', async () => {
    (productService.obtenerCategorias as jest.Mock).mockResolvedValue(['Laptops']);
    const result = await controller.obtenerCategorias();
    expect(result).toEqual(['Laptops']);
  });

  it('obtenerConStock delega al service', async () => {
    (productService.obtenerConStock as jest.Mock).mockResolvedValue([]);
    await controller.obtenerConStock();
    expect(productService.obtenerConStock).toHaveBeenCalled();
  });

  it('sincronizarOdoo delega a odooSyncService.syncProducts', async () => {
    await controller.sincronizarOdoo();
    expect(odooSyncService.syncProducts).toHaveBeenCalled();
  });

  it('obtenerPorId delega al queryBus', async () => {
    (queryBus.execute as jest.Mock).mockResolvedValue({ id: 1 });
    const result = await controller.obtenerPorId('1');
    expect(result).toEqual({ id: 1 });
  });

  it('crear delega al commandBus', async () => {
    (commandBus.execute as jest.Mock).mockResolvedValue({ id: 1 });
    await controller.crear({ nombre: 'Test', descripcion: 'Desc', precio: 100, stock: 5 });
    expect(commandBus.execute).toHaveBeenCalled();
  });

  it('actualizar delega al commandBus', async () => {
    (commandBus.execute as jest.Mock).mockResolvedValue({ id: 1 });
    await controller.actualizar('1', { nombre: 'Updated' });
    expect(commandBus.execute).toHaveBeenCalled();
  });

  it('eliminar delega al commandBus', async () => {
    (commandBus.execute as jest.Mock).mockResolvedValue({ eliminado: true });
    const result = await controller.eliminar('1');
    expect(commandBus.execute).toHaveBeenCalled();
    expect(result).toEqual({ eliminado: true });
  });
});
