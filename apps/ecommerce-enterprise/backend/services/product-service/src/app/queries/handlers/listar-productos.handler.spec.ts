import { ListarProductosHandler } from './listar-productos.handler';
import { ListarProductosQuery } from '../listar-productos.query';
import { ProductService } from '../../product.service';

describe('ListarProductosHandler', () => {
  let handler: ListarProductosHandler;
  let productService: Partial<ProductService>;

  beforeEach(() => {
    productService = { obtenerCatalogoCompleto: jest.fn().mockResolvedValue([]) };
    handler = new ListarProductosHandler(productService as any);
  });

  it('debería estar definido', () => {
    expect(handler).toBeDefined();
  });

  it('debería llamar a productService.obtenerCatalogoCompleto con skip y take', async () => {
    const mockProductos = [{ id: 1, nombre: 'Café', precio: 350 }];
    jest.spyOn(productService, 'obtenerCatalogoCompleto').mockResolvedValue(mockProductos as any);

    const result = await handler.execute(new ListarProductosQuery(0, 10));

    expect(productService.obtenerCatalogoCompleto).toHaveBeenCalledWith(0, 10);
    expect(result).toEqual(mockProductos);
  });

  it('debería funcionar con paginación por defecto (undefined)', async () => {
    jest.spyOn(productService, 'obtenerCatalogoCompleto').mockResolvedValue([]);

    await handler.execute(new ListarProductosQuery());

    expect(productService.obtenerCatalogoCompleto).toHaveBeenCalledWith(undefined, undefined);
  });
});
