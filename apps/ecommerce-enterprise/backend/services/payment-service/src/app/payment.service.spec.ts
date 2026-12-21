import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InternalServerErrorException, UnauthorizedException, Logger, NotFoundException, ConflictException, BadRequestException, BadGatewayException, ServiceUnavailableException } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { Payment } from './payment.entity';
import { WebhookEvent } from './webhook-event.entity';
import { CircuitBreakerService } from './circuit-breaker.service';
import { OutboxService } from '@project/outbox';
import { RedisService } from '@project/redis';
import { ConfigService } from '@nestjs/config';
import { PaymentPollingService } from './payment-polling.service';
import { PaymentVerificationService } from './payment-verification.service';
import { PaymentsGateway } from './payments.gateway';
import { CrearPagoDto } from './dto/crear-pago.dto';
import { WebhookPagoDto } from './dto/webhook-pago.dto';
import { StaticQrPaymentService } from './static-qr-payment.service';

// ── Mocks ──────────────────────────────────────────────────────────

const mockUpdateQb = {
  update: jest.fn(),
  set: jest.fn(),
  where: jest.fn(),
  execute: jest.fn(),
};

const mockPaymentRepo = {
  findOneBy: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  createQueryBuilder: jest.fn(() => mockUpdateQb),
};

const mockWebhookEventRepo = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
};

const mockCb = {
  crearPagoEnzona: jest.fn(),
  validarFirmaEnzona: jest.fn(),
  crearPagoQREnzona: jest.fn(),
  obtenerQRComercioEnzona: jest.fn(),
  consultarEstadoEnzona: jest.fn(),
  consultarEstadoQREnzona: jest.fn(),
  listarPagosEnzona: jest.fn(),
  completarPagoEnzona: jest.fn(),
  refund: jest.fn(),
  crearPagoTransfermovil: jest.fn(),
  validarFirmaTransfermovil: jest.fn(),
  consultarEstadoTransfermovil: jest.fn(),
  crearRegistroOdoo: jest.fn(),
  buscarRegistrosOdoo: jest.fn(),
  actualizarRegistroOdoo: jest.fn(),
};

const mockOutbox = {
  guardar: jest.fn(),
  // El outbox transaccional escribe en la misma tabla: se refleja en `guardar`
  // para que las aserciones de canal/payload sigan siendo válidas.
  guardarTransaccional: jest.fn((_qr: unknown, canal: string, payload: object) =>
    mockOutbox.guardar(canal, payload),
  ),
};

const mockDataQueryRunner = {
  connect: jest.fn().mockResolvedValue(undefined),
  startTransaction: jest.fn().mockResolvedValue(undefined),
  commitTransaction: jest.fn().mockResolvedValue(undefined),
  rollbackTransaction: jest.fn().mockResolvedValue(undefined),
  release: jest.fn().mockResolvedValue(undefined),
  manager: {
    createQueryBuilder: jest.fn(() => mockUpdateQb),
  },
};

const mockDataSource = {
  createQueryRunner: jest.fn(() => mockDataQueryRunner),
};

const mockRedisService = {
  get: jest.fn(),
  set: jest.fn(),
  keys: jest.fn(),
  del: jest.fn(),
  setNx: jest.fn().mockResolvedValue(true),
};

const mockConfigService = {
  get: jest.fn((key: string, defaultValue: any) => {
    if (key === 'ENZONA_MOCK') return 'true';
    return defaultValue;
  }),
};

const mockPollingService = {
  registrarWebhookEvent: jest.fn(),
  validarVentanaTemporal: jest.fn(),
};

const mockPaymentsGateway = {
  notificarPagoCompletado: jest.fn(),
};

const mockStaticQrService = {
  registrarRecibido: jest.fn(),
  listarPendientes: jest.fn(),
  listarRecientes: jest.fn(),
  asignar: jest.fn(),
  ignorar: jest.fn(),
  estaIgnorada: jest.fn(),
};

// ── Helper ────────────────────────────────────────────────────────

function makePayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 1,
    orderId: 100,
    amount: 250,
    currency: 'CUP',
    method: 'enzona_redirect',
    status: 'pending',
    idempotencyKey: null,
    enzonaTransactionId: 'enz-tx-001',
    qrCode: null,
    redirectUrl: 'https://enzona.test/pay/abc',
    metadata: null,
    verificationReference: null,
    verifiedBy: null,
    verifiedAt: null,
    webhookReceivedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    version: 1,
    ...overrides,
  } as Payment;
}

// ── Tests ──────────────────────────────────────────────────────────

describe('PaymentService', () => {
  let service: PaymentService;

  beforeEach(async () => {
    jest.clearAllMocks();

    mockPaymentRepo.findOneBy.mockResolvedValue(null);
    mockPaymentRepo.findOne.mockResolvedValue(null);
    mockPaymentRepo.update.mockResolvedValue({ affected: 1 });
    mockPaymentRepo.create.mockImplementation((dto: Partial<Payment>) => makePayment(dto));
    mockPaymentRepo.save.mockImplementation(async (p) => p);
    mockPaymentRepo.find.mockResolvedValue([]);
    mockPaymentRepo.createQueryBuilder.mockReturnValue(mockUpdateQb);
    mockUpdateQb.update.mockReturnThis();
    mockUpdateQb.set.mockReturnThis();
    mockUpdateQb.where.mockReturnThis();
    mockUpdateQb.execute.mockResolvedValue({ affected: 1 });

    mockCb.crearPagoEnzona.mockResolvedValue({
      transaction_uuid: 'enz-tx-001',
      links: [{ rel: 'confirm', method: 'REDIRECT', href: 'https://enzona.test/pay/abc' }],
    });
    mockCb.validarFirmaEnzona.mockResolvedValue(true);
    mockCb.crearPagoQREnzona.mockResolvedValue({
      qr_code: 'qr-code-string',
      transaction_id: 'qr-tx-001',
    });
    mockCb.consultarEstadoEnzona.mockResolvedValue(null);
    mockCb.consultarEstadoQREnzona.mockResolvedValue(null);
    mockCb.listarPagosEnzona.mockResolvedValue({ payments: [], pagination: { total: 0 } });
    mockCb.completarPagoEnzona.mockResolvedValue({ status_code: 1111, status: 'completed' });
    mockCb.crearPagoTransfermovil.mockResolvedValue({
      transaction_uuid: 'tm-tx-001',
      links: [{ rel: 'confirm', method: 'REDIRECT', href: 'https://transfermovil.test/pay/abc' }],
    });
    mockCb.validarFirmaTransfermovil.mockResolvedValue(true);
    mockCb.crearRegistroOdoo.mockResolvedValue(1);
    mockCb.buscarRegistrosOdoo.mockResolvedValue([]);
    mockCb.actualizarRegistroOdoo.mockResolvedValue(undefined);

    mockOutbox.guardar.mockResolvedValue('outbox_1');
    mockRedisService.get.mockResolvedValue(null);
    mockRedisService.keys.mockResolvedValue([]);
    mockPollingService.validarVentanaTemporal.mockReturnValue(true);
    mockPollingService.registrarWebhookEvent.mockResolvedValue({});
    mockPaymentsGateway.notificarPagoCompletado.mockReturnValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentService,
        { provide: getRepositoryToken(Payment), useValue: mockPaymentRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: getRepositoryToken(WebhookEvent), useValue: mockWebhookEventRepo },
        { provide: CircuitBreakerService, useValue: mockCb },
        { provide: OutboxService, useValue: mockOutbox },
        { provide: RedisService, useValue: mockRedisService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: PaymentPollingService, useValue: mockPollingService },
        { provide: PaymentsGateway, useValue: mockPaymentsGateway },
        { provide: StaticQrPaymentService, useValue: mockStaticQrService },
        PaymentVerificationService,
      ],
    }).compile();

    service = module.get<PaymentService>(PaymentService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  // ── verificarPagoParaReactivacion ──────────────────────────────

  describe('verificarPagoParaReactivacion', () => {
    it('debe retornar alreadyPaid sin consultar EnZona si el pago ya está completed', async () => {
      const pago = makePayment({ status: 'completed' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      const result = await service.verificarPagoParaReactivacion(100);

      expect(result).toEqual({ verified: true, paymentStatus: 'completed', alreadyPaid: true, reason: null });
      expect(mockCb.consultarEstadoEnzona).not.toHaveBeenCalled();
    });

    it('debe verificar el pago cuando EnZona reporta status_code 1111', async () => {
      const pago = makePayment({ status: 'failed' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValue({ status_code: 1111, status: 'completed' });

      const result = await service.verificarPagoParaReactivacion(100);

      expect(result.verified).toBe(true);
      expect(result.paymentStatus).toBe('completed');
      expect(mockCb.consultarEstadoEnzona).toHaveBeenCalledWith('enz-tx-001');
    });

    it('debe retornar verified=false cuando EnZona reporta el pago como pendiente', async () => {
      const pago = makePayment({ status: 'failed' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValue({ status_code: 1113, status_denom: 'Pendiente' });

      const result = await service.verificarPagoParaReactivacion(100);

      expect(result.verified).toBe(false);
      expect(result.paymentStatus).toBe('pending');
      expect(result.reason).toContain('EnZona reporta el pago como "pending"');
    });

    it('debe lanzar NotFoundException si la orden no tiene pago asociado', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(null);

      await expect(service.verificarPagoParaReactivacion(999)).rejects.toThrow(NotFoundException);
    });
  });

  // ── reactivarPago ──────────────────────────────────────────────

  describe('reactivarPago', () => {
    it('debe publicar payment.completed y notificar si el pago ya estaba completed', async () => {
      const pago = makePayment({ status: 'completed' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      const result = await service.reactivarPago(100);

      expect(result.status).toBe('completed');
      expect(mockPaymentRepo.save).not.toHaveBeenCalled();
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({ orderId: 100, status: 'completed', source: 'admin_reactivation' }),
      );
      expect(mockPaymentsGateway.notificarPagoCompletado).toHaveBeenCalledWith(100, 'completed');
    });

    it('debe pasar el pago failed a completed si EnZona confirma 1111', async () => {
      const pago = makePayment({ status: 'failed' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValue({ status_code: 1111, status: 'completed' });

      const result = await service.reactivarPago(100);

      expect(result.status).toBe('completed');
      expect(pago.status).toBe('completed');
      expect(mockPaymentRepo.save).toHaveBeenCalledWith(pago);
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({ orderId: 100, transactionId: 'enz-tx-001' }),
      );
    });

    it('debe incluir items del metadata en el evento payment.completed', async () => {
      const items = [{ productId: 1, quantity: 2, price: 100 }];
      const pago = makePayment({ status: 'completed', metadata: { items } as unknown as Record<string, any> });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      await service.reactivarPago(100);

      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({ items }),
      );
    });

    it('debe lanzar ConflictException si EnZona no confirma el pago', async () => {
      const pago = makePayment({ status: 'failed' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValue({ status_code: 1113, status_denom: 'Pendiente' });

      await expect(service.reactivarPago(100)).rejects.toThrow(ConflictException);
      expect(mockPaymentRepo.save).not.toHaveBeenCalled();
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
    });

    it('debe forzar el pago a completed sin verificar cuando force=true', async () => {
      const pago = makePayment({ status: 'pending' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      const result = await service.reactivarPago(100, {
        force: true,
        reason: 'Soporte EnZona confirmó el cobro',
        actor: { userId: 1, userName: 'admin@test' },
      });

      expect(result.status).toBe('completed');
      expect(pago.status).toBe('completed');
      expect(mockCb.consultarEstadoEnzona).not.toHaveBeenCalled();
      expect(mockPaymentRepo.save).toHaveBeenCalledWith(pago);
      expect((pago.metadata as Record<string, any>).lastVerification).toEqual(
        expect.objectContaining({ source: 'admin_manual_override', reason: 'Soporte EnZona confirmó el cobro' }),
      );
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({ orderId: 100, source: 'admin_manual_override' }),
      );
    });

    it('debe lanzar NotFoundException si la orden no tiene pago asociado', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(null);

      await expect(service.reactivarPago(999)).rejects.toThrow(NotFoundException);
    });
  });

  // ── crearPago ──────────────────────────────────────────────────

  describe('crearPago', () => {
    it('debe crear un pago EnZona redirect exitosamente', async () => {
      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;
      dto.currency = 'CUP';
      dto.method = 'enzona_redirect';

      const result = await service.crearPago(dto);

      expect(result).toHaveProperty('paymentId');
      expect(result).toHaveProperty('status');
      expect(result).toHaveProperty('redirectUrl');
      expect(mockCb.crearPagoEnzona).toHaveBeenCalledTimes(1);
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.created',
        expect.objectContaining({ paymentId: expect.any(Number) }),
      );
    });

    it('debe incluir notify_url del backend en el payload de EnZona', async () => {
      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;
      dto.method = 'enzona_redirect';
      dto.return_url = 'http://localhost:4200/checkout/success?orden=100';
      dto.cancel_url = 'http://localhost:4200/checkout/cancel?orden=100';

      await service.crearPago(dto);

      const payloadEnviado = mockCb.crearPagoEnzona.mock.calls[0][0];
      expect(String(payloadEnviado.notify_url)).toContain('/api/v1/payments/webhook');
      expect(payloadEnviado.cancel_url).toBe(dto.cancel_url);
    });

    it('debe retornar pago existente si idempotencyKey ya existe', async () => {
      const existing = makePayment({ id: 42, idempotencyKey: 'idem-123' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(existing);

      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;
      dto.idempotencyKey = 'idem-123';

      const result = await service.crearPago(dto);

      expect(result.paymentId).toBe(42);
      expect(mockCb.crearPagoEnzona).not.toHaveBeenCalled();
    });

    it('no debe crear un segundo cobro si la orden ya tiene un pago vivo', async () => {
      const vivo = makePayment({ id: 88, orderId: 100, status: 'pending', idempotencyKey: null });
      mockPaymentRepo.findOne.mockResolvedValueOnce(vivo);

      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;

      const result = await service.crearPago(dto);

      expect(result.paymentId).toBe(88);
      expect(result.idempotent).toBe(true);
      expect(mockCb.crearPagoEnzona).not.toHaveBeenCalled();
      expect(mockPaymentRepo.save).not.toHaveBeenCalled();
    });

    it('no debe cobrar de nuevo una orden ya pagada', async () => {
      const pagado = makePayment({ id: 91, orderId: 100, status: 'completed', idempotencyKey: null });
      mockPaymentRepo.findOne.mockResolvedValueOnce(pagado);

      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;

      const result = await service.crearPago(dto);

      expect(result.status).toBe('completed');
      expect(mockCb.crearPagoEnzona).not.toHaveBeenCalled();
    });

    it('debe liberar la clave y permitir el reintento si el pago previo falló', async () => {
      const clave = 'pay_order_100_25000';
      const fallido = makePayment({ id: 70, orderId: 100, status: 'failed', idempotencyKey: clave });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(fallido);
      mockPaymentRepo.findOne.mockResolvedValueOnce(null);

      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;
      dto.idempotencyKey = clave;

      const result = await service.crearPago(dto);

      expect(mockPaymentRepo.update).toHaveBeenCalledWith(
        70,
        expect.objectContaining({ idempotencyKey: null }),
      );
      expect(mockCb.crearPagoEnzona).toHaveBeenCalledTimes(1);
      expect(result.paymentId).not.toBe(70);
    });

    it('debe retornar pago existente si el INSERT pierde la race condition (23505)', async () => {
      const existing = makePayment({ id: 77, idempotencyKey: 'idem-race' });
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(null)      // pre-check: aún no existe
        .mockResolvedValueOnce(existing); // búsqueda tras violación UNIQUE
      mockPaymentRepo.save.mockRejectedValueOnce({ code: '23505' });

      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;
      dto.idempotencyKey = 'idem-race';

      const result = await service.crearPago(dto);

      expect(result.paymentId).toBe(77);
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
    });

    it('debe relanzar el error si el INSERT falla por otro motivo', async () => {
      mockPaymentRepo.save.mockRejectedValueOnce(new Error('connection lost'));

      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;

      await expect(service.crearPago(dto)).rejects.toThrow(InternalServerErrorException);
    });

    it('debe mantener pending si la creación EnZona devuelve status_code 1113 (Pendiente)', async () => {
      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;

      mockCb.crearPagoEnzona.mockResolvedValueOnce({
        transaction_uuid: 'enz-tx-1113',
        status_code: 1113,
        status_denom: 'Pendiente',
        description: 'Orden No100',
        invoice_number: 'inv-001',
        merchant_op_id: 'order_100',
        amount: { total: '0.25', details: { shipping: '0.01', tax: '0.01' } },
        items: [],
        links: [{ rel: 'confirm', method: 'REDIRECT', href: 'https://enzona.test/pay/1113' }],
      });

      const result = await service.crearPago(dto);

      expect(result.status).toBe('pending');
      expect(mockPaymentRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'pending' }),
      );
      expect(mockPaymentsGateway.notificarPagoCompletado).not.toHaveBeenCalled();
      expect(mockOutbox.guardar).toHaveBeenCalledWith('payment.created', expect.objectContaining({ paymentId: expect.any(Number) }));
    });

    it('debe retornar failed si la creación EnZona devuelve status_code 1112 (fallido)', async () => {
      const dto = new CrearPagoDto();
      dto.orderId = 101;
      dto.amount = 300;

      mockCb.crearPagoEnzona.mockResolvedValueOnce({
        transaction_uuid: 'enz-tx-1112',
        status_code: 1112,
        status_denom: 'Fallido',
        description: 'Orden No101',
        invoice_number: 'inv-002',
        merchant_op_id: 'order_101',
        amount: { total: '0.30', details: { shipping: '0.01', tax: '0.01' } },
        items: [],
        links: [],
      });

      const result = await service.crearPago(dto);

      expect(result.status).toBe('failed');
      expect(result.error).toBe(true);
      // La intención se registró antes de cobrar y quedó cerrada como failed
      expect(mockPaymentRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'pending', redirectUrl: null }),
      );
      expect(mockPaymentRepo.update).toHaveBeenCalledWith(
        expect.any(Number),
        expect.objectContaining({ status: 'failed' }),
      );
      expect(mockOutbox.guardar).toHaveBeenCalledWith('payment.failed', expect.objectContaining({ orderId: 101, transactionId: 'enz-tx-1112' }));
    });

    it('debe crear pago Transfermovil si method es transfermovil', async () => {
      const dto = new CrearPagoDto();
      dto.orderId = 101;
      dto.amount = 500;
      dto.method = 'transfermovil';

      const result = await service.crearPago(dto);

      expect(result).toHaveProperty('paymentId');
      expect(mockCb.crearPagoTransfermovil).toHaveBeenCalled();
    });

    it('debe registrar el pago Transfermovil en pending antes de llamar a la pasarela', async () => {
      const dto = new CrearPagoDto();
      dto.orderId = 102;
      dto.amount = 500;
      dto.method = 'transfermovil';

      const result = await service.crearPago(dto);

      expect(mockPaymentRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'pending', method: 'transfermovil', enzonaTransactionId: null }),
      );
      const guardado = mockPaymentRepo.save.mock.invocationCallOrder[0];
      const llamadaPasarela = mockCb.crearPagoTransfermovil.mock.invocationCallOrder[0];
      expect(guardado).toBeLessThan(llamadaPasarela);
      expect(result.paymentId).toBeGreaterThan(0);
    });

    it('debe lanzar InternalServerErrorException si falla la creación', async () => {
      mockCb.crearPagoEnzona.mockRejectedValueOnce(new Error('Connection refused'));

      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;

      await expect(service.crearPago(dto)).rejects.toThrow(InternalServerErrorException);
      expect(mockPaymentRepo.update).toHaveBeenCalledWith(
        expect.any(Number),
        expect.objectContaining({ status: 'failed' }),
      );
    });

    it('debe registrar la intención en pending antes de llamar a EnZona', async () => {
      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;

      const result = await service.crearPago(dto);

      expect(mockPaymentRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'pending', enzonaTransactionId: null, redirectUrl: null }),
      );
      const guardado = mockPaymentRepo.save.mock.invocationCallOrder[0];
      const llamadaEnzona = mockCb.crearPagoEnzona.mock.invocationCallOrder[0];
      expect(guardado).toBeLessThan(llamadaEnzona);
      expect(mockPaymentRepo.update).toHaveBeenCalledWith(
        result.paymentId,
        expect.objectContaining({
          enzonaTransactionId: 'enz-tx-001',
          redirectUrl: 'https://enzona.test/pay/abc',
        }),
      );
    });
  });

  // ── procesarWebhook ────────────────────────────────────────────

  describe('procesarWebhook', () => {
    const webhookDto: WebhookPagoDto = {
      transactionId: 'enz-tx-001',
      status: 'completed',
      orderId: 100,
      amount: 250,
      signature: 'hmac-signature',
    };

    it('debe procesar un webhook con firma válida', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      const result = await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(result).toEqual({ received: true });
      expect(mockPollingService.registrarWebhookEvent).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'processed', signatureValid: true }),
      );
    });

    it('no debe volcar la firma HMAC ni el body crudo en los logs', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      const spies = [
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined),
        jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined),
        jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined),
      ];
      const firmaSecreta = 'firma-hmac-secreta-123';
      const dto: WebhookPagoDto = { ...webhookDto, signature: firmaSecreta };

      try {
        await service.procesarWebhook(dto, firmaSecreta);

        const mensajes = spies.flatMap(spy =>
          spy.mock.calls.map(call => String(call[0])),
        );
        expect(mensajes.length).toBeGreaterThan(0);
        for (const mensaje of mensajes) {
          expect(mensaje).not.toContain(firmaSecreta);
          expect(mensaje).not.toContain('"signature"');
          expect(mensaje).not.toContain(JSON.stringify(dto));
        }
      } finally {
        spies.forEach(spy => spy.mockRestore());
      }
    });

    it('debe asociar el pago por orderId y persistir la referencia cuando el webhook no trae una conocida', async () => {
      const pagoSinReferencia = makePayment({
        id: 62,
        orderId: 214,
        method: 'enzona_qr',
        status: 'pending',
        enzonaTransactionId: null,
        qrCode: 'qr-code-214',
      });
      mockPaymentRepo.findOneBy.mockResolvedValue(null);
      mockPaymentRepo.findOne.mockResolvedValue(pagoSinReferencia);
      mockCb.consultarEstadoQREnzona.mockResolvedValueOnce({ status_code: 1111, status: 'completed' });

      const result = await service.procesarWebhook(
        { transactionId: 'qr-tx-999', status: 'completed', orderId: 214, amount: 0.02, signature: 'hmac-signature' },
        'hmac-signature',
      );

      expect(result).toEqual({ received: true });
      expect(mockPaymentRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ orderId: 214 }) }),
      );
      expect(mockPaymentRepo.update).toHaveBeenCalledWith(62, { enzonaTransactionId: 'qr-tx-999' });
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({ orderId: 214 }),
      );
    });

    it('debe lanzar UnauthorizedException (401) si la firma HMAC es inválida', async () => {
      mockCb.validarFirmaEnzona.mockResolvedValueOnce(false);

      await expect(
        service.procesarWebhook(webhookDto, 'bad-signature'),
      ).rejects.toThrow(UnauthorizedException);

      expect(mockPollingService.registrarWebhookEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          signatureValid: false,
          errorMessage: 'Firma HMAC no válida',
        }),
      );
    });

    it('debe realizar doble verificación consultando estado en EnZona', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1111,
        status: 'completed',
      });

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockCb.consultarEstadoEnzona).toHaveBeenCalledWith('enz-tx-001');
    });

    it('debe marcar como completed si doble verificación confirma status_code 1111', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1111,
        status: 'completed',
      });

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'completed' }),
      );
    });

    it('debe marcar como failed si doble verificación reporta status_code 1112', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1112,
        status: 'failed',
      });

      await service.procesarWebhook(
        { ...webhookDto, status: 'completed' },
        'hmac-signature',
      );

      expect(mockUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'failed' }),
      );
    });

    it('debe quedar en pending si la doble verificación devuelve un código desconocido', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 9999,
        status: 'unknown',
      });

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'pending' }),
      );
    });

    it('debe conservar status pending si la verificación falla con excepción (no asume completed)', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockRejectedValueOnce(new Error('timeout'));

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'pending' }),
      );
    });

    it('debe llamar a completarPagoEnzona (POST /complete) cuando EnZona reporta status_code 1116', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1116,
        status_denom: 'CONFIRMED',
        status: 'confirmed',
      });
      mockCb.completarPagoEnzona.mockResolvedValueOnce({ status_code: 1111, status: 'completed' });

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockCb.consultarEstadoEnzona).toHaveBeenCalledWith('enz-tx-001');
      expect(mockCb.completarPagoEnzona).toHaveBeenCalledWith('enz-tx-001');
      expect(mockUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'completed' }),
      );
    });

    it('debe marcar pending_verification si después de POST /complete EnZona reporta status_code 1120 (procesando)', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1116,
        status_denom: 'CONFIRMED',
        status: 'confirmed',
      });
      // Simulamos que /complete devuelve 1120 en todos los reintentos
      mockCb.completarPagoEnzona.mockResolvedValue({ status_code: 1120, status: 'processing' });

      // Usar fake timers para evitar esperar el loop de reintentos (60s reales)
      jest.useFakeTimers();
      const promise = service.procesarWebhook(webhookDto, 'hmac-signature');
      await jest.advanceTimersByTimeAsync(60_000);
      await promise;
      jest.useRealTimers();

      expect(mockCb.completarPagoEnzona).toHaveBeenCalled();
      // El polling se encargará de re-checkearlo más tarde
      expect(mockOutbox.guardar).not.toHaveBeenCalledWith(
        'payment.completed',
        expect.anything(),
      );
    });

    it('debe marcar pending_verification si EnZona reporta status_code 5001 (pendiente)', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 5001,
        status_denom: 'PENDING',
        status: 'pending',
      });

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockCb.completarPagoEnzona).not.toHaveBeenCalled();
      expect(mockUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'pending_verification' }),
      );
    });

    it('debe rechazar webhook fuera de ventana temporal', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockPollingService.validarVentanaTemporal.mockReturnValueOnce(false);

      const result = await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(result).toEqual({ received: true });
      expect(mockPollingService.registrarWebhookEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'rejected_window',
          errorMessage: expect.stringContaining('ventana temporal'),
        }),
      );
    });

    it('debe actualizar estado en Odoo al procesar webhook', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.buscarRegistrosOdoo.mockResolvedValueOnce([{ id: 55 }]);

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockCb.buscarRegistrosOdoo).toHaveBeenCalledWith(
        'payment.transaction',
        [['reference', '=', 'order_100']],
      );
      expect(mockCb.actualizarRegistroOdoo).toHaveBeenCalledWith(
        'payment.transaction',
        55,
        { state: 'done' },
      );
    });

    it('debe notificar vía WebSocket si el pago se completa', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1111, status: 'completed' });

      await service.procesarWebhook(
        { ...webhookDto, status: 'completed' },
        'hmac-signature',
      );

      expect(mockPaymentsGateway.notificarPagoCompletado).toHaveBeenCalledWith(
        100,
        'completed',
      );
    });

    it('debe notificar vía WebSocket si el pago falla', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      await service.procesarWebhook(
        { ...webhookDto, status: 'failed' },
        'hmac-signature',
      );

      expect(mockPaymentsGateway.notificarPagoCompletado).toHaveBeenCalledWith(
        100,
        'failed',
      );
    });

    it('debe publicar evento payment.completed vía outbox', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1111, status: 'completed' });

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({
          orderId: 100,
          transactionId: 'enz-tx-001',
        }),
      );
    });

    it('debe publicar payment.failed (NO payment.completed) si el webhook reporta pago fallido', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      await service.procesarWebhook(
        { ...webhookDto, status: 'failed' },
        'hmac-signature',
      );

      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.failed',
        expect.objectContaining({
          orderId: 100,
          status: 'failed',
          transactionId: 'enz-tx-001',
        }),
      );
      expect(mockOutbox.guardar).not.toHaveBeenCalledWith(
        'payment.completed',
        expect.anything(),
      );
    });

    it('debe incluir items del metadata en el evento payment.completed', async () => {
      const items = [
        { productId: 1, quantity: 2, price: 100 },
        { productId: 2, quantity: 1, price: 50 },
      ];
      const pago = makePayment({
        metadata: { items } as unknown as Record<string, any>,
      });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1111, status: 'completed' });

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({ items }),
      );
    });

    it('debe incluir items desde payload anidado en metadata si no están en nivel superior', async () => {
      const items = [{ productId: 5, quantity: 3, price: 25 }];
      const pago = makePayment({
        metadata: {
          payload: { items },
        } as unknown as Record<string, any>,
      });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1111, status: 'completed' });

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({ items }),
      );
    });

    it('no debe publicar evento si el pago no existe en la base de datos', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(null);

      const result = await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(result).toEqual({ received: true });
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
      expect(mockPollingService.registrarWebhookEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'failed',
          errorMessage: 'Pago no encontrado en base de datos',
        }),
      );
    });

    it('no debe publicar evento ni actualizar Odoo en un webhook duplicado (pago ya terminal)', async () => {
      const pago = makePayment({ status: 'completed' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockUpdateQb.execute.mockResolvedValueOnce({ affected: 0 });

      const result = await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(result).toEqual({ received: true });
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
      expect(mockCb.actualizarRegistroOdoo).not.toHaveBeenCalled();
      expect(mockPaymentsGateway.notificarPagoCompletado).not.toHaveBeenCalled();
      expect(mockPollingService.registrarWebhookEvent).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'duplicate' }),
      );
    });

    it('dos webhooks idénticos publican un solo payment.completed', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValue(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValue({ status_code: 1111, status: 'completed' });
      mockUpdateQb.execute
        .mockResolvedValueOnce({ affected: 1 })  // primer webhook: aplica
        .mockResolvedValueOnce({ affected: 0 }); // segundo: pago ya terminal

      await service.procesarWebhook(webhookDto, 'hmac-signature');
      await service.procesarWebhook(webhookDto, 'hmac-signature');

      const canales = mockOutbox.guardar.mock.calls.map((c) => c[0]);
      expect(canales.filter((c) => c === 'payment.completed')).toHaveLength(1);
      expect(mockPollingService.registrarWebhookEvent).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'duplicate' }),
      );
    });

    it('si falla el Outbox, revierte la transición del pago (evento y estado atómicos)', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1111, status: 'completed' });
      mockOutbox.guardarTransaccional.mockRejectedValueOnce(new Error('outbox caído'));

      await expect(service.procesarWebhook(webhookDto, 'hmac-signature')).rejects.toThrow('outbox caído');

      expect(mockDataQueryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(mockDataQueryRunner.commitTransaction).not.toHaveBeenCalled();
    });

    it('debe usar transición atómica con filtro de estados terminales', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockUpdateQb.where).toHaveBeenCalledWith(
        'id = :id AND status NOT IN (:...terminales)',
        expect.objectContaining({
          id: pago.id,
          terminales: ['completed', 'failed', 'refunded'],
        }),
      );
    });

    it('debe registrar webhookRaw en metadata del pago', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            webhookRaw: expect.any(Object),
          }),
        }),
      );
    });

    it('debe manejar error de WebSocket sin interrumpir el flujo', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockPaymentsGateway.notificarPagoCompletado.mockImplementationOnce(() => {
        throw new Error('WebSocket connection refused');
      });

      const result = await service.procesarWebhook(
        { ...webhookDto, status: 'completed' },
        'hmac-signature',
      );

      expect(result).toEqual({ received: true });
    });

    it('debe manejar error de actualización en Odoo sin interrumpir el flujo', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.buscarRegistrosOdoo.mockRejectedValueOnce(new Error('Odoo timeout'));

      const result = await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(result).toEqual({ received: true });
    });

    it('no debe realizar doble verificación si el status del webhook es failed', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      await service.procesarWebhook(
        { ...webhookDto, status: 'failed' },
        'hmac-signature',
      );

      expect(mockCb.consultarEstadoEnzona).not.toHaveBeenCalled();
    });

    it('debe mantener pending si la verificación GET EnZona responde status_code 1113 (Pendiente)', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1113,
        status_denom: 'Pendiente',
        status: 'pending',
      });

      await service.procesarWebhook(webhookDto, 'hmac-signature');

      expect(mockUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'pending' }),
      );
      expect(mockPaymentsGateway.notificarPagoCompletado).not.toHaveBeenCalled();
    });

    it('debe mantener pending si el webhook dice completed pero GET EnZona devuelve status_code 1113', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1113,
        status_denom: 'Pendiente',
        status: 'pending',
      });

      await service.procesarWebhook(
        { ...webhookDto, status: 'completed' },
        'hmac-signature',
      );

      expect(mockUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'pending' }),
      );
      expect(mockPaymentsGateway.notificarPagoCompletado).not.toHaveBeenCalled();
    });
  });

  // ── crearPagoQR ──────────────────────────────────────────────────

  describe('crearPagoQR', () => {
    it('debe crear un pago QR exitosamente', async () => {
      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;
      dto.method = 'enzona_qr';

      const result = await service.crearPagoQR(dto);

      expect(result).toHaveProperty('qrCode');
      expect(mockCb.crearPagoQREnzona).toHaveBeenCalledTimes(1);
    });

    it('debe registrar el pago QR en pending antes de llamar a la QRAPI', async () => {
      const dto = new CrearPagoDto();
      dto.orderId = 210;
      dto.amount = 100;

      const result = await service.crearPagoQR(dto);

      expect(mockPaymentRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'pending', enzonaTransactionId: null, qrCode: null }),
      );
      const guardado = mockPaymentRepo.save.mock.invocationCallOrder[0];
      const llamadaQr = mockCb.crearPagoQREnzona.mock.invocationCallOrder[0];
      expect(guardado).toBeLessThan(llamadaQr);
      expect(result.paymentId).toBeGreaterThan(0);
    });

    it('debe marcar el pago QR como failed si la QRAPI no responde', async () => {
      mockCb.crearPagoQREnzona.mockRejectedValueOnce(new Error('QRAPI caída'));

      const dto = new CrearPagoDto();
      dto.orderId = 211;
      dto.amount = 100;

      await expect(service.crearPagoQR(dto)).rejects.toThrow(InternalServerErrorException);
      expect(mockPaymentRepo.update).toHaveBeenCalledWith(
        expect.any(Number),
        expect.objectContaining({ status: 'failed' }),
      );
    });

    it('debe retornar pago existente si idempotencyKey ya existe en QR', async () => {
      const existing = makePayment({
        id: 42,
        idempotencyKey: 'idem-qr-1',
        method: 'enzona_qr',
        qrCode: 'existing-qr',
        enzonaTransactionId: 'qr-tx-existing',
      });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(existing);

      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;
      dto.method = 'enzona_qr';
      dto.idempotencyKey = 'idem-qr-1';

      const result = await service.crearPagoQR(dto);

      expect(result.paymentId).toBe(42);
      expect(result.qrCode).toBe('existing-qr');
      expect(mockCb.crearPagoQREnzona).not.toHaveBeenCalled();
    });

    it('debe retornar status failed si circuit breaker QR activa fallback', async () => {
      mockCb.crearPagoQREnzona.mockResolvedValueOnce({
        error: true,
        mensaje: 'EnZona QR no disponible',
        circuito: 'abierto',
      });

      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;
      dto.method = 'enzona_qr';

      const result = await service.crearPagoQR(dto);

      expect(result.status).toBe('failed');
      expect(result.error).toBe(true);
    });

    it('debe mantener pending si la creación QR EnZona devuelve status_code 1113 (Pendiente)', async () => {
      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;

      mockCb.crearPagoQREnzona.mockResolvedValueOnce({
        qr_code: 'qr-1113-code',
        transaction_id: 'qr-tx-1113',
        status_code: 1113,
        status_denom: 'Pendiente',
        amount: 0.25,
        currency: 'CUP',
        description: 'Pago QR orden 100',
      });

      const result = await service.crearPagoQR(dto);

      expect(result.status).toBe('pending');
      expect(result.qrCode).toBeTruthy();
      expect(mockOutbox.guardar).toHaveBeenCalledWith('payment.created', expect.objectContaining({ paymentId: expect.any(Number) }));
      expect(mockPaymentsGateway.notificarPagoCompletado).not.toHaveBeenCalled();
    });

    it('debe lanzar InternalServerErrorException si falla la creación QR', async () => {
      mockCb.crearPagoQREnzona.mockRejectedValueOnce(new Error('Connection refused'));

      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;
      dto.method = 'enzona_qr';

      await expect(service.crearPagoQR(dto)).rejects.toThrow(InternalServerErrorException);
    });

    it('debe enviar notify_url del backend y NO la URL de cancelación del frontend', async () => {
      const dto = new CrearPagoDto();
      dto.orderId = 214;
      dto.amount = 0.02;
      dto.method = 'enzona_qr';
      dto.return_url = 'http://localhost:4200/checkout/success?orden=214';
      dto.cancel_url = 'http://localhost:4200/checkout/cancel?orden=214';

      await service.crearPagoQR(dto);

      const payloadEnviado = mockCb.crearPagoQREnzona.mock.calls[0][0];
      expect(String(payloadEnviado.notify_url)).toContain('/api/v1/payments/webhook');
      expect(payloadEnviado.notify_url).not.toBe(dto.cancel_url);
      expect(payloadEnviado.return_url).toBe(dto.return_url);
    });

    it('debe guardar la referencia de transacción cuando la QRAPI la envía como transaction_uuid', async () => {
      mockCb.crearPagoQREnzona.mockResolvedValueOnce({
        qr_code: 'qr-uuid-code',
        transaction_uuid: 'qr-uuid-001',
        status_code: 1113,
        status_denom: 'Pendiente',
      });

      const dto = new CrearPagoDto();
      dto.orderId = 100;
      dto.amount = 250;
      dto.method = 'enzona_qr';

      const result = await service.crearPagoQR(dto);

      expect(result.enzonaTransactionId).toBe('qr-uuid-001');
    });
  });

  // ── obtenerPorOrden ──────────────────────────────────────────────

  describe('obtenerPorOrden', () => {
    it('debe retornar el pago por orderId', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      const result = await service.obtenerPorOrden(100);

      expect(result).toBeDefined();
      expect(result?.orderId).toBe(100);
      expect(mockPaymentRepo.findOneBy).toHaveBeenCalledWith({ orderId: 100 });
    });

    it('debe retornar null si no existe pago para la orden', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(null);

      const result = await service.obtenerPorOrden(999);

      expect(result).toBeNull();
    });
  });

  // ── procesarWebhookTransfermovil ────────────────────────────────

  describe('procesarWebhookTransfermovil', () => {
    it('debe procesar webhook de Transfermovil', async () => {
      const pago = makePayment({ method: 'transfermovil' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      const tmWebhookDto: WebhookPagoDto = {
        transactionId: 'tm-tx-001',
        status: 'completed',
        orderId: 100,
        amount: 250,
        signature: 'hmac-signature',
      };

      const result = await service.procesarWebhookTransfermovil(tmWebhookDto, 'hmac-signature');

      expect(result).toEqual({ received: true });
    });

    it('no debe publicar evento en webhook Transfermovil duplicado (pago ya terminal)', async () => {
      const pago = makePayment({ method: 'transfermovil', status: 'completed' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockUpdateQb.execute.mockResolvedValueOnce({ affected: 0 });

      const tmWebhookDto: WebhookPagoDto = {
        transactionId: 'tm-tx-001',
        status: 'completed',
        orderId: 100,
        amount: 250,
        signature: 'hmac-signature',
      };

      const result = await service.procesarWebhookTransfermovil(tmWebhookDto, 'hmac-signature');

      expect(result).toEqual({ received: true });
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
      expect(mockPollingService.registrarWebhookEvent).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'duplicate' }),
      );
    });

    it('debe lanzar UnauthorizedException (401) si la firma Transfermovil es inválida', async () => {
      mockCb.validarFirmaTransfermovil.mockResolvedValueOnce(false);

      const tmWebhookDto: WebhookPagoDto = {
        transactionId: 'tm-tx-001',
        status: 'completed',
        orderId: 100,
        amount: 250,
        signature: 'bad-signature',
      };

      await expect(
        service.procesarWebhookTransfermovil(tmWebhookDto, 'bad-signature'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  // ── Bug #1: status='failed' NO debe publicar payment.completed ──

  describe('Bug #1: status failed nunca publica payment.completed', () => {
    it('webhook con status=failed publica payment.failed, NO payment.completed', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      await service.procesarWebhook(
        { transactionId: 'enz-tx-001', status: 'failed', orderId: 100, amount: 250, signature: 'sig' },
        'sig',
      );

      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.failed',
        expect.objectContaining({ status: 'failed' }),
      );
      const calls = mockOutbox.guardar.mock.calls.map(c => c[0]);
      expect(calls).not.toContain('payment.completed');
    });

    it('doble verificación que cambia completed→failed publica payment.failed', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1112,
        status: 'failed',
      });

      await service.procesarWebhook(
        { transactionId: 'enz-tx-001', status: 'completed', orderId: 100, amount: 250, signature: 'sig' },
        'sig',
      );

      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.failed',
        expect.objectContaining({ status: 'failed' }),
      );
      const calls = mockOutbox.guardar.mock.calls.map(c => c[0]);
      expect(calls).not.toContain('payment.completed');
    });

    it('webhook Transfermovil con status=failed publica payment.failed, NO payment.completed', async () => {
      const pago = makePayment({ method: 'transfermovil' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);

      await service.procesarWebhookTransfermovil(
        { transactionId: 'tm-tx-001', status: 'failed', orderId: 100, amount: 250, signature: 'sig' },
        'sig',
      );

      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.failed',
        expect.objectContaining({ status: 'failed' }),
      );
      const calls = mockOutbox.guardar.mock.calls.map(c => c[0]);
      expect(calls).not.toContain('payment.completed');
    });

    it('status que no es completed ni failed no publica ningún evento de orden', async () => {
      const pago = makePayment();
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 9999,
        status: 'pending',
      });

      await service.procesarWebhook(
        { transactionId: 'enz-tx-001', status: 'pending', orderId: 100, amount: 250, signature: 'sig' },
        'sig',
      );

      const calls = mockOutbox.guardar.mock.calls.map(c => c[0]);
      expect(calls).not.toContain('payment.completed');
      expect(calls).not.toContain('payment.failed');
    });
  });

  // ── refund ────────────────────────────────────────────────────

  describe('refund', () => {
    beforeEach(() => {
      // Detalle que devuelve EnZona antes de reembolsar (verificación previa).
      mockCb.consultarEstadoEnzona.mockResolvedValue({
        transaction_uuid: 'enz-tx-001',
        status_code: 1111,
        status_denom: 'Aceptada',
        refunded_amount: '0.00',
        links: [{ rel: 'refund', method: 'POST', href: 'https://api.enzona.net/payment/v1.0.0/payments/enz-tx-001/refund' }],
      });
    });

    it('solicita el reembolso con el transaction_uuid de EnZona y marca el pago como refunded', async () => {
      const pagado = makePayment({
        status: 'completed',
        metadata: { items: [{ productId: 5, quantity: 2 }] } as any,
      });
      const reembolsado = makePayment({ status: 'refunded', metadata: pagado.metadata });
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(pagado)
        .mockResolvedValueOnce(reembolsado);
      mockCb.refund.mockResolvedValueOnce({ refund_uuid: 'rf-001', status: 'refunded' });

      const result = await service.refund(1);

      expect(mockCb.refund).toHaveBeenCalledWith('enz-tx-001');
      expect(mockUpdateQb.where).toHaveBeenCalledWith(
        'id = :id AND status = :status',
        { id: 1, status: 'completed' },
      );
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.refunded',
        expect.objectContaining({
          paymentId: 1,
          orderId: 100,
          transactionId: 'enz-tx-001',
          enzonaRefundId: 'rf-001',
          items: [{ productId: 5, quantity: 2 }],
        }),
      );
      expect(result.refunded).toBe(true);
      expect(result.payment.status).toBe('refunded');
    });

    it('extrae los items de metadata.payload.items (payload original del checkout)', async () => {
      const pagado = makePayment({
        status: 'completed',
        metadata: { payload: { items: [{ productId: 9, quantity: 1 }] } } as any,
      });
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(pagado)
        .mockResolvedValueOnce(makePayment({ status: 'refunded' }));
      mockCb.refund.mockResolvedValueOnce({ status: 'refunded' });

      await service.refund(1);

      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.refunded',
        expect.objectContaining({ items: [{ productId: 9, quantity: 1 }] }),
      );
    });

    it('no modifica el pago ni publica eventos si EnZona rechaza el reembolso', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ status: 'completed' }));
      mockCb.refund.mockResolvedValueOnce({ error: true, mensaje: 'Saldo insuficiente' });

      await expect(service.refund(1)).rejects.toThrow(BadGatewayException);

      expect(mockUpdateQb.execute).not.toHaveBeenCalled();
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
    });

    it('no modifica el pago si la llamada a EnZona lanza una excepción', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ status: 'completed' }));
      mockCb.refund.mockRejectedValueOnce(new Error('timeout'));

      await expect(service.refund(1)).rejects.toThrow(BadGatewayException);

      expect(mockUpdateQb.execute).not.toHaveBeenCalled();
    });

    it('rechaza un pago ya reembolsado', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ status: 'refunded' }));

      await expect(service.refund(1)).rejects.toThrow(ConflictException);
      expect(mockCb.refund).not.toHaveBeenCalled();
    });

    it('rechaza un pago que no está completado', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ status: 'pending' }));

      await expect(service.refund(1)).rejects.toThrow(BadRequestException);
      expect(mockCb.refund).not.toHaveBeenCalled();
    });

    it('reconcilia el transaction_uuid de un pago QR y solicita su reembolso', async () => {
      const pagado = makePayment({
        status: 'completed',
        method: 'enzona_qr',
        amount: 0.02,
        enzonaTransactionId: null,
        qrCode: '07a77448a8696f4221966c11d543be4df1',
        metadata: { description: 'Orden No216', items: [{ productId: 2, quantity: 1 }] } as any,
        createdAt: new Date('2026-11-26T05:45:41.000Z'),
      });
      const reembolsado = makePayment({ status: 'refunded', method: 'enzona_qr' });
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(pagado)
        .mockResolvedValueOnce(reembolsado);
      mockCb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [{
          transaction_uuid: 'a0e2b0975b6b4b3280fefd5508879134',
          merchant_uuid: process.env.ENZONA_MERCHANT_UUID ?? '',
          merchant_op_id: '1O5YFXOyW29G',
          transaction_code: '1504',
          transaction_description: 'Orden No216',
          amount: { total: '0.02' },
        }],
        pagination: { total: 1 },
      });
      mockCb.refund.mockResolvedValueOnce({ refund_uuid: 'rf-qr-001', status: 'refunded' });

      const result = await service.refund(1);

      expect(mockCb.listarPagosEnzona).toHaveBeenCalledWith(
        expect.objectContaining({ startDate: expect.any(String), endDate: expect.any(String) }),
      );
      expect(mockPaymentRepo.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ enzonaTransactionId: 'a0e2b0975b6b4b3280fefd5508879134' }),
      );
      expect(mockCb.refund).toHaveBeenCalledWith('a0e2b0975b6b4b3280fefd5508879134');
      expect(result.refunded).toBe(true);
    });

    it('rechaza un pago QR si no puede reconciliar su transaction_uuid', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(
        makePayment({
          status: 'completed',
          method: 'enzona_qr',
          amount: 0.02,
          enzonaTransactionId: null,
          qrCode: 'qr-sin-uuid',
          metadata: { description: 'Orden No999' } as any,
        }),
      );
      mockCb.listarPagosEnzona.mockResolvedValueOnce({ payments: [], pagination: { total: 0 } });

      await expect(service.refund(1)).rejects.toThrow(ConflictException);
      expect(mockCb.refund).not.toHaveBeenCalled();
    });

    it('no reembolsa si EnZona no confirma que la transacción sea reembolsable', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ status: 'completed' }));
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1112,
        status_denom: 'Fallida',
        refunded_amount: '0.00',
        links: [{ rel: 'refund', method: 'POST', href: 'https://api.enzona.net/refund' }],
      });

      await expect(service.refund(1)).rejects.toThrow(ConflictException);
      expect(mockCb.refund).not.toHaveBeenCalled();
    });

    it('rechaza un pago de Transfermovil (no pertenece a la pasarela EnZona)', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(
        makePayment({ status: 'completed', method: 'transfermovil' }),
      );

      await expect(service.refund(1)).rejects.toThrow(ConflictException);
      expect(mockCb.refund).not.toHaveBeenCalled();
    });

    it('rechaza un pago sin enzonaTransactionId', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(
        makePayment({ status: 'completed', enzonaTransactionId: null }),
      );

      await expect(service.refund(1)).rejects.toThrow(ConflictException);
      expect(mockCb.refund).not.toHaveBeenCalled();
    });

    it('falla si el pago cambió de estado durante el reembolso (update atómico sin filas)', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ status: 'completed' }));
      mockCb.refund.mockResolvedValueOnce({ status: 'refunded' });
      mockUpdateQb.execute.mockResolvedValueOnce({ affected: 0 });

      await expect(service.refund(1)).rejects.toThrow(ConflictException);
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
    });
  });

  // ── refundManual ─────────────────────────────────────────────

  describe('refundManual', () => {
    it('registra un reembolso manual, marca el pago y publica payment.refunded', async () => {
      const pagado = makePayment({
        status: 'completed',
        method: 'enzona_qr',
        metadata: { items: [{ productId: 2, quantity: 1 }] } as any,
      });
      const reembolsado = makePayment({ status: 'refunded', method: 'enzona_qr' });
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(pagado)
        .mockResolvedValueOnce(reembolsado);

      const result = await service.refundManual(1, {
        reference: '2ZTnoCBUmYjd',
        reason: 'Devuelto en el panel de EnZona',
        actor: { userId: 7 },
      });

      expect(mockUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'refunded',
          metadata: expect.objectContaining({
            manualRefund: expect.objectContaining({ reference: '2ZTnoCBUmYjd', actor: { userId: 7 } }),
          }),
        }),
      );
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.refunded',
        expect.objectContaining({
          paymentId: 1,
          orderId: 100,
          manual: true,
          externalReference: '2ZTnoCBUmYjd',
          items: [{ productId: 2, quantity: 1 }],
        }),
      );
      expect(result.refunded).toBe(true);
      expect(mockCb.refund).not.toHaveBeenCalled();
    });

    it('exige una referencia de devolución', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ status: 'completed' }));

      await expect(service.refundManual(1, { reference: '   ' })).rejects.toThrow(BadRequestException);
      expect(mockUpdateQb.execute).not.toHaveBeenCalled();
    });

    it('rechaza un pago que no está completado', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ status: 'pending' }));

      await expect(service.refundManual(1, { reference: 'ref-1' })).rejects.toThrow(BadRequestException);
    });

    it('rechaza un pago ya reembolsado', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ status: 'refunded' }));

      await expect(service.refundManual(1, { reference: 'ref-1' })).rejects.toThrow(ConflictException);
    });

    it('falla si el pago cambió de estado (update atómico sin filas)', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ status: 'completed' }));
      mockUpdateQb.execute.mockResolvedValueOnce({ affected: 0 });

      await expect(service.refundManual(1, { reference: 'ref-1' })).rejects.toThrow(ConflictException);
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
    });
  });

  describe('crearPagoQRStatico', () => {
    beforeEach(() => {
      process.env.ENZONA_FUNDING_SOURCE_UUID = 'funding-1';
    });

    afterEach(() => {
      delete process.env.ENZONA_FUNDING_SOURCE_UUID;
    });

    it('crea el pago pendiente y devuelve el QR del comercio', async () => {
      mockCb.obtenerQRComercioEnzona.mockResolvedValue({
        qrCodeData: 'static-qr-data',
        qrImageUrl: null,
        vendorIdentityCode: 'vendor-1',
      });

      const res = await service.crearPagoQRStatico({ orderId: 77, amount: 25, currency: 'CUP' } as CrearPagoDto);

      expect(res.qrCode).toBe('static-qr-data');
      expect(res.status).toBe('pending_verification');
      expect(mockPaymentRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        method: 'enzona_qr_statico',
        status: 'pending_verification',
      }));
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.created',
        expect.objectContaining({ method: 'enzona_qr_statico' }),
      );
    });
  });

  describe('obtenerConfiguracionQRStatico', () => {
    afterEach(() => {
      delete process.env.ENZONA_FUNDING_SOURCE_UUID;
      delete process.env.ENZONA_STATIC_QR_VENDOR_ID;
    });

    it('falla con un error accionable si no hay funding source ni QR del comercio', async () => {
      delete process.env.ENZONA_FUNDING_SOURCE_UUID;
      delete process.env.ENZONA_STATIC_QR_VENDOR_ID;

      await expect(service.obtenerConfiguracionQRStatico()).rejects.toThrow(ServiceUnavailableException);
      await expect(service.obtenerConfiguracionQRStatico()).rejects.toThrow(/ENZONA_STATIC_QR_VENDOR_ID/);
      expect(mockCb.obtenerQRComercioEnzona).not.toHaveBeenCalled();
    });

    it('sirve el QR impreso del comercio sin llamar a EnZona si falta el funding source', async () => {
      delete process.env.ENZONA_FUNDING_SOURCE_UUID;
      process.env.ENZONA_STATIC_QR_VENDOR_ID = '0424b00fca6c7a4d9e8bfe572490393c48';

      const config = await service.obtenerConfiguracionQRStatico();

      expect(config).toEqual({
        qrCodeData: '0424b00fca6c7a4d9e8bfe572490393c48',
        qrImageUrl: null,
        vendorIdentityCode: '0424b00fca6c7a4d9e8bfe572490393c48',
      });
      expect(mockCb.obtenerQRComercioEnzona).not.toHaveBeenCalled();
    });

    it('propaga el detalle original del circuit breaker', async () => {
      process.env.ENZONA_FUNDING_SOURCE_UUID = 'funding-1';
      mockCb.obtenerQRComercioEnzona.mockResolvedValueOnce({
        error: true,
        detalle: 'Fallo al obtener el QR estático del comercio con EnZona (HTTP 404)',
      });

      await expect(service.obtenerConfiguracionQRStatico()).rejects.toThrow(/HTTP 404/);
    });

    it('normaliza y cachea el QR del comercio', async () => {
      process.env.ENZONA_FUNDING_SOURCE_UUID = 'funding-1';
      mockCb.obtenerQRComercioEnzona.mockResolvedValueOnce({
        qr_code: 'static-qr',
        qr_image_url: 'https://enzona.test/qr.png',
        vendor_identity_code: 'vendor-1',
      });

      const config = await service.obtenerConfiguracionQRStatico();

      expect(config).toEqual({
        qrCodeData: 'static-qr',
        qrImageUrl: 'https://enzona.test/qr.png',
        vendorIdentityCode: 'vendor-1',
      });
      expect(mockRedisService.set).toHaveBeenCalledWith(
        'enzona:qr:statico:config',
        JSON.stringify(config),
        86400,
      );
    });
  });

  describe('webhook del QR estático', () => {
    const dtoStatico = (): WebhookPagoDto => ({
      transactionId: 'tx-static-1',
      status: 'completed',
      amount: 25,
      rawPayload: {
        transaction_id: 'tx-static-1',
        status: 'completed',
        amount: 25,
        currency: 'CUP',
        vendor_identity_code: 'vendor-1',
      },
    });

    it('manda a la bandeja si hay varios candidatos con el mismo monto', async () => {
      mockPaymentRepo.find.mockResolvedValue([
        makePayment({ id: 1, orderId: 1, method: 'enzona_qr_statico', status: 'pending_verification', amount: 25 }),
        makePayment({ id: 2, orderId: 2, method: 'enzona_qr_statico', status: 'pending_verification', amount: 25 }),
      ]);

      const res = await service.procesarWebhook(dtoStatico(), 'sha256=firma');

      expect(res).toEqual({ received: true });
      expect(mockStaticQrService.registrarRecibido).toHaveBeenCalledWith(
        expect.objectContaining({ transactionId: 'tx-static-1' }),
      );
      expect(mockOutbox.guardar).not.toHaveBeenCalledWith('payment.completed', expect.anything());
    });

    it('asocia, verifica y completa cuando hay un único candidato', async () => {
      mockPaymentRepo.find.mockResolvedValue([
        makePayment({ id: 9, orderId: 42, method: 'enzona_qr_statico', status: 'pending_verification', amount: 25 }),
      ]);
      mockCb.consultarEstadoEnzona.mockResolvedValue({ status_code: 1111, status: 'completed' });

      const res = await service.procesarWebhook(dtoStatico(), 'sha256=firma');

      expect(res).toEqual({ received: true });
      expect(mockStaticQrService.registrarRecibido).toHaveBeenCalledWith(
        expect.objectContaining({ transactionId: 'tx-static-1', status: 'assigned', orderId: 42 }),
      );
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({ orderId: 42 }),
      );
    });
  });
});
