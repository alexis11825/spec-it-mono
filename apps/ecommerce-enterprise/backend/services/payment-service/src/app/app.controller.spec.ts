import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AppController } from './app.controller';
import { PaymentService } from './payment.service';
import { RedisService } from '@project/redis';
import { StaticQrPaymentService } from './static-qr-payment.service';

/**
 * Tests de las rutas de dinero a nivel de controlador (Fase 3 — ítem 3.3):
 * crear pago, webhook OK, webhook KO, reembolso y mock-complete.
 *
 * Complementan a payment.service.spec.ts (que cubre la lógica de servicio):
 * aquí se fija el contrato HTTP del microservicio (mapping de payloads
 * snake_case del gateway → DTOs internos y forma de la respuesta).
 */
describe('AppController', () => {
  let app: TestingModule;
  let controller: AppController;
  let paymentService: {
    crearPago: jest.Mock;
    procesarWebhook: jest.Mock;
    refund: jest.Mock;
    refundManual: jest.Mock;
  };

  beforeAll(async () => {
    process.env.ENZONA_MOCK = 'true';
    paymentService = {
      crearPago: jest.fn().mockResolvedValue({
        paymentId: 9,
        enzonaTransactionId: 'tz_abc123',
        redirectUrl: 'https://api.enzona.net/pay/abc',
        status: 'pending',
      }),
      procesarWebhook: jest.fn().mockResolvedValue({ received: true }),
      refund: jest.fn().mockResolvedValue({
        payment: { id: 5, orderId: 101, status: 'refunded' },
        refunded: true,
      }),
      refundManual: jest.fn().mockResolvedValue({
        payment: { id: 5, orderId: 101, status: 'refunded' },
        refunded: true,
      }),
    };

    app = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        { provide: PaymentService, useValue: paymentService },
        {
          provide: RedisService,
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
          },
        },
        {
          provide: StaticQrPaymentService,
          useValue: {
            listarPendientes: jest.fn().mockResolvedValue([]),
            listarRecientes: jest.fn().mockResolvedValue([]),
            asignar: jest.fn(),
            ignorar: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = app.get<AppController>(AppController);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getStatus', () => {
    it('debe retornar estado del servicio', () => {
      expect(controller.getStatus()).toEqual({ message: 'Servicio de pagos activo', mock: true });
    });
  });

  // ── Ruta de dinero 3: crear pago ────────────────────────────

  describe('crearPago (POST /payments/create)', () => {
    it('mapea el payload snake_case del gateway al DTO interno y crea el pago', async () => {
      const resultado = await controller.crearPago({
        order_id: 101,
        amount: '350',
        currency: 'CUP',
        method: 'enzona',
        user_id: 7,
        idempotencyKey: 'idem_smoke_1',
        items: [{ productId: 1, quantity: 2, price: 150 }],
      });

      expect(paymentService.crearPago).toHaveBeenCalledTimes(1);
      const dtoEnviado = paymentService.crearPago.mock.calls[0][0];
      expect(dtoEnviado).toMatchObject({
        orderId: 101,
        amount: 350,
        currency: 'CUP',
        method: 'enzona',
        user_id: 7,
        idempotencyKey: 'idem_smoke_1',
      });
      expect(dtoEnviado.items).toEqual([
        { productId: 1, quantity: 2, price: 150, name: undefined, description: undefined, tax: undefined },
      ]);
      expect(resultado).toMatchObject({ paymentId: 9, status: 'pending' });
      expect(resultado.redirectUrl).toBe('https://api.enzona.net/pay/abc');
    });

    it('rechaza un payload sin order_id numérico con 400', async () => {
      await expect(
        controller.crearPago({ order_id: 'no-es-un-numero', amount: 350 }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(paymentService.crearPago).not.toHaveBeenCalled();
    });
  });

  // ── Ruta de dinero 4: webhook OK ────────────────────────────

  describe('webhook (POST /payments/webhook) — pago completado', () => {
    it('mapea el payload snake_case de EnZona y notifica el pago completado', async () => {
      const resultado = await controller.webhook(
        { transaction_id: 'tz_abc123', status: 'completed', order_id: 101, amount: 350 },
        'firma-hmac',
      );

      expect(paymentService.procesarWebhook).toHaveBeenCalledTimes(1);
      const [dto, firma] = paymentService.procesarWebhook.mock.calls[0];
      expect(dto).toMatchObject({
        transactionId: 'tz_abc123',
        status: 'completed',
        orderId: 101,
        amount: 350,
      });
      expect(firma).toBe('firma-hmac');
      expect(resultado).toEqual({ received: true });
    });
  });

  // ── Ruta de dinero 5: webhook KO ────────────────────────────

  describe('webhook (POST /payments/webhook) — pago fallido', () => {
    it('mapea el payload de EnZona y notifica el pago fallido (payment.failed)', async () => {
      const resultado = await controller.webhook(
        { transaction_id: 'tz_ko456', status: 'failed', order_id: 102 },
        'firma-hmac',
      );

      expect(paymentService.procesarWebhook).toHaveBeenCalledTimes(1);
      const [dto] = paymentService.procesarWebhook.mock.calls[0];
      expect(dto).toMatchObject({
        transactionId: 'tz_ko456',
        status: 'failed',
        orderId: 102,
      });
      expect(resultado).toEqual({ received: true });
    });
  });

  // ── Ruta de dinero 6: reembolso ─────────────────────────────

  describe('refundPago (POST /payments/:id/refund)', () => {
    it('solicita el reembolso al servicio y devuelve el resultado esperado por el gateway', async () => {
      const resultado = await controller.refundPago(5, { reason: 'Producto defectuoso' });

      expect(paymentService.refund).toHaveBeenCalledWith(5, { reason: 'Producto defectuoso' });
      expect(resultado).toEqual({
        paymentId: 5,
        orderId: 101,
        status: 'refunded',
        refunded: true,
        enzonaRefunded: true,
      });
    });
  });

  describe('refundManualPago (POST /payments/:id/refund/manual)', () => {
    it('registra el reembolso manual con actor cuando llega x-user-id', async () => {
      const resultado = await controller.refundManualPago(
        5,
        { reference: 'REF-123', reason: 'Reembolso fuera del sistema' },
        '7',
      );

      expect(paymentService.refundManual).toHaveBeenCalledWith(5, {
        reference: 'REF-123',
        reason: 'Reembolso fuera del sistema',
        actor: { userId: 7 },
      });
      expect(resultado).toMatchObject({ paymentId: 5, status: 'refunded', manual: true, enzonaRefunded: false });
    });
  });

  // ── Mock complete (webhook simulado en modo mock) ───────────

  describe('mockCompletePost (POST /payments/mock-complete)', () => {
    it('construye un webhook completado y lo procesa con firma mock', async () => {
      const resultado = await controller.mockCompletePost({
        transactionId: 'tz_mock_1',
        orderId: 101,
        amount: 350,
        items: [{ productId: 1, quantity: 2 }],
      });

      expect(paymentService.procesarWebhook).toHaveBeenCalledWith(
        expect.objectContaining({
          transactionId: 'tz_mock_1',
          status: 'completed',
          orderId: 101,
          amount: 350,
          items: [{ productId: 1, quantity: 2 }],
        }),
        'mock_signature',
      );
      expect(resultado.success).toBe(true);
    });
  });
});
