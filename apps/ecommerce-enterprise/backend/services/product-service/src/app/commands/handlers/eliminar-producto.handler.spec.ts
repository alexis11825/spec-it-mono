import { EliminarProductoHandler } from './eliminar-producto.handler';
import { EliminarProductoCommand } from '../eliminar-producto.command';
import { ProductService } from '../../product.service';

const mockProductService = () => ({
  eliminar: jest.fn(),
});

describe('EliminarProductoHandler', () => {
  let handler: EliminarProductoHandler;
  let service: ReturnType<typeof mockProductService>;

  beforeEach(() => {
    service = mockProductService();
    handler = new EliminarProductoHandler(service as any);
  });

  it('debe estar definido', () => expect(handler).toBeDefined());

  it('delega la eliminación al ProductService con el id del comando', async () => {
    const command = new EliminarProductoCommand(1);

    service.eliminar.mockResolvedValue({ eliminado: true });

    const result = await handler.execute(command);

    expect(service.eliminar).toHaveBeenCalledWith(1);
    expect(result).toEqual({ eliminado: true });
  });

  it('elimina un producto con id distinto', async () => {
    const command = new EliminarProductoCommand(42);

    service.eliminar.mockResolvedValue({ eliminado: true });

    const result = await handler.execute(command);

    expect(service.eliminar).toHaveBeenCalledWith(42);
    expect(result.eliminado).toBe(true);
  });

  it('propaga error del ProductService si el producto no existe', async () => {
    const command = new EliminarProductoCommand(999);
    service.eliminar.mockRejectedValue(new Error('Producto no encontrado'));

    await expect(handler.execute(command)).rejects.toThrow('Producto no encontrado');
  });
});
