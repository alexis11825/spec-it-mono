import { Test, TestingModule } from '@nestjs/testing';
import { EventBus } from '@nestjs/cqrs';
import { OrderEventListener } from './order-event-listener.service';
import { RedisService } from '@project/redis';
import { PagoCompletadoEvent } from './pago-completado.event';
import { PagoFallidoEvent } from './pago-fallido.event';

const mockRedisService = {
  subscribeStream: jest.fn().mockResolvedValue(undefined),
};

const mockEventBus = {
  publish: jest.fn(),
};

const mockLogger = {
  log: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

describe('OrderEventListener', () => {
  let listener: OrderEventListener;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrderEventListener,
        { provide: RedisService, useValue: mockRedisService },
        { provide: EventBus, useValue: mockEventBus },
      ],
    }).compile();
    listener = module.get<OrderEventListener>(OrderEventListener);
    (listener as any).logger = mockLogger;
  });

  it('debe estar definido', () => expect(listener).toBeDefined());

  describe('onModuleInit', () => {
    it('debe suscribirse a los 4 canales de eventos', async () => {
      await listener.onModuleInit();
      expect(mockRedisService.subscribeStream).toHaveBeenCalledTimes(4);
      expect(mockRedisService.subscribeStream).toHaveBeenCalledWith(
        'payment.completed',
        'order-service',
        expect.any(Function),
      );
      expect(mockRedisService.subscribeStream).toHaveBeenCalledWith(
        'payment.failed',
        'order-service',
        expect.any(Function),
      );
      expect(mockRedisService.subscribeStream).toHaveBeenCalledWith(
        'inventory.reserved',
        'order-service',
        expect.any(Function),
      );
      expect(mockRedisService.subscribeStream).toHaveBeenCalledWith(
        'payment.refunded',
        'order-service',
        expect.any(Function),
      );
    });
  });

  describe('manejo de eventos', () => {
    it('debe publicar PagoCompletadoEvent al recibir payment.completed', async () => {
      await listener.onModuleInit();
      const handler = mockRedisService.subscribeStream.mock.calls[0][2];
      await handler({ payload: JSON.stringify({ orderId: 10, status: 'completed' }) });
      expect(mockEventBus.publish).toHaveBeenCalledWith(
        expect.objectContaining({ ordenId: 10 }),
      );
    });

    it('debe publicar PagoFallidoEvent al recibir payment.failed', async () => {
      await listener.onModuleInit();
      const handler = mockRedisService.subscribeStream.mock.calls[1][2];
      await handler({ payload: JSON.stringify({ orderId: 20, reason: 'timeout' }) });
      expect(mockEventBus.publish).toHaveBeenCalledWith(
        expect.objectContaining({ ordenId: 20 }),
      );
    });

    it('debe tratar payment.completed con status=failed como PagoFallidoEvent (defensa)', async () => {
      await listener.onModuleInit();
      const handler = mockRedisService.subscribeStream.mock.calls[0][2];
      await handler({ payload: JSON.stringify({ orderId: 15, status: 'failed' }) });
      expect(mockEventBus.publish).toHaveBeenCalledWith(expect.any(PagoFallidoEvent));
      expect(mockEventBus.publish).not.toHaveBeenCalledWith(expect.any(PagoCompletadoEvent));
    });

    it('debe publicar PagoCompletadoEvent solo si status es completed', async () => {
      await listener.onModuleInit();
      const handler = mockRedisService.subscribeStream.mock.calls[0][2];
      await handler({ payload: JSON.stringify({ orderId: 16, status: 'completed' }) });
      expect(mockEventBus.publish).toHaveBeenCalledWith(expect.any(PagoCompletadoEvent));
    });

    it('debe publicar InventarioReservadoEvent al recibir inventory.reserved', async () => {
      await listener.onModuleInit();
      const handler = mockRedisService.subscribeStream.mock.calls[2][2];
      await handler({ payload: JSON.stringify({ orderId: 30, exito: true }) });
      expect(mockEventBus.publish).toHaveBeenCalledWith(
        expect.objectContaining({ ordenId: 30 }),
      );
    });

    it('debe ignorar payment.completed sin orderId', async () => {
      await listener.onModuleInit();
      const handler = mockRedisService.subscribeStream.mock.calls[0][2];
      await handler({ payload: JSON.stringify({ status: 'completed' }) });
      expect(mockEventBus.publish).not.toHaveBeenCalled();
    });

    it('debe manejar payload con ordenId como fallback', async () => {
      await listener.onModuleInit();
      const handler = mockRedisService.subscribeStream.mock.calls[0][2];
      await handler({ payload: JSON.stringify({ ordenId: 99 }) });
      expect(mockEventBus.publish).toHaveBeenCalledWith(
        expect.objectContaining({ ordenId: 99 }),
      );
    });

    it('debe lanzar error si el payload no es JSON válido (para que Redis haga NACK → DLQ)', async () => {
      await listener.onModuleInit();
      const handler = mockRedisService.subscribeStream.mock.calls[0][2];
      await expect(handler({ payload: 'not-json' })).rejects.toThrow(SyntaxError);
    });
  });
});
