import { CrearProductoHandler } from './crear-producto.handler';
import { CrearProductoCommand } from '../crear-producto.command';
import { ProductService } from '../../product.service';

const mockProductService = () => ({
  crear: jest.fn(),
});

describe('CrearProductoHandler', () => {
  let handler: CrearProductoHandler;
  let service: ReturnType<typeof mockProductService>;

  beforeEach(() => {
    service = mockProductService();
    handler = new CrearProductoHandler(service as any);
  });

  it('debe estar definido', () => expect(handler).toBeDefined());

  it('delega la creación al ProductService con los datos del comando', async () => {
    const especificaciones = { Procesador: 'Intel i7', RAM: '16GB' };
    const command = new CrearProductoCommand(
      'Laptop HP',
      'Laptop de 15 pulgadas',
      1200,
      10,
      'img.jpg',
      especificaciones,
      ['img.jpg', 'extra.jpg'],
      'Laptops',
      'USD',
    );

    const productoCreado = { id: 1, nombre: 'Laptop HP', precio: 1200, stock: 10 };
    service.crear.mockResolvedValue(productoCreado);

    const result = await handler.execute(command);

    expect(service.crear).toHaveBeenCalledWith({
      nombre: 'Laptop HP',
      descripcion: 'Laptop de 15 pulgadas',
      precio: 1200,
      stock: 10,
      imagen: 'img.jpg',
      especificaciones,
      imagenes: ['img.jpg', 'extra.jpg'],
      categoria: 'Laptops',
    });
    expect(result).toEqual(productoCreado);
  });

  it('delega creación sin imagen ni categoría', async () => {
    const command = new CrearProductoCommand(
      'Mouse USB',
      'Mouse inalámbrico',
      25,
      50,
    );

    const productoCreado = { id: 2, nombre: 'Mouse USB', precio: 25, stock: 50 };
    service.crear.mockResolvedValue(productoCreado);

    const result = await handler.execute(command);

    expect(service.crear).toHaveBeenCalledWith({
      nombre: 'Mouse USB',
      descripcion: 'Mouse inalámbrico',
      precio: 25,
      stock: 50,
      imagen: undefined,
      especificaciones: undefined,
      imagenes: undefined,
      categoria: undefined,
    });
    expect(result).toEqual(productoCreado);
  });

  it('propaga error del ProductService', async () => {
    const command = new CrearProductoCommand('Test', 'Desc', 100, -1);
    service.crear.mockRejectedValue(new Error('Stock negativo'));

    await expect(handler.execute(command)).rejects.toThrow('Stock negativo');
  });
});
