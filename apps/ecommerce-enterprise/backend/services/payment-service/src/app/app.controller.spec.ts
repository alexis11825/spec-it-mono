import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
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
  let paymentService: Record<string, jest.Mock>;
  let staticQrService: Record<string, jest.Mock>;

  const pagoBase = {
    id: 5,
    orderId: 101,
    userId: 7,
    amount: 350,
    currency: 'CUP',
    method: 'enzona',
    status: 'pending',
    enzonaTransactionId: 'tx-1',
    verificationReference: 'ref',
    verifiedBy: 'admin',
    verifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  const pagoQrStatico = {
    id: 3,
    enzonaTransactionId: 'tx-qr',
    vendorIdentityCode: 'V1',
    merchantOpId: 'M1',
    amount: 100,
    currency: 'CUP',
    status: 'assigned',
    paymentId: 5,
    orderId: 101,
    receivedAt: new Date('2026-01-01T00:00:00.000Z'),
    assignedAt: null,
    assignedBy: null,
    notes: null,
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
      procesarWebhookTransfermovil: jest.fn().mockResolvedValue({ received: true }),
      refund: jest.fn().mockResolvedValue({
        payment: { id: 5, orderId: 101, status: 'refunded' },
        refunded: true,
      }),
      refundManual: jest.fn().mockResolvedValue({
        payment: { id: 5, orderId: 101, status: 'refunded' },
        refunded: true,
      }),
      obtenerConfiguracionQRStatico: jest.fn().mockResolvedValue({ vendorIdentityCode: 'V1' }),
      obtenerTodos: jest.fn().mockResolvedValue([pagoBase]),
      obtenerPorOrden: jest.fn().mockResolvedValue(pagoBase),
      verificarPagoParaReactivacion: jest.fn().mockResolvedValue({ verificado: true }),
      reactivarPago: jest.fn().mockResolvedValue({ reactivado: true }),
    };
    staticQrService = {
      listarPendientes: jest.fn().mockResolvedValue([]),
      listarRecientes: jest.fn().mockResolvedValue([]),
      asignar: jest.fn().mockResolvedValue({ ok: true }),
      ignorar: jest.fn().mockResolvedValue({ ok: true }),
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
        { provide: StaticQrPaymentService, useValue: staticQrService },
      ],
    }).compile();

    controller = app.get<AppController>(AppController);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.ENZONA_MOCK = 'true';
  });

  describe('getStatus', () => {
    it('debe retornar estado del servicio', () => {
      expect(controller.getStatus()).toEqual({ message: 'Servicio de pagos activo', mock: true });
    });

    it('informa mock=false cuando ENZONA_MOCK no está activo', () => {
      delete process.env.ENZONA_MOCK;
      expect(controller.getStatus()).toEqual({ message: 'Servicio de pagos activo', mock: false });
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

    it('usa la clave del header x-idempotency-key si el body no la trae', async () => {
      await controller.crearPago(
        { order_id: 102, amount: 20, currency: 'CUP', method: 'enzona' },
        'pay_order_102_2000',
      );

      const dtoEnviado = paymentService.crearPago.mock.calls[0][0];
      expect(dtoEnviado.idempotencyKey).toBe('pay_order_102_2000');
    });

    it('aplica los valores por defecto y mapea todos los campos opcionales', async () => {
      await controller.crearPago({
        orderId: 55,
        amount: 10,
        providerId: 4,
        metadata: { origen: 'web' },
        return_url: 'https://ok',
        cancel_url: 'https://ko',
        merchant_op_id: 'op-1',
        description: 'Compra',
        terminal_id: 'term-1',
        items: [
          {
            product_id: 8,
            quantity: 1,
            price: 10,
            name: 'Producto',
            description: 'Desc',
            tax: 2,
          },
        ],
      });

      const dto = paymentService.crearPago.mock.calls[0][0];
      expect(dto).toMatchObject({
        orderId: 55,
        amount: 10,
        currency: 'CUP',
        method: 'enzona',
        providerId: 4,
        metadata: { origen: 'web' },
        return_url: 'https://ok',
        cancel_url: 'https://ko',
        merchant_op_id: 'op-1',
        description: 'Compra',
        terminal_id: 'term-1',
      });
      expect(dto.items[0]).toEqual({
        productId: 8,
        quantity: 1,
        price: 10,
        name: 'Producto',
        description: 'Desc',
        tax: 2,
      });
    });

    it('rechaza un payload sin order_id numérico con 400', async () => {
      await expect(
        controller.crearPago({ order_id: 'no-es-un-numero', amount: 350 }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(paymentService.crearPago).not.toHaveBeenCalled();
    });

    it('rechaza un monto o importe de item no numérico', async () => {
      await expect(controller.crearPago({ order_id: 1, amount: 'Infinity' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(
        controller.crearPago({
          order_id: 1,
          amount: 10,
          items: [{ product_id: 1, quantity: 1, price: 'x' }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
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

  describe('webhookTransfermovil', () => {
    it('mapea el payload y lo envía a procesarWebhookTransfermovil', async () => {
      const resultado = await controller.webhookTransfermovil(
        { transaction_id: 'tm-1', status: 'completed', order_id: 101 },
        'firma-tm',
      );
      expect(paymentService.procesarWebhookTransfermovil).toHaveBeenCalledWith(
        expect.objectContaining({ transactionId: 'tm-1', status: 'completed', orderId: 101 }),
        'firma-tm',
      );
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

    it('tolera que no se envíe body', async () => {
      await controller.refundPago(5);
      expect(paymentService.refund).toHaveBeenCalledWith(5, { reason: undefined });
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

    it('no envía actor si x-user-id falta o no es positivo y usa reference vacía', async () => {
      await controller.refundManualPago(5, {});
      expect(paymentService.refundManual).toHaveBeenLastCalledWith(5, {
        reference: '',
        reason: undefined,
        actor: undefined,
      });
      await controller.refundManualPago(5, { reference: 'R' }, '0');
      expect(paymentService.refundManual).toHaveBeenLastCalledWith(5, {
        reference: 'R',
        reason: undefined,
        actor: undefined,
      });
      await controller.refundManualPago(5, { reference: 'R' }, 'abc');
      expect(paymentService.refundManual).toHaveBeenLastCalledWith(5, {
        reference: 'R',
        reason: undefined,
        actor: undefined,
      });
    });
  });

  // ── Mock complete (webhook simulado en modo mock) ───────────

  describe('mockCompleteGet (GET /payments/mock-complete)', () => {
    it('construye un webhook completado y lo procesa con firma mock', async () => {
      const resultado = await controller.mockCompleteGet('tx-get-1', '101');
      expect(paymentService.procesarWebhook).toHaveBeenCalledWith(
        { transactionId: 'tx-get-1', status: 'completed', orderId: 101 },
        'mock_signature',
      );
      expect(resultado.success).toBe(true);
    });

    it('rechaza order_id inválido o no positivo', async () => {
      await expect(controller.mockCompleteGet('tx', 'abc')).rejects.toBeInstanceOf(BadRequestException);
      await expect(controller.mockCompleteGet('tx', '0')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rechaza la llamada si no está en modo mock', async () => {
      delete process.env.ENZONA_MOCK;
      await expect(controller.mockCompleteGet('tx', '1')).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rechaza la llamada en producción sin modo mock explícito', async () => {
      const originalNodeEnv = process.env.NODE_ENV;
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      delete process.env.ENZONA_MOCK;
      await expect(controller.mockCompleteGet('tx', '1')).rejects.toThrow('no disponible en producción');
      (process.env as Record<string, string | undefined>).NODE_ENV = originalNodeEnv;
    });
  });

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

    it('rechaza la llamada si no está en modo mock', async () => {
      delete process.env.ENZONA_MOCK;
      await expect(
        controller.mockCompletePost({ transactionId: 't', orderId: 1 }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  // ── QR estático y administración ────────────────────────────

  describe('QR estático', () => {
    it('configuracionQRStatico delega en el servicio de pagos', async () => {
      await expect(controller.configuracionQRStatico()).resolves.toEqual({ vendorIdentityCode: 'V1' });
    });

    it('pendientesQRStatico mapea los pagos pendientes', async () => {
      staticQrService.listarPendientes.mockResolvedValueOnce([pagoQrStatico]);
      const resultado = await controller.pendientesQRStatico();
      expect(staticQrService.listarPendientes).toHaveBeenCalled();
      expect(resultado.data).toEqual([
        {
          id: 3,
          enzonaTransactionId: 'tx-qr',
          vendorIdentityCode: 'V1',
          merchantOpId: 'M1',
          amount: 100,
          currency: 'CUP',
          status: 'assigned',
          paymentId: 5,
          orderId: 101,
          receivedAt: pagoQrStatico.receivedAt,
          assignedAt: null,
          assignedBy: null,
          notes: null,
        },
      ]);
    });

    it('recientesQRStatico pide los últimos 50 y mapea el resultado', async () => {
      staticQrService.listarRecientes.mockResolvedValueOnce([pagoQrStatico]);
      const resultado = await controller.recientesQRStatico();
      expect(staticQrService.listarRecientes).toHaveBeenCalledWith(50);
      expect(resultado.data).toHaveLength(1);
    });

    it('asignarQRStatico valida el orderId y delega con force/actor', async () => {
      await controller.asignarQRStatico(3, { orderId: 101, force: true, actor: 'admin' });
      expect(staticQrService.asignar).toHaveBeenCalledWith(3, 101, { force: true, actor: 'admin' });

      await controller.asignarQRStatico(3, { orderId: 101 });
      expect(staticQrService.asignar).toHaveBeenLastCalledWith(3, 101, {
        force: false,
        actor: undefined,
      });
    });

    it('asignarQRStatico rechaza un orderId ausente o inválido', async () => {
      await expect(controller.asignarQRStatico(3, {})).rejects.toBeInstanceOf(BadRequestException);
      await expect(controller.asignarQRStatico(3, { orderId: -1 })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(controller.asignarQRStatico(3, undefined as any)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('ignorarQRStatico delega con motivo y actor', async () => {
      await controller.ignorarQRStatico(3, { reason: 'duplicado', actor: 'admin' });
      expect(staticQrService.ignorar).toHaveBeenCalledWith(3, { reason: 'duplicado', actor: 'admin' });
      await controller.ignorarQRStatico(3, undefined as any);
      expect(staticQrService.ignorar).toHaveBeenLastCalledWith(3, {
        reason: undefined,
        actor: undefined,
      });
    });
  });

  describe('listarPagosAdmin', () => {
    it('mapea los campos públicos de todos los pagos', async () => {
      const resultado = await controller.listarPagosAdmin();
      expect(paymentService.obtenerTodos).toHaveBeenCalled();
      expect(resultado.data).toEqual([
        {
          id: 5,
          orderId: 101,
          userId: 7,
          amount: 350,
          currency: 'CUP',
          method: 'enzona',
          status: 'pending',
          enzonaTransactionId: 'tx-1',
          createdAt: pagoBase.createdAt,
        },
      ]);
    });
  });

  describe('obtenerPorOrden', () => {
    it('rechaza orderId inválido', async () => {
      await expect(controller.obtenerPorOrden('abc', '7', 'customer')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(controller.obtenerPorOrden('0', '7', 'customer')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('devuelve found=false si no hay pago para la orden', async () => {
      paymentService.obtenerPorOrden.mockResolvedValueOnce(null);
      await expect(controller.obtenerPorOrden('101', '7', 'customer')).resolves.toEqual({
        found: false,
      });
    });

    it('permite al admin ver cualquier pago', async () => {
      const resultado = await controller.obtenerPorOrden('101', '', 'admin');
      expect(resultado).toMatchObject({ found: true, paymentId: 5, orderId: 101, amount: 350 });
    });

    it('permite al dueño ver su propio pago', async () => {
      const resultado = await controller.obtenerPorOrden('101', '7', 'customer');
      expect(resultado).toMatchObject({ found: true, paymentId: 5 });
    });

    it('prohíbe ver un pago ajeno o con user id no numérico', async () => {
      await expect(controller.obtenerPorOrden('101', '8', 'customer')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(controller.obtenerPorOrden('101', 'abc', 'customer')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('reactivación de órdenes', () => {
    it('verificarReactivacion valida orderId y delega', async () => {
      await expect(controller.verificarReactivacion('101')).resolves.toEqual({ verificado: true });
      expect(paymentService.verificarPagoParaReactivacion).toHaveBeenCalledWith(101);
      await expect(controller.verificarReactivacion('x')).rejects.toBeInstanceOf(BadRequestException);
      await expect(controller.verificarReactivacion('-2')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('completarReactivacion mapea force, reason y actor', async () => {
      await controller.completarReactivacion('101', {
        force: true,
        reason: 'pago confirmado',
        actor: { userId: 1, userName: 'admin' },
      });
      expect(paymentService.reactivarPago).toHaveBeenCalledWith(101, {
        force: true,
        reason: 'pago confirmado',
        actor: { userId: 1, userName: 'admin' },
      });
    });

    it('completarReactivacion aplica valores por defecto y valida orderId', async () => {
      await controller.completarReactivacion('101');
      expect(paymentService.reactivarPago).toHaveBeenLastCalledWith(101, {
        force: false,
        reason: undefined,
        actor: undefined,
      });

      await controller.completarReactivacion('101', { reason: 123 as unknown as string });
      expect(paymentService.reactivarPago).toHaveBeenLastCalledWith(101, {
        force: false,
        reason: undefined,
        actor: undefined,
      });

      await expect(controller.completarReactivacion('abc')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(controller.completarReactivacion('0')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });
});
