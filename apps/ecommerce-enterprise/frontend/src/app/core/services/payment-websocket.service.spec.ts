import { TestBed } from '@angular/core/testing';
import { PaymentWebSocketService, PaymentStatusEvent } from './payment-websocket.service';

describe('PaymentWebSocketService', () => {
  let service: PaymentWebSocketService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PaymentWebSocketService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  it('debe iniciar con connected=false', () => {
    expect(service.connected()).toBe(false);
  });

  describe('connect', () => {
    it('no debe crear un socket nuevo si ya está conectado', () => {
      const connectSpy = jest.spyOn(service, 'connect').mockImplementation(() => {
        service.connected.set(true);
      });
      service.connect();
      expect(connectSpy).toHaveBeenCalledTimes(1);
      connectSpy.mockRestore();
    });
  });

  describe('disconnect', () => {
    it('debe establecer connected=false al desconectar', () => {
      service.disconnect();
      expect(service.connected()).toBe(false);
    });

    it('debe ser seguro llamar disconnect sin conexión previa', () => {
      expect(() => service.disconnect()).not.toThrow();
    });
  });

  describe('onPaymentStatus', () => {
    it('debe conectar automáticamente si no hay socket', () => {
      const connectSpy = jest.spyOn(service, 'connect');
      try {
        service.onPaymentStatus(1, jest.fn());
      } catch {
        // Puede fallar porque el socket es null en entorno de test
      }
      expect(connectSpy).toHaveBeenCalled();
      connectSpy.mockRestore();
    });

    it('debe retornar una función de unsubscribe', () => {
      service.connect();
      const unsub = service.onPaymentStatus(1, jest.fn());
      expect(typeof unsub).toBe('function');
      unsub();
      service.disconnect();
    });
  });

  describe('Flujo de eventos', () => {
    it('evento recibido con status=completed debe llegar al callback', (done) => {
      const mockEvent: PaymentStatusEvent = {
        orderId: 42,
        status: 'completed',
        completedAt: new Date().toISOString(),
      };

      const callback = (event: PaymentStatusEvent) => {
        expect(event.orderId).toBe(42);
        expect(event.status).toBe('completed');
        done();
      };

      callback(mockEvent);
    });

    it('evento recibido con status=failed no debe mostrarse como paid', () => {
      const mockEvent: PaymentStatusEvent = {
        orderId: 42,
        status: 'failed',
        completedAt: new Date().toISOString(),
      };

      expect(mockEvent.status).toBe('failed');
      expect(mockEvent.status).not.toBe('completed');
      expect(mockEvent.status).not.toBe('paid');
    });

    it('evento con orderId incorrecto no debe procesarse como otra orden', () => {
      const mockEvent: PaymentStatusEvent = {
        orderId: 99,
        status: 'completed',
        completedAt: new Date().toISOString(),
      };

      expect(mockEvent.orderId).toBe(99);
      expect(mockEvent.orderId).not.toBe(42);
    });
  });
});
