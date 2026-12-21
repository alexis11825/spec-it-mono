import { ActualizarProductoHandler } from './actualizar-producto.handler';
import { ActualizarProductoCommand } from '../actualizar-producto.command';
import { ProductService } from '../../product.service';

const mockProductService = () => ({
  actualizar: jest.fn(),
});

describe('ActualizarProductoHandler', () => {
  let handler: ActualizarProductoHandler;
  let service: ReturnType<typeof mockProductService>;

  beforeEach(() => {
    service = mockProductService();
    handler = new ActualizarProductoHandler(service as any);
  });

  it('debe estar definido', () => expect(handler).toBeDefined());

  it('delega la actualización al ProductService con id y datos del comando', async () => {
    const datos = { nombre: 'Laptop Actualizada', precio: 1300 };
    const command = new ActualizarProductoCommand(1, datos);

    const productoActualizado = { id: 1, nombre: 'Laptop Actualizada', precio: 1300 };
    service.actualizar.mockResolvedValue(productoActualizado);

    const result = await handler.execute(command);

    expect(service.actualizar).toHaveBeenCalledWith(1, datos);
    expect(result).toEqual(productoActualizado);
  });

  it('actualiza múltiples campos a la vez', async () => {
    const datos = { nombre: 'Nuevo', descripcion: 'Nueva desc', stock: 20, categoria: 'Periféricos' };
    const command = new ActualizarProductoCommand(5, datos);

    const productoActualizado = { id: 5, ...datos };
    service.actualizar.mockResolvedValue(productoActualizado);

    const result = await handler.execute(command);

    expect(service.actualizar).toHaveBeenCalledWith(5, datos);
    expect(result.nombre).toBe('Nuevo');
    expect(result.stock).toBe(20);
  });

  it('propaga error del ProductService si el producto no existe', async () => {
    const command = new ActualizarProductoCommand(999, { nombre: 'X' });
    service.actualizar.mockRejectedValue(new Error('Producto no encontrado'));

    await expect(handler.execute(command)).rejects.toThrow('Producto no encontrado');
  });

  it('propaga error de validación (stock negativo)', async () => {
    const command = new ActualizarProductoCommand(1, { stock: -5 });
    service.actualizar.mockRejectedValue(new Error('Stock negativo'));

    await expect(handler.execute(command)).rejects.toThrow('Stock negativo');
  });
});
