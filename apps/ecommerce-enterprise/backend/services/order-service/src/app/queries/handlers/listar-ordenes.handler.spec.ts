import { ListarOrdenesHandler } from './listar-ordenes.handler';
import { ListarOrdenesQuery } from '../listar-ordenes.query';
import { OrderService } from '../../order.service';

const mockPaginated = { data: [], total: 0, page: 1, limit: 10 };

describe('ListarOrdenesHandler', () => {
  let handler: ListarOrdenesHandler;
  let orderService: Partial<OrderService>;

  beforeEach(() => {
    orderService = { obtenerTodas: jest.fn().mockResolvedValue(mockPaginated) };
    handler = new ListarOrdenesHandler(orderService as any);
  });

  it('debería estar definido', () => {
    expect(handler).toBeDefined();
  });

  it('debería llamar a orderService.obtenerTodas al ejecutar la query', async () => {
    const mockResult = { data: [{ id: 1, userId: 1, total: 100, status: 'draft', items: [] } as any], total: 1, page: 1, limit: 10 };
    jest.spyOn(orderService, 'obtenerTodas').mockResolvedValue(mockResult as any);

    const result = await handler.execute(new ListarOrdenesQuery());

    expect(orderService.obtenerTodas).toHaveBeenCalled();
    expect(result).toEqual(mockResult);
  });

  it('debería pasar userId, page y limit al servicio', async () => {
    jest.spyOn(orderService, 'obtenerTodas').mockResolvedValue(mockPaginated);

    await handler.execute(new ListarOrdenesQuery(1, 2, 10));

    expect(orderService.obtenerTodas).toHaveBeenCalledWith(1, 2, 10, {
      status: undefined,
      from: undefined,
      to: undefined,
      q: undefined,
    });
  });

  it('debería propagar los filtros de estado y fechas al servicio', async () => {
    jest.spyOn(orderService, 'obtenerTodas').mockResolvedValue(mockPaginated);

    await handler.execute(new ListarOrdenesQuery(1, 1, 20, 'paid', '2026-01-01', '2026-12-31'));

    expect(orderService.obtenerTodas).toHaveBeenCalledWith(1, 1, 20, {
      status: 'paid',
      from: '2026-01-01',
      to: '2026-12-31',
      q: undefined,
    });
  });

  it('debería propagar la búsqueda de texto al servicio', async () => {
    jest.spyOn(orderService, 'obtenerTodas').mockResolvedValue(mockPaginated);

    await handler.execute(new ListarOrdenesQuery(undefined, 1, 20, undefined, undefined, undefined, 'ana'));

    expect(orderService.obtenerTodas).toHaveBeenCalledWith(undefined, 1, 20, expect.objectContaining({ q: 'ana' }));
  });
});
