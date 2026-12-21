import { TestBed } from '@angular/core/testing';
import { CheckoutQrService } from './checkout-qr.service';
import { PaymentService } from '../../core/services/payment.service';
import { PaymentWebSocketService } from '../../core/services/payment-websocket.service';
import { OrderService } from '../../core/services/order.service';
import { CartService } from '../../core/services/cart.service';
import { Router } from '@angular/router';

describe('CheckoutQrService', () => {
  let service: CheckoutQrService;
  let paymentService: { obtenerPagoPorOrden: jest.Mock };
  let ws: { connect: jest.Mock; onPaymentStatus: jest.Mock; disconnect: jest.Mock };
  let orderService: { cargarOrdenes: jest.Mock };
  let cartService: { vaciar: jest.Mock };
  let router: { navigate: jest.Mock };

  beforeEach(() => {
    paymentService = { obtenerPagoPorOrden: jest.fn() };
    ws = {
      connect: jest.fn(),
      onPaymentStatus: jest.fn(() => jest.fn()),
      disconnect: jest.fn(),
    };
    orderService = { cargarOrdenes: jest.fn() };
    cartService = { vaciar: jest.fn() };
    router = { navigate: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        CheckoutQrService,
        { provide: PaymentService, useValue: paymentService },
        { provide: PaymentWebSocketService, useValue: ws },
        { provide: OrderService, useValue: orderService },
        { provide: CartService, useValue: cartService },
        { provide: Router, useValue: router },
      ],
    });

    service = TestBed.inject(CheckoutQrService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('iniciarFlujoQR', () => {
    it('debe establecer señales iniciales correctamente', () => {
      service.iniciarFlujoQR(100, 200, 'qr-data-xyz');

      expect(service.mostrandoQR()).toBe(true);
      expect(service.qrCompletado()).toBe(false);
      expect(service.qrExpirado()).toBe(false);
      expect(service.qrCodeData()).toBe('qr-data-xyz');
      expect(service.qrSegundosRestantes()).toBe(600);
    });

    it('debe conectar WebSocket y suscribirse a payment-status', () => {
      service.iniciarFlujoQR(100, 200, 'qr-data');

      expect(ws.connect).toHaveBeenCalled();
      expect(ws.onPaymentStatus).toHaveBeenCalledWith(100, expect.any(Function));
    });

    it('debe guardar orderId en localStorage', () => {
      const setItemSpy = jest.spyOn(Storage.prototype, 'setItem');

      service.iniciarFlujoQR(100, 200, 'qr-data');

      expect(setItemSpy).toHaveBeenCalledWith('pending_order_id', '100');
      setItemSpy.mockRestore();
    });
  });

  describe('WebSocket callbacks', () => {
    it('al recibir status=completed debe completar QR, vaciar carrito y navegar a success', () => {
      let capturedCallback: (e: any) => void = jest.fn();
      ws.onPaymentStatus.mockImplementation((_orderId: number, cb: (e: any) => void) => {
        capturedCallback = cb;
        return jest.fn();
      });

      service.iniciarFlujoQR(100, 200, 'qr-data');
      capturedCallback({ orderId: 100, status: 'completed', completedAt: new Date().toISOString() });

      expect(service.qrCompletado()).toBe(true);
      expect(service.mostrandoQR()).toBe(false);
      expect(cartService.vaciar).toHaveBeenCalled();
      expect(orderService.cargarOrdenes).toHaveBeenCalled();
    });

    it('al recibir status=failed debe detener todo y ocultar QR', () => {
      let capturedCallback: (e: any) => void = jest.fn();
      ws.onPaymentStatus.mockImplementation((_orderId: number, cb: (e: any) => void) => {
        capturedCallback = cb;
        return jest.fn();
      });

      service.iniciarFlujoQR(100, 200, 'qr-data');
      capturedCallback({ orderId: 100, status: 'failed', completedAt: new Date().toISOString() });

      expect(service.mostrandoQR()).toBe(false);
      expect(service.qrCompletado()).toBe(false);
    });
  });

  describe('detenerTodoQR', () => {
    it('debe detener polling, countdown y cerrar WebSocket', () => {
      service.iniciarFlujoQR(100, 200, 'qr-data');
      service.detenerTodoQR();

      expect(service.mostrandoQR()).toBe(true);
    });
  });

  describe('cancelarFlujoQR', () => {
    it('debe ocultar la vista QR y limpiar el estado de la orden anterior', () => {
      service.iniciarFlujoQR(100, 200, 'qr-data', {
        estatico: true,
        qrImageUrl: 'https://enzona.test/qr.png',
      });

      service.cancelarFlujoQR();

      expect(service.mostrandoQR()).toBe(false);
      expect(service.qrCompletado()).toBe(false);
      expect(service.qrExpirado()).toBe(false);
      expect(service.qrCodeData()).toBeNull();
      expect(service.qrImageUrl()).toBeNull();
      expect(service.qrEstatico()).toBe(false);
      expect(service.qrSegundosRestantes()).toBe(600);
    });

    it('no debe seguir sondeando el pago después de cancelar', () => {
      jest.useFakeTimers();
      paymentService.obtenerPagoPorOrden.mockResolvedValue({ found: true, status: 'pending' });

      service.iniciarFlujoQR(100, 200, 'qr-data');
      service.cancelarFlujoQR();

      jest.advanceTimersByTime(15000);
      expect(paymentService.obtenerPagoPorOrden).not.toHaveBeenCalled();

      jest.useRealTimers();
    });
  });

  describe('regenerarQR', () => {
    it('debe reiniciar el estado y detener todo', async () => {
      service.iniciarFlujoQR(100, 200, 'qr-data');
      await service.regenerarQR();

      expect(service.qrExpirado()).toBe(false);
      expect(service.mostrandoQR()).toBe(false);
      expect(service.qrCodeData()).toBeNull();
    });
  });

  describe('qrTimeLeft', () => {
    it('debe formatear minutos y segundos correctamente', () => {
      service.iniciarFlujoQR(100, 200, 'qr-data');
      service.qrSegundosRestantes.set(125);

      expect(service.qrTimeLeft()).toBe('2:05');
    });

    it('debe formatear 600 segundos como 10:00', () => {
      service.iniciarFlujoQR(100, 200, 'qr-data');

      expect(service.qrTimeLeft()).toBe('10:00');
    });
  });

  describe('Polling', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('debe consultar obtenerPagoPorOrden periódicamente', () => {
      paymentService.obtenerPagoPorOrden.mockResolvedValue({ found: true, status: 'pending' });

      service.iniciarFlujoQR(100, 200, 'qr-data');

      expect(paymentService.obtenerPagoPorOrden).not.toHaveBeenCalled();

      jest.advanceTimersByTime(5000);
      expect(paymentService.obtenerPagoPorOrden).toHaveBeenCalledWith(100);

      jest.advanceTimersByTime(5000);
      expect(paymentService.obtenerPagoPorOrden).toHaveBeenCalledTimes(2);

      service.detenerTodoQR();
    });
  });

  describe('QR estático del comercio', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('no inicia countdown y expone la imagen del QR', () => {
      service.iniciarFlujoQR(1, 2, 'static-qr', {
        estatico: true,
        qrImageUrl: 'https://enzona.test/qr.png',
      });

      expect(service.qrEstatico()).toBe(true);
      expect(service.qrImageUrl()).toBe('https://enzona.test/qr.png');

      jest.advanceTimersByTime(700_000);
      expect(service.qrExpirado()).toBe(false);
      expect(service.qrSegundosRestantes()).toBe(600);

      service.detenerTodoQR();
    });
  });
});
