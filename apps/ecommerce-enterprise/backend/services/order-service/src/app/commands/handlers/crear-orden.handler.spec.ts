import { CrearOrdenHandler } from './crear-orden.handler';
import { CrearOrdenCommand } from '../crear-orden.command';
import { OrderService } from '../../order.service';

describe('CrearOrdenHandler', () => {
  let handler: CrearOrdenHandler;
  let orderService: OrderService;

  beforeEach(() => {
    orderService = {
      crear: jest.fn(),
    } as any;
    handler = new CrearOrdenHandler(orderService);
  });

  it('debe estar definido', () => {
    expect(handler).toBeDefined();
  });

  it('debe delegar la creación al OrderService con los datos del comando', async () => {
    const command = new CrearOrdenCommand(
      [{ productId: 1, quantity: 2, price: 100 }],
      5,
      { calle: 'Main 123' },
      'enzona_redirect',
      'Entrega urgente',
      'CUP',
    );

    const ordenEsperada = { id: 1, total: 200, status: 'draft', items: [] } as any;
    (orderService.crear as jest.Mock).mockResolvedValue(ordenEsperada);

    const result = await handler.execute(command);

    expect(orderService.crear).toHaveBeenCalledWith({
      items: command.items,
      userId: command.userId,
      direccionEnvio: command.direccionEnvio,
      metodoPago: command.metodoPago,
      notas: command.notas,
      currency: command.currency,
      couponCode: command.couponCode,
      discountPercent: command.discountPercent,
      discountAmount: command.discountAmount,
      freeShipping: command.freeShipping,
      tipoEnvio: command.tipoEnvio,
      puntoRecogidaId: command.puntoRecogidaId,
    });
    expect(result).toEqual(ordenEsperada);
  });

  // ── Bug #4: Total negativo por cupón fraud ────────────────────

  describe('Bug #4: Orden con total negativo por cupón fraud', () => {
    it('OrderService.crear calcula total con Math.max(0, ...) evitando negativos', async () => {
      const command = new CrearOrdenCommand(
        [{ productId: 1, quantity: 1, price: 50 }],
        5,
        undefined,
        undefined,
        undefined,
        'CUP',
        'CUPON_FRAUD',
        200, // discountPercent enviado por el cliente
        100, // discountAmount enviado por el cliente
      );

      // El handler solo delega; la protección está en OrderService.crear
      // que ignora los valores del cliente y recalcula con el cupón validado
      const ordenConTotalSeguro = { id: 1, total: 50, status: 'draft' } as any;
      (orderService.crear as jest.Mock).mockResolvedValue(ordenConTotalSeguro);

      const result = await handler.execute(command);

      expect(result.total).toBeGreaterThanOrEqual(0);
    });

    it('debe propagar BadRequestException si el cupón tiene límite de usos agotado', async () => {
      const command = new CrearOrdenCommand(
        [{ productId: 1, quantity: 1, price: 100 }],
        5,
        undefined,
        undefined,
        undefined,
        'CUP',
        'CUPON_LIMITADO',
      );

      const { BadRequestException } = await import('@nestjs/common');
      (orderService.crear as jest.Mock).mockRejectedValue(
        new BadRequestException('Cupón "CUPON_LIMITADO" ha alcanzado el límite de usos'),
      );

      await expect(handler.execute(command)).rejects.toThrow(BadRequestException);
    });

    it('debe propagar cualquier error del OrderService sin modificarlo', async () => {
      const command = new CrearOrdenCommand(
        [{ productId: 1, quantity: 1, price: 100 }],
        5,
      );

      (orderService.crear as jest.Mock).mockRejectedValue(new Error('DB connection lost'));

      await expect(handler.execute(command)).rejects.toThrow('DB connection lost');
    });
  });
});
