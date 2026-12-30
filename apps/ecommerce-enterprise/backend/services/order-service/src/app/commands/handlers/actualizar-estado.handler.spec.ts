import { ActualizarEstadoHandler } from './actualizar-estado.handler';
import { ActualizarEstadoCommand } from '../actualizar-estado.command';
import { OrderService } from '../../order.service';

describe('ActualizarEstadoHandler', () => {
  let handler: ActualizarEstadoHandler;
  let orderService: OrderService;

  beforeEach(() => {
    orderService = {
      actualizarEstado: jest.fn(),
      obtenerPorId: jest.fn(),
      obtenerDatosCliente: jest.fn().mockResolvedValue({
        email: 'cliente@test.cu',
        nombre: 'Cliente',
        notificacionesEmail: true,
      }),
    } as any;
    handler = new ActualizarEstadoHandler(orderService);
  });

  it('debe estar definido', () => {
    expect(handler).toBeDefined();
  });

  describe('transiciones de estado', () => {
    it('draft → confirmed: actualiza estado sin evento outbox', async () => {
      const orden = { id: 1, status: 'confirmed' } as any;
      (orderService.actualizarEstado as jest.Mock).mockResolvedValue(orden);

      const result = await handler.execute(new ActualizarEstadoCommand(1, 'confirmed'));

      expect(orderService.actualizarEstado).toHaveBeenCalledWith(1, 'confirmed', undefined, undefined);
      expect(result.status).toBe('confirmed');
    });

    it('draft → paid: publica evento ORDER_PAID con items de la orden', async () => {
      const ordenPrevia = {
        id: 1, status: 'draft', items: [
          { productId: 10, quantity: 2, price: 50 },
          { productId: 20, quantity: 1, price: 100 },
        ], total: 200, currency: 'CUP', userId: 5,
      } as any;
      (orderService.obtenerPorId as jest.Mock).mockResolvedValue(ordenPrevia);
      (orderService.actualizarEstado as jest.Mock).mockResolvedValue({ ...ordenPrevia, status: 'paid' });

      await handler.execute(new ActualizarEstadoCommand(1, 'paid'));

      const outboxEvent = (orderService.actualizarEstado as jest.Mock).mock.calls[0][2];
      expect(outboxEvent.canal).toBe('order.paid');
      expect(outboxEvent.payload).toEqual({
        orderId: 1,
        items: [
          { productId: 10, quantity: 2, price: 50 },
          { productId: 20, quantity: 1, price: 100 },
        ],
        total: 200,
        currency: 'CUP',
        userId: 5,
        email: 'cliente@test.cu',
        nombre: 'Cliente',
        notificacionesEmail: true,
      });
    });

    it('draft → paid: propaga notificacionesEmail=false del cliente en el payload', async () => {
      (orderService.obtenerDatosCliente as jest.Mock).mockResolvedValueOnce({
        email: 'cliente@test.cu',
        nombre: 'Cliente',
        notificacionesEmail: false,
      });
      const ordenPrevia = { id: 8, status: 'draft', items: [], total: 100, currency: 'CUP', userId: 5 } as any;
      (orderService.obtenerPorId as jest.Mock).mockResolvedValue(ordenPrevia);
      (orderService.actualizarEstado as jest.Mock).mockResolvedValue({ ...ordenPrevia, status: 'paid' });

      await handler.execute(new ActualizarEstadoCommand(8, 'paid'));

      const outboxEvent = (orderService.actualizarEstado as jest.Mock).mock.calls[0][2];
      expect(outboxEvent.payload.notificacionesEmail).toBe(false);
    });

    it('confirmed → paid: publica ORDER_PAID', async () => {
      const ordenPrevia = { id: 2, status: 'confirmed', items: [], total: 500, currency: 'CUP', userId: 3 } as any;
      (orderService.obtenerPorId as jest.Mock).mockResolvedValue(ordenPrevia);
      (orderService.actualizarEstado as jest.Mock).mockResolvedValue({ ...ordenPrevia, status: 'paid' });

      await handler.execute(new ActualizarEstadoCommand(2, 'paid'));

      const outboxEvent = (orderService.actualizarEstado as jest.Mock).mock.calls[0][2];
      expect(outboxEvent.canal).toBe('order.paid');
    });

    it('draft → cancelled: publica ORDER_CANCELLED', async () => {
      (orderService.actualizarEstado as jest.Mock).mockResolvedValue({ id: 3, status: 'cancelled' });

      await handler.execute(new ActualizarEstadoCommand(3, 'cancelled'));

      const outboxEvent = (orderService.actualizarEstado as jest.Mock).mock.calls[0][2];
      expect(outboxEvent.canal).toBe('order.cancelled');
      expect(outboxEvent.payload).toEqual({
        orderId: 3,
        motivo: 'cancelación por compensación',
      });
    });

    it('confirmed → cancelled: publica ORDER_CANCELLED', async () => {
      (orderService.actualizarEstado as jest.Mock).mockResolvedValue({ id: 4, status: 'cancelled' });

      await handler.execute(new ActualizarEstadoCommand(4, 'cancelled'));

      const outboxEvent = (orderService.actualizarEstado as jest.Mock).mock.calls[0][2];
      expect(outboxEvent.canal).toBe('order.cancelled');
    });

    it('paid → cualquier estado: ConflictException (sin transición válida)', async () => {
      const { ConflictException } = await import('@nestjs/common');
      (orderService.actualizarEstado as jest.Mock).mockRejectedValue(
        new ConflictException('Transición paid → draft no válida'),
      );

      await expect(handler.execute(new ActualizarEstadoCommand(5, 'draft'))).rejects.toThrow(ConflictException);
    });

    it('cancelled → cualquier estado: ConflictException (estado terminal)', async () => {
      const { ConflictException } = await import('@nestjs/common');
      (orderService.actualizarEstado as jest.Mock).mockRejectedValue(
        new ConflictException('Transición cancelled → paid no válida'),
      );

      await expect(handler.execute(new ActualizarEstadoCommand(6, 'paid'))).rejects.toThrow(ConflictException);
    });

    it('transición a paid con orden sin items: payload con items vacío', async () => {
      const ordenPrevia = { id: 7, status: 'draft', items: null, total: 0, currency: 'CUP', userId: 1 } as any;
      (orderService.obtenerPorId as jest.Mock).mockResolvedValue(ordenPrevia);
      (orderService.actualizarEstado as jest.Mock).mockResolvedValue({ ...ordenPrevia, status: 'paid' });

      await handler.execute(new ActualizarEstadoCommand(7, 'paid'));

      const outboxEvent = (orderService.actualizarEstado as jest.Mock).mock.calls[0][2];
      expect(outboxEvent.payload.items).toEqual([]);
    });
  });
});
