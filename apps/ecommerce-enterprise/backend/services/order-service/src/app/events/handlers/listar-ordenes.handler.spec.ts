import { OrderService } from '../../order.service';
import { ListarOrdenesQuery } from '../../queries/listar-ordenes.query';
import { ListarOrdenesHandler } from '../../queries/handlers/listar-ordenes.handler';

describe('ListarOrdenesHandler', () => {
  let handler: ListarOrdenesHandler;
  let orderService: Partial<OrderService>;

  beforeEach(() => {
    orderService = { obtenerTodas: jest.fn().mockResolvedValue([]) };
    handler = new ListarOrdenesHandler(orderService as any);
  });

  it('debería estar definido', () => {
    expect(handler).toBeDefined();
  });

  it('debería llamar a orderService.obtenerTodas al ejecutar la query', async () => {
    const mockOrdenes = [{ id: 1, userId: 1, total: 100, status: 'draft', items: [] } as any];
    jest.spyOn(orderService, 'obtenerTodas').mockResolvedValue(mockOrdenes as any);

    const result = await handler.execute(new ListarOrdenesQuery());

    expect(orderService.obtenerTodas).toHaveBeenCalled();
    expect(result).toEqual(mockOrdenes);
  });
});
