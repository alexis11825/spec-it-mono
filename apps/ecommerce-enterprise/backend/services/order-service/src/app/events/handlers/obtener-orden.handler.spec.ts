import { OrderService } from '../../order.service';
import { ObtenerOrdenQuery } from '../../queries/obtener-orden.query';
import { ObtenerOrdenHandler } from '../../queries/handlers/obtener-orden.handler';

describe('ObtenerOrdenHandler', () => {
  let handler: ObtenerOrdenHandler;
  let orderService: Partial<OrderService>;

  beforeEach(() => {
    orderService = { obtenerPorId: jest.fn().mockResolvedValue({}) };
    handler = new ObtenerOrdenHandler(orderService as any);
  });

  it('debería estar definido', () => {
    expect(handler).toBeDefined();
  });

  it('debería llamar a orderService.obtenerPorId con el ID de la query', async () => {
    const orderId = 5;
    const mockOrden = { id: orderId, status: 'paid', userId: 1, total: 200, items: [] } as any;
    jest.spyOn(orderService, 'obtenerPorId').mockResolvedValue(mockOrden as any);

    const result = await handler.execute(new ObtenerOrdenQuery(orderId));

    expect(orderService.obtenerPorId).toHaveBeenCalledWith(orderId);
    expect(result).toEqual(mockOrden);
  });
});
