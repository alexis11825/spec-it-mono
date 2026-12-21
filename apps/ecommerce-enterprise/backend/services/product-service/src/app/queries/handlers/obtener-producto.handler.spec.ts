import { ObtenerProductoHandler } from './obtener-producto.handler';
import { ObtenerProductoQuery } from '../obtener-producto.query';
import { ProductService } from '../../product.service';

describe('ObtenerProductoHandler', () => {
  let handler: ObtenerProductoHandler;
  let productService: Partial<ProductService>;

  beforeEach(() => {
    productService = { obtenerPorId: jest.fn().mockResolvedValue({}) };
    handler = new ObtenerProductoHandler(productService as any);
  });

  it('debería estar definido', () => {
    expect(handler).toBeDefined();
  });

  it('debería llamar a productService.obtenerPorId y agregar stockDisponible', async () => {
    const mockProducto = { id: 5, nombre: 'Ron', precio: 2800, stock: 10 };
    jest.spyOn(productService, 'obtenerPorId').mockResolvedValue(mockProducto as any);

    const result = await handler.execute(new ObtenerProductoQuery(5));

    expect(productService.obtenerPorId).toHaveBeenCalledWith(5);
    expect(result).toEqual({ ...mockProducto, stockDisponible: 10 });
  });

  it('debería usar 0 como stockDisponible si stock es null', async () => {
    const mockProducto = { id: 3, nombre: 'Producto', precio: 100, stock: null };
    jest.spyOn(productService, 'obtenerPorId').mockResolvedValue(mockProducto as any);

    const result = await handler.execute(new ObtenerProductoQuery(3));

    expect(result.stockDisponible).toBe(0);
  });
});
