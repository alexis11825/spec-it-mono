import { TestBed } from '@angular/core/testing';
import { PaymentService, CrearPagoPayload } from './payment.service';
import { OdooHttpService } from './odoo-http.service';
import { of } from 'rxjs';

describe('PaymentService', () => {
  let service: PaymentService;
  let odooHttpMock: { get: jest.Mock; post: jest.Mock };

  beforeEach(() => {
    odooHttpMock = {
      get: jest.fn(),
      post: jest.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        PaymentService,
        { provide: OdooHttpService, useValue: odooHttpMock },
      ],
    });

    service = TestBed.inject(PaymentService);
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  describe('crearPago', () => {
    const mockPayload: CrearPagoPayload = {
      orderId: 1,
      amount: 500,
      currency: 'CUP',
      method: 'enzona_wallet',
    };

    it('debe crear un pago exitosamente', async () => {
      const mockResponse = {
        paymentId: 10,
        enzonaTransactionId: 'tx-123',
        redirectUrl: 'https://pay.enzona.cu/tx-123',
        qrCode: null,
        status: 'pending',
      };
      odooHttpMock.post.mockReturnValue(of(mockResponse));

      const result = await service.crearPago(mockPayload);

      expect(result.paymentId).toBe(10);
      expect(result.status).toBe('pending');
      expect(odooHttpMock.post).toHaveBeenCalledWith('/payments/create', mockPayload);
    });

    it('debe retornar respuesta de error si el backend no responde', async () => {
      odooHttpMock.post.mockReturnValue(of(null));

      const result = await service.crearPago(mockPayload);

      expect(result.error).toBe(true);
      expect(result.status).toBe('failed');
    });
  });

  describe('completarPagoMock', () => {
    it('debe completar pago mock exitosamente', async () => {
      odooHttpMock.post.mockReturnValue(of({ success: true, message: 'Pago completado' }));

      const result = await service.completarPagoMock('tx-123', 1);

      expect(result.success).toBe(true);
      expect(odooHttpMock.post).toHaveBeenCalledWith('/payments/mock-complete', {
        transactionId: 'tx-123',
        orderId: 1,
        amount: undefined,
      });
    });

    it('debe retornar fallo si no hay respuesta', async () => {
      odooHttpMock.post.mockReturnValue(of(null));

      const result = await service.completarPagoMock('tx-123', 1);

      expect(result.success).toBe(false);
    });
  });

  describe('obtenerStatus', () => {
    it('debe retornar status del servicio de pagos', async () => {
      odooHttpMock.get.mockReturnValue(of({ message: 'Mock mode', mock: true }));

      const result = await service.obtenerStatus();

      expect(result.mock).toBe(true);
    });

    it('debe retornar unknown si no hay respuesta', async () => {
      odooHttpMock.get.mockReturnValue(of(null));

      const result = await service.obtenerStatus();

      expect(result.message).toBe('unknown');
    });
  });

  describe('obtenerPagoPorOrden', () => {
    it('debe retornar estado del pago de una orden', async () => {
      odooHttpMock.get.mockReturnValue(of({ found: true, paymentId: 10, orderId: 1, status: 'paid' }));

      const result = await service.obtenerPagoPorOrden(1);

      expect(result.found).toBe(true);
      expect(result.status).toBe('paid');
    });

    it('debe retornar found false si no hay respuesta', async () => {
      odooHttpMock.get.mockReturnValue(of(null));

      const result = await service.obtenerPagoPorOrden(999);

      expect(result.found).toBe(false);
    });
  });
});
