import { ObtenerOrdenHandler } from './obtener-orden.handler';
import { ObtenerOrdenQuery } from '../obtener-orden.query';
import { OrderService } from '../../order.service';

describe('ObtenerOrdenHandler', () => {
  let handler: ObtenerOrdenHandler;
  let orderService: Partial<OrderService>;

  beforeEach(() => {
    orderService = {
      obtenerPorId: jest.fn().mockResolvedValue({}),
      obtenerPorIdYUserId: jest.fn().mockResolvedValue({}),
    };
    handler = new ObtenerOrdenHandler(orderService as any);
  });

  it('debería estar definido', () => {
    expect(handler).toBeDefined();
  });

  it('debería llamar a obtenerPorId cuando no hay userId', async () => {
    const mockOrden = { id: 5, status: 'paid', userId: 1, total: 200, items: [] } as any;
    jest.spyOn(orderService, 'obtenerPorId').mockResolvedValue(mockOrden);

    const result = await handler.execute(new ObtenerOrdenQuery(5));

    expect(orderService.obtenerPorId).toHaveBeenCalledWith(5);
    expect(result).toEqual(mockOrden);
  });

  it('debería llamar a obtenerPorIdYUserId cuando hay userId', async () => {
    const mockOrden = { id: 5, status: 'paid', userId: 10, total: 200, items: [] } as any;
    jest.spyOn(orderService, 'obtenerPorIdYUserId').mockResolvedValue(mockOrden);

    const result = await handler.execute(new ObtenerOrdenQuery(5, 10));

    expect(orderService.obtenerPorIdYUserId).toHaveBeenCalledWith(5, 10);
    expect(result).toEqual(mockOrden);
  });
});
