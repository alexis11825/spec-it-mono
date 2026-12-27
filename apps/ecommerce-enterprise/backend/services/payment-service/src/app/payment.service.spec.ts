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
  let verificationService: PaymentVerificationService;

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
    verificationService = module.get<PaymentVerificationService>(PaymentVerificationService);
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

    it('no re-verifica si el throttle de Redis está activo', async () => {
      const pago = makePayment({ status: 'pending' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockRedisService.setNx.mockResolvedValueOnce(false);
      const verificar = jest.spyOn(verificationService, 'verificarEstado');

      const result = await service.obtenerPorOrden(100);

      expect(result).toBe(pago);
      expect(verificar).not.toHaveBeenCalled();
      verificar.mockRestore();
    });

    it('aplica el nuevo estado cuando la verificación bajo demanda lo cambia', async () => {
      const pago = makePayment({ status: 'pending' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      const verificar = jest.spyOn(verificationService, 'verificarEstado').mockResolvedValueOnce('completed');
      const finalizar = jest.spyOn(verificationService, 'finalizar').mockResolvedValueOnce({
        newStatus: 'completed',
        transitionApplied: true,
      } as any);

      const result = await service.obtenerPorOrden(100);

      expect(result?.status).toBe('completed');
      expect(finalizar).toHaveBeenCalledWith(
        pago,
        'completed',
        expect.objectContaining({ source: 'on_demand_verification' }),
      );
      verificar.mockRestore();
      finalizar.mockRestore();
    });

    it('recarga el pago si otra instancia ya aplicó la transición', async () => {
      const pago = makePayment({ status: 'pending' });
      const recargado = makePayment({ status: 'completed' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago).mockResolvedValueOnce(recargado);
      const verificar = jest.spyOn(verificationService, 'verificarEstado').mockResolvedValueOnce('completed');
      const finalizar = jest.spyOn(verificationService, 'finalizar').mockResolvedValueOnce({
        newStatus: 'completed',
        transitionApplied: false,
      } as any);

      const result = await service.obtenerPorOrden(100);

      expect(result).toBe(recargado);
      expect(mockPaymentRepo.findOneBy).toHaveBeenCalledTimes(2);
      verificar.mockRestore();
      finalizar.mockRestore();
    });

    it('tolera errores de verificación bajo demanda', async () => {
      const pago = makePayment({ status: 'pending' });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      const verificar = jest
        .spyOn(verificationService, 'verificarEstado')
        .mockRejectedValueOnce(new Error('timeout'));

      const result = await service.obtenerPorOrden(100);

      expect(result).toBe(pago);
      verificar.mockRestore();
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

    it('rechaza un webhook del QR estático sin transaction_id', async () => {
      const res = await service.procesarWebhook(
        {
          transactionId: '',
          status: 'completed',
          rawPayload: { vendor_identity_code: 'vendor-1' },
        } as WebhookPagoDto,
        'sha256=firma',
      );

      expect(res).toEqual({ received: true });
      expect(mockPollingService.registrarWebhookEvent).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'failed' }),
      );
      expect(mockStaticQrService.registrarRecibido).not.toHaveBeenCalled();
    });

    it('envía a la bandeja si no hay candidato único', async () => {
      mockPaymentRepo.find.mockResolvedValue([]);

      const res = await service.procesarWebhook(dtoStatico(), 'sha256=firma');

      expect(res).toEqual({ received: true });
      expect(mockStaticQrService.registrarRecibido).toHaveBeenCalledWith(
        expect.objectContaining({ transactionId: 'tx-static-1', currency: 'CUP' }),
      );
    });

    it('registra en bandeja si otro proceso reclamó el pago (affected 0)', async () => {
      mockPaymentRepo.find.mockResolvedValue([
        makePayment({
          id: 9,
          orderId: 42,
          method: 'enzona_qr_statico',
          status: 'pending_verification',
          amount: 25,
          currency: 'CUP',
        }),
      ]);
      mockUpdateQb.execute.mockResolvedValueOnce({ affected: 0 });

      const res = await service.procesarWebhook(dtoStatico(), 'sha256=firma');

      expect(res).toEqual({ received: true });
      expect(mockStaticQrService.registrarRecibido).toHaveBeenCalledWith(
        expect.objectContaining({ transactionId: 'tx-static-1', currency: 'CUP' }),
      );
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
    });

    it('deja el pago en pending_verification si EnZona no lo confirma al instante', async () => {
      mockPaymentRepo.find.mockResolvedValue([
        makePayment({ id: 9, orderId: 42, method: 'enzona_qr_statico', status: 'pending_verification', amount: 25 }),
      ]);
      mockCb.consultarEstadoEnzona.mockResolvedValue({ status_code: 1113 });

      const res = await service.procesarWebhook(dtoStatico(), 'sha256=firma');

      expect(res).toEqual({ received: true });
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
      expect(mockStaticQrService.registrarRecibido).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'assigned', orderId: 42 }),
      );
    });

    it('reconoce el QR estático por merchant_op_id configurado y por monto/ventana', async () => {
      process.env.ENZONA_STATIC_QR_VENDOR_ID = 'vendor-cfg';
      try {
        mockPaymentRepo.find.mockResolvedValue([]);
        const res = await service.procesarWebhook(
          {
            transactionId: 'tx-static-2',
            status: 'completed',
            amount: 'no-num',
            rawPayload: {
              transaction_id: 'tx-static-2',
              merchant_op_id: 'vendor-cfg',
              currency: 'USD',
            },
          } as unknown as WebhookPagoDto,
          'sha256=firma',
        );
        expect(res).toEqual({ received: true });
        expect(mockStaticQrService.registrarRecibido).toHaveBeenCalledWith(
          expect.objectContaining({ currency: 'USD', merchantOpId: 'vendor-cfg' }),
        );
      } finally {
        delete process.env.ENZONA_STATIC_QR_VENDOR_ID;
      }
    });

    it('respeta la ventana configurada o inválida y descarta montos no coincidentes', async () => {
      process.env.ENZONA_STATIC_QR_WINDOW_MINUTES = '0';
      try {
        mockPaymentRepo.find.mockResolvedValue([
          makePayment({ amount: 25, currency: 'MLC' }),
          makePayment({ amount: 30, currency: 'CUP' }),
        ]);
        const res = await service.procesarWebhook(
          {
            transactionId: 'tx-static-3',
            status: 'completed',
            amount: 25,
            rawPayload: { vendor_identity_code: 'v', currency: 'CUP' },
          } as WebhookPagoDto,
          'sha256=firma',
        );
        expect(res).toEqual({ received: true });
        expect(mockPaymentRepo.find).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({ method: 'enzona_qr_statico' }),
          }),
        );
      } finally {
        delete process.env.ENZONA_STATIC_QR_WINDOW_MINUTES;
      }
    });
  });

  describe('resolución de IDs Odoo y caché (privado)', () => {
    it('getResolvedId devuelve null sin caché y número con caché', async () => {
      mockRedisService.get.mockResolvedValueOnce(null);
      await expect((service as any).getResolvedId('k')).resolves.toBeNull();
      mockRedisService.get.mockResolvedValueOnce('42');
      await expect((service as any).getResolvedId('k')).resolves.toBe(42);
    });

    it('resolveOdooId usa la caché si existe', async () => {
      mockRedisService.get.mockResolvedValueOnce('55');
      await expect((service as any).resolveOdooId('k', 'res.currency', 'ODOO_CURRENCY_ID')).resolves.toBe(55);
      expect(mockCb.buscarRegistrosOdoo).not.toHaveBeenCalled();
    });

    it('resolveOdooId valida el ID configurado y lo cachea', async () => {
      mockCb.buscarRegistrosOdoo.mockResolvedValueOnce([{ id: 9 }]);
      await expect((service as any).resolveOdooId('k', 'res.currency', 'ODOO_CURRENCY_ID')).resolves.toBe(9);
      expect(mockRedisService.set).toHaveBeenCalledWith('odoo:resolved:k', '9', 3600);
    });

    it('resolveOdooId busca alternativa si el configurado falla o no existe', async () => {
      mockCb.buscarRegistrosOdoo
        .mockRejectedValueOnce(new Error('odoo'))
        .mockResolvedValueOnce([{ id: 12 }]);
      await expect((service as any).resolveOdooId('k', 'm', 'KEY', [['active', '=', true]])).resolves.toBe(12);

      mockCb.buscarRegistrosOdoo.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 13 }]);
      await expect((service as any).resolveOdooId('k2', 'm', 'KEY', [['active', '=', true]])).resolves.toBe(13);
    });

    it('resolveOdooId cae al valor configurado si fallback falla o no hay registros', async () => {
      mockCb.buscarRegistrosOdoo.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('odoo'));
      await expect((service as any).resolveOdooId('k', 'm', 'KEY')).resolves.toBe(1);
      expect(mockRedisService.set).toHaveBeenCalledWith('odoo:resolved:k', '1', 3600);
    });

    it('invalidateResolvedIds borra claves y tolera Redis caído', async () => {
      mockRedisService.keys.mockResolvedValueOnce(['odoo:resolved:a', 'odoo:resolved:b']);
      await (service as any).invalidateResolvedIds();
      expect(mockRedisService.del).toHaveBeenCalledWith('odoo:resolved:a', 'odoo:resolved:b');

      mockRedisService.keys.mockRejectedValueOnce(new Error('redis down'));
      await expect((service as any).invalidateResolvedIds()).resolves.toBeUndefined();
    });
  });

  describe('crearPago — ramas de payload y errores', () => {
    const dtoBase = (overrides: Partial<CrearPagoDto> = {}): CrearPagoDto =>
      ({ orderId: 100, amount: 250, ...overrides }) as CrearPagoDto;

    afterEach(() => {
      delete process.env.ENZONA_TERMINAL_ID;
      delete process.env.TRANSFERMOVIL_MERCHANT_UUID;
      delete process.env.ENZONA_MERCHANT_UUID;
    });

    it('genera payload sin items, con moneda MLC→USD, descuento y terminal por env', async () => {
      process.env.ENZONA_TERMINAL_ID = '999';
      mockCb.crearPagoEnzona.mockResolvedValueOnce({ status_code: 1113, transaction_uuid: 'tx-sin-items' });

      await service.crearPago(
        dtoBase({ currency: 'MLC', discountAmount: 2, items: undefined, return_url: undefined, cancel_url: undefined }),
      );

      const payload = mockCb.crearPagoEnzona.mock.calls[0][0];
      expect(payload.currency).toBe('USD');
      expect(payload.description).toBe('Pago orden 100');
      expect(payload.return_url).toBe('');
      expect(payload.cancel_url).toBe('');
      expect(payload.terminal_id).toBe(999);
      expect(payload.amount.details.discount).toBe('2.00');
      expect(payload.items).toEqual([
        expect.objectContaining({
          name: 'Orden 100',
          description: 'Pago correspondiente a la orden 100',
          quantity: 1,
          tax: '0.01',
        }),
      ]);
    });

    it('sanea nombres/descripciones de items y usa escala 1 si el subtotal es 0', async () => {
      mockCb.crearPagoEnzona.mockResolvedValueOnce({ status_code: 1113, transaction_uuid: 'tx-items' });

      await service.crearPago(
        dtoBase({
          items: [{ productId: 5, quantity: 2, price: 0, description: 'Prod-#1' } as any],
        }),
      );

      const payload = mockCb.crearPagoEnzona.mock.calls[0][0];
      expect(payload.items[0]).toMatchObject({
        name: 'Producto 5',
        description: 'Prod No.1',
        quantity: 2,
        price: '0.00',
      });
    });

    it('rechaza con 409 un pago vivo en vuelo sin destino de cobro', async () => {
      mockPaymentRepo.findOne.mockResolvedValueOnce(
        makePayment({ id: 5, status: 'pending', redirectUrl: null, qrCode: null }),
      );
      await expect(service.crearPago(dtoBase())).rejects.toThrow(ConflictException);
    });

    it('reutiliza un pago vivo completado con qrImageUrl aunque el monto difiera', async () => {
      mockPaymentRepo.findOne.mockResolvedValueOnce(
        makePayment({
          id: 6,
          status: 'completed',
          amount: 999,
          metadata: { qrImageUrl: 'https://img' },
        }),
      );

      const resultado = await service.crearPago(dtoBase({ amount: 250 }));

      expect(resultado).toMatchObject({
        paymentId: 6,
        status: 'completed',
        idempotent: true,
        qrImageUrl: 'https://img',
      });
    });

    it('devuelve el pago vivo si choca con el índice único de orden (23505 sin clave)', async () => {
      const vivo = makePayment({ id: 88, orderId: 100, status: 'pending', idempotencyKey: null });
      mockPaymentRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(vivo);
      mockPaymentRepo.save.mockRejectedValueOnce({ code: '23505' });

      const resultado = await service.crearPago(dtoBase());

      expect(resultado).toMatchObject({ paymentId: 88, idempotent: true });
    });

    it('relanza 23505 si no hay pago vivo que reutilizar', async () => {
      mockPaymentRepo.save.mockRejectedValueOnce({ code: '23505' });
      await expect(service.crearPago(dtoBase())).rejects.toThrow(InternalServerErrorException);
    });

    it('rechaza con 409 si la clave duplicada en carrera no tiene destino de cobro', async () => {
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(makePayment({ id: 77, idempotencyKey: 'k', redirectUrl: null, qrCode: null }));
      mockPaymentRepo.save.mockRejectedValueOnce({ code: '23505' });

      await expect(service.crearPago(dtoBase({ idempotencyKey: 'k' }))).rejects.toThrow(
        ConflictException,
      );
    });

    it('retorna failed si el circuit breaker devuelve error sin mensaje', async () => {
      mockCb.crearPagoEnzona.mockResolvedValueOnce({ error: true });
      const resultado = await service.crearPago(dtoBase());
      expect(resultado).toMatchObject({ status: 'failed', error: true, message: 'EnZona no disponible' });
    });

    it('publica payment.completed de inmediato si EnZona acepta en la creación', async () => {
      mockCb.crearPagoEnzona.mockResolvedValueOnce({
        status_code: 1111,
        transaction_uuid: 'tx-ok',
      });
      const resultado = await service.crearPago(dtoBase());
      expect(resultado.status).toBe('completed');
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({ orderId: 100, transactionId: 'tx-ok', source: 'creacion_pago' }),
      );
    });

    it('tolera un error posterior a la aceptación de EnZona y lo registra', async () => {
      mockOutbox.guardar.mockRejectedValueOnce(new Error('outbox caído'));
      await expect(service.crearPago(dtoBase())).rejects.toThrow(InternalServerErrorException);
    });

    it('registra error desconocido si la pasarela lanza algo que no es Error', async () => {
      mockCb.crearPagoEnzona.mockRejectedValueOnce('boom');
      await expect(service.crearPago(dtoBase())).rejects.toThrow(InternalServerErrorException);
      expect(mockPaymentRepo.update).toHaveBeenCalledWith(
        expect.any(Number),
        expect.objectContaining({
          metadata: expect.objectContaining({
            creation: expect.objectContaining({
              motivo: 'Error desconocido al crear el pago',
            }),
          }),
        }),
      );
    });

    it('invalida los IDs de Odoo si falla la creación del payment.transaction', async () => {
      mockCb.crearRegistroOdoo.mockResolvedValueOnce(null);
      mockRedisService.keys.mockResolvedValueOnce(['odoo:resolved:currency_id']);
      await service.crearPago(dtoBase());
      expect(mockRedisService.del).toHaveBeenCalledWith('odoo:resolved:currency_id');
    });
  });

  describe('extraerPagosDeListado / resolverTransactionUuidQR / helpers', () => {
    it('extrae listas de pagos en distintos formatos y descarta respuestas inválidas', () => {
      expect(verificationService.extraerPagosDeListado(null)).toEqual([]);
      expect(verificationService.extraerPagosDeListado({ payments: [{ id: 1 }] })).toEqual([{ id: 1 }]);
      expect(verificationService.extraerPagosDeListado({ data: [{ id: 2 }] })).toEqual([{ id: 2 }]);
      expect(verificationService.extraerPagosDeListado({ items: [{ id: 3 }] })).toEqual([{ id: 3 }]);
      expect(verificationService.extraerPagosDeListado({ results: [{ id: 4 }] })).toEqual([{ id: 4 }]);
      expect(verificationService.extraerPagosDeListado({ payments: 'no' })).toEqual([]);
    });

    it('rechaza una fecha de creación inválida al reconciliar QR', async () => {
      const pago = makePayment({
        method: 'enzona_qr',
        status: 'completed',
        enzonaTransactionId: null,
        createdAt: new Date('fecha-invalida'),
        metadata: { description: 'Orden 1' },
      });
      await expect((verificationService as any).resolverTransactionUuidQR(pago)).resolves.toBeNull();
      expect(mockCb.listarPagosEnzona).not.toHaveBeenCalled();
    });

    it('reconcilia por descripción exacta, contenida, por orderId o por único candidato', async () => {
      const crearPago = (metadata: any) =>
        makePayment({
          method: 'enzona_qr',
          status: 'completed',
          amount: 25,
          orderId: 100,
          enzonaTransactionId: null,
          createdAt: new Date('2026-11-26T05:00:00.000Z'),
          metadata,
        });
      const candidatoBase = {
        transaction_uuid: 'uuid-1',
        transaction_code: '1504',
        transaction_description: 'Orden No216',
        amount: { total: '25' },
        merchant_op_id: 'op-1',
      };

      mockCb.listarPagosEnzona.mockResolvedValueOnce({ payments: [candidatoBase] });
      await expect(
        (verificationService as any).resolverTransactionUuidQR(crearPago({ description: 'Orden No216' })),
      ).resolves.toBe('uuid-1');

      mockCb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [candidatoBase, { transaction_uuid: 'uuid-2', transaction_code: '1505', amount: { total: '25' } }],
      });
      await expect(
        (verificationService as any).resolverTransactionUuidQR(crearPago({ description: 'Orden No216 extra' })),
      ).resolves.toBeNull();
      // Con descripción exacta contenido, el primer candidato no coincide; probamos coincidencia contiene:
      mockCb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [{ ...candidatoBase, transaction_description: 'Venta Orden No216 extra' }],
      });
      await expect(
        (verificationService as any).resolverTransactionUuidQR(crearPago({ description: 'Orden No216' })),
      ).resolves.toBe('uuid-1');

      mockCb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [{ ...candidatoBase, transaction_description: 'Pago de la orden 100 confirmado' }],
      });
      await expect(
        (verificationService as any).resolverTransactionUuidQR(crearPago(null)),
      ).resolves.toBe('uuid-1');

      mockCb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [{ ...candidatoBase, transaction_description: 'Sin coincidencia' }],
      });
      await expect(
        (verificationService as any).resolverTransactionUuidQR(crearPago({ description: 'otra' })),
      ).resolves.toBe('uuid-1');
    });

    it('devuelve null al reconciliar QR si hay varios candidatos y ninguno coincide', async () => {
      const pago = makePayment({
        method: 'enzona_qr',
        status: 'completed',
        amount: 25,
        orderId: 100,
        enzonaTransactionId: null,
        createdAt: new Date('2026-11-26T05:00:00.000Z'),
        metadata: { description: 'sin coincidencia' },
      });
      mockCb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [
          { transaction_uuid: 'a', transaction_code: '1504', transaction_description: 'alpha', amount: { total: '25' } },
          { transaction_uuid: 'b', transaction_code: '1505', transaction_description: 'beta', amount: { total: '25' } },
          { transaction_uuid: '', transaction_code: '1504', transaction_description: 'x', amount: { total: '25' } },
          { transaction_uuid: 'c', transaction_code: '9999', amount: { total: '25' } },
          { transaction_uuid: 'd', transaction_code: '1504', amount: { total: 'abc' } },
          { transaction_uuid: 'e', transaction_code: '1504', amount: { total: '99' } },
        ],
      });

      await expect((verificationService as any).resolverTransactionUuidQR(pago)).resolves.toBeNull();
    });

    it('extraerItemsDePago soporta metadata.items, payload.items y valores inválidos', () => {
      const p = service as any;
      expect(p.extraerItemsDePago(makePayment({ metadata: null }))).toBeUndefined();
      expect(p.extraerItemsDePago(makePayment({ metadata: { items: [{ a: 1 }] } }))).toEqual([{ a: 1 }]);
      expect(p.extraerItemsDePago(makePayment({ metadata: { payload: { items: [{ b: 2 }] } } }))).toEqual([{ b: 2 }]);
      expect(p.extraerItemsDePago(makePayment({ metadata: { items: 'no-array' } }))).toBeUndefined();
    });

    it('obtenerPorId lanza 404 si no existe y obtenerTodos lista hasta 500', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.obtenerPorId(99)).rejects.toThrow(NotFoundException);

      mockPaymentRepo.find.mockResolvedValueOnce([makePayment()]);
      await expect(service.obtenerTodos()).resolves.toHaveLength(1);
      expect(mockPaymentRepo.find).toHaveBeenCalledWith({ order: { createdAt: 'DESC' }, take: 500 });
    });
  });

  describe('validarPagoReembolsableEnzona y cancelarTransaccionOdoo (privado)', () => {
    afterEach(() => {
      delete process.env.ENZONA_MERCHANT_UUID;
    });

    it('falla si EnZona no devuelve el detalle', async () => {
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce(null);
      await expect(
        (service as any).validarPagoReembolsableEnzona('tx', makePayment({ status: 'completed' })),
      ).rejects.toThrow(BadGatewayException);
    });

    it('rechaza comercio distinto y acepta coincidente o sin links', async () => {
      process.env.ENZONA_MERCHANT_UUID = 'M1';
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        merchant_uuid: 'M2',
        status_code: 1111,
        links: [],
      });
      await expect(
        (service as any).validarPagoReembolsableEnzona('tx', makePayment({ status: 'completed' })),
      ).rejects.toThrow(ConflictException);

      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        merchant_uuid: 'M1',
        status_code: 1116,
        links: [],
      });
      await expect(
        (service as any).validarPagoReembolsableEnzona('tx', makePayment({ status: 'completed' })),
      ).resolves.toBeUndefined();
    });

    it('rechaza estados no numéricos, ya reembolsados y links sin refund', async () => {
      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 'abc', links: [] });
      await expect(
        (service as any).validarPagoReembolsableEnzona('tx', makePayment({ status: 'completed' })),
      ).rejects.toThrow(/desconocido/);

      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1111,
        refunded_amount: '250',
        links: [],
      });
      await expect(
        (service as any).validarPagoReembolsableEnzona('tx', makePayment({ status: 'completed', amount: 250 })),
      ).rejects.toThrow(/ya registra/);

      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1111,
        links: [{ rel: 'confirm' }],
      });
      await expect(
        (service as any).validarPagoReembolsableEnzona('tx', makePayment({ status: 'completed' })),
      ).rejects.toThrow(/no expone/);

      mockCb.consultarEstadoEnzona.mockResolvedValueOnce({
        status_code: 1111,
        refunded_amount: 'no-num',
        links: 'no-array',
      });
      await expect(
        (service as any).validarPagoReembolsableEnzona('tx', makePayment({ status: 'completed' })),
      ).resolves.toBeUndefined();
    });

    it('cancelarTransaccionOdoo usa metadata, búsqueda fallback y tolera errores', async () => {
      const p = service as any;

      await p.cancelarTransaccionOdoo(makePayment({ metadata: { odooTransactionId: 55 } }));
      expect(mockCb.actualizarRegistroOdoo).toHaveBeenCalledWith('payment.transaction', 55, { state: 'cancel' });

      await p.cancelarTransaccionOdoo(makePayment({ metadata: { odoo_transaction_id: '66' } }));
      expect(mockCb.actualizarRegistroOdoo).toHaveBeenCalledWith('payment.transaction', 66, { state: 'cancel' });

      mockCb.buscarRegistrosOdoo.mockResolvedValueOnce([{ id: 77 }]);
      await p.cancelarTransaccionOdoo(makePayment({ metadata: null }));
      expect(mockCb.actualizarRegistroOdoo).toHaveBeenCalledWith('payment.transaction', 77, { state: 'cancel' });

      mockCb.actualizarRegistroOdoo.mockClear();
      mockCb.buscarRegistrosOdoo.mockResolvedValueOnce([]);
      await p.cancelarTransaccionOdoo(makePayment({ metadata: null }));
      expect(mockCb.actualizarRegistroOdoo).not.toHaveBeenCalled();

      mockCb.buscarRegistrosOdoo.mockRejectedValueOnce(new Error('odoo caído'));
      await expect(p.cancelarTransaccionOdoo(makePayment({ metadata: null }))).resolves.toBeUndefined();
    });
  });

  describe('refund — ramas adicionales', () => {
    beforeEach(() => {
      mockCb.consultarEstadoEnzona.mockResolvedValue({
        status_code: 1111,
        refunded_amount: '0',
        links: [{ rel: 'refund' }],
      });
    });

    it('lanza 404 si el pago no existe', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.refund(99)).rejects.toThrow(NotFoundException);
    });

    it('usa message o valor por defecto si EnZona rechaza sin mensaje y acepta reason vacío', async () => {
      mockPaymentRepo.findOneBy.mockReset();
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(makePayment({ status: 'completed' }))
        .mockResolvedValueOnce(makePayment({ status: 'completed' }));
      mockCb.refund.mockResolvedValueOnce({ error: true, message: 'rechazado' });
      await expect(service.refund(1, { reason: '  ' })).rejects.toThrow(/rechazado/);

      mockPaymentRepo.findOneBy.mockReset();
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(makePayment({ status: 'completed' }))
        .mockResolvedValueOnce(makePayment({ status: 'refunded' }));
      mockCb.refund.mockResolvedValueOnce({ error: true });
      await expect(service.refund(1)).rejects.toThrow(/servicio no disponible/);

      mockPaymentRepo.findOneBy.mockReset();
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(makePayment({ status: 'completed' }))
        .mockResolvedValueOnce(makePayment({ status: 'refunded' }));
      mockCb.refund.mockResolvedValueOnce({ status: 'refunded' });
      await expect(service.refund(1, { reason: 'motivo' })).resolves.toMatchObject({ refunded: true });
    });

    it('propaga BadGateway si EnZona lanza un error que no es Error', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ status: 'completed' }));
      mockCb.refund.mockRejectedValueOnce('timeout texto');
      await expect(service.refund(1)).rejects.toThrow(BadGatewayException);
    });

    it('rechaza un pago con método sin transactionId y que no es QR', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(
        makePayment({ status: 'completed', method: 'enzona_redirect', enzonaTransactionId: null }),
      );
      await expect(service.refund(1)).rejects.toThrow(ConflictException);
    });
  });

  describe('crearPagoQR — ramas adicionales', () => {
    const dtoQR = (overrides: Partial<CrearPagoDto> = {}): CrearPagoDto =>
      ({ orderId: 200, amount: 80, method: 'enzona_qr', ...overrides }) as CrearPagoDto;

    it('publica payment.completed si EnZona acepta el QR al crearlo', async () => {
      mockCb.crearPagoQREnzona.mockResolvedValueOnce({
        qr_code: 'qr-ok',
        transaction_uuid: 'u-ok',
        status_code: 1111,
      });
      const resultado = await service.crearPagoQR(dtoQR());
      expect(resultado.status).toBe('completed');
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({ orderId: 200, source: 'creacion_pago_qr' }),
      );
    });

    it('elige la referencia de transacción en el orden transaction_id, uuid, id, qr_id o ninguna', async () => {
      const casos: Array<[Record<string, unknown>, string | null]> = [
        [{ qr_code: 'qr', qr_id: 'qr-id-1' }, 'qr-id-1'],
        [{ qr_code_url: 'qr-url', id: 55 }, '55'],
        [{ qr_code: 'qr', transaction_uuid: 'u-2' }, 'u-2'],
        [{ qr_code: 'qr' }, null],
      ];
      for (const [respuesta, esperado] of casos) {
        mockCb.crearPagoQREnzona.mockResolvedValueOnce({ ...respuesta, status_code: 1113 });
        const resultado = await service.crearPagoQR(dtoQR());
        expect(resultado.enzonaTransactionId).toBe(esperado);
        expect(resultado.status).toBe('pending');
      }
    });

    it('retorna failed si el circuit breaker QR da error sin mensaje', async () => {
      mockCb.crearPagoQREnzona.mockResolvedValueOnce({ error: true });
      const resultado = await service.crearPagoQR(dtoQR());
      expect(resultado).toMatchObject({ status: 'failed', error: true, message: 'EnZona QR no disponible' });
    });

    it('registra payment.failed y retorna failed si EnZona rechaza el QR con 1112', async () => {
      mockCb.crearPagoQREnzona.mockResolvedValueOnce({
        qr_code: 'qr',
        status_code: 1112,
        status_denom: 'Fallido',
      });
      const resultado = await service.crearPagoQR(dtoQR());
      expect(resultado).toMatchObject({ status: 'failed', error: true });
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.failed',
        expect.objectContaining({ orderId: 200 }),
      );
    });

    it('devuelve el pago QR existente si la race 23505 encuentra uno con qrCode', async () => {
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(makePayment({ id: 44, qrCode: 'qr-race', idempotencyKey: 'kqr' }));
      mockPaymentRepo.save.mockRejectedValueOnce({ code: '23505' });
      const resultado = await service.crearPagoQR(dtoQR({ idempotencyKey: 'kqr' }));
      expect(resultado).toMatchObject({ paymentId: 44, qrCode: 'qr-race', idempotent: true });
    });

    it('rechaza con 409 una race QR sin qrCode ni redirect', async () => {
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(makePayment({ id: 45, qrCode: null, redirectUrl: null, idempotencyKey: 'kqr2' }));
      mockPaymentRepo.save.mockRejectedValueOnce({ code: '23505' });
      await expect(service.crearPagoQR(dtoQR({ idempotencyKey: 'kqr2' }))).rejects.toThrow(
        ConflictException,
      );
    });

    it('tolera fallo posterior a la aceptación del QR y error no-Error', async () => {
      mockOutbox.guardar.mockRejectedValueOnce(new Error('outbox'));
      await expect(service.crearPagoQR(dtoQR())).rejects.toThrow(InternalServerErrorException);

      mockCb.crearPagoQREnzona.mockRejectedValueOnce('boom');
      await expect(service.crearPagoQR(dtoQR())).rejects.toThrow(InternalServerErrorException);
    });

    it('invalida IDs Odoo si falla la creación del payment.transaction del QR', async () => {
      mockCb.crearRegistroOdoo.mockResolvedValueOnce(undefined);
      mockRedisService.keys.mockResolvedValueOnce(['odoo:resolved:currency_id']);
      await service.crearPagoQR(dtoQR());
      expect(mockRedisService.del).toHaveBeenCalled();
    });
  });

  describe('crearPagoTransfermovil — ramas adicionales', () => {
    const dtoTM = (overrides: Partial<CrearPagoDto> = {}): CrearPagoDto =>
      ({ orderId: 300, amount: 500, method: 'transfermovil', ...overrides }) as CrearPagoDto;

    afterEach(() => {
      delete process.env.TRANSFERMOVIL_MERCHANT_UUID;
      delete process.env.ENZONA_MERCHANT_UUID;
      delete process.env.TRANSFERMOVIL_TERMINAL_ID;
    });

    it('normaliza MLC→USD, agrega merchant_uuid y toma items de metadata', async () => {
      process.env.TRANSFERMOVIL_MERCHANT_UUID = 'TM-M';
      process.env.TRANSFERMOVIL_TERMINAL_ID = '777';
      const resultado = await service.crearPagoTransfermovil(
        dtoTM({
          currency: 'MLC',
          senderPhone: '55512345',
          metadata: { items: [{ productId: 1, quantity: 2, price: 250 }] },
        }),
      );

      const payload = mockCb.crearPagoTransfermovil.mock.calls[0][0];
      expect(payload).toMatchObject({
        currency: 'USD',
        merchant_uuid: 'TM-M',
        terminal_id: '777',
      });
      expect(mockPaymentRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          senderPhone: '55512345',
          metadata: expect.objectContaining({ items: [{ productId: 1, quantity: 2, price: 250 }] }),
        }),
      );
      expect(resultado.status).toBe('pending');
    });

    it('usa ENZONA_MERCHANT_UUID como fallback y omite merchant_uuid si no hay env', async () => {
      process.env.ENZONA_MERCHANT_UUID = 'ENZ-M';
      await service.crearPagoTransfermovil(dtoTM());
      expect(mockCb.crearPagoTransfermovil.mock.calls[0][0].merchant_uuid).toBe('ENZ-M');

      delete process.env.ENZONA_MERCHANT_UUID;
      mockCb.crearPagoTransfermovil.mockResolvedValueOnce({
        status: 'pending',
        links: [{ rel: 'confirm', href: 'https://tm/pay', method: 'REDIRECT' }],
      });
      await service.crearPagoTransfermovil(dtoTM({ currency: undefined }));
      const payload = mockCb.crearPagoTransfermovil.mock.calls[1][0];
      expect(payload.currency).toBe('CUP');
      expect(payload).not.toHaveProperty('merchant_uuid');
      expect(mockPaymentRepo.update).toHaveBeenLastCalledWith(
        expect.any(Number),
        expect.objectContaining({ redirectUrl: 'https://tm/pay' }),
      );
    });

    it('retorna failed si el circuit breaker TM devuelve error sin mensaje', async () => {
      mockCb.crearPagoTransfermovil.mockResolvedValueOnce({ error: true });
      const resultado = await service.crearPagoTransfermovil(dtoTM());
      expect(resultado).toMatchObject({ status: 'failed', error: true, message: 'Transfermovil no disponible' });
    });

    it('acepta respuesta TM sin links ni transaction_uuid', async () => {
      mockCb.crearPagoTransfermovil.mockResolvedValueOnce({});
      const resultado = await service.crearPagoTransfermovil(dtoTM());
      expect(resultado).toMatchObject({ enzonaTransactionId: null, redirectUrl: null, status: 'pending' });
    });

    it('devuelve idempotent si la race 23505 encuentra pago TM con redirectUrl o rechaza si no', async () => {
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(makePayment({ id: 61, redirectUrl: 'https://ok', idempotencyKey: 'ktm' }));
      mockPaymentRepo.save.mockRejectedValueOnce({ code: '23505' });
      await expect(service.crearPagoTransfermovil(dtoTM({ idempotencyKey: 'ktm' }))).resolves.toMatchObject({
        paymentId: 61,
        idempotent: true,
      });

      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(makePayment({ id: 62, redirectUrl: null, qrCode: null, idempotencyKey: 'ktm2' }));
      mockPaymentRepo.save.mockRejectedValueOnce({ code: '23505' });
      await expect(service.crearPagoTransfermovil(dtoTM({ idempotencyKey: 'ktm2' }))).rejects.toThrow(
        ConflictException,
      );
    });

    it('tolera fallos posteriores a la aceptación TM y errores no-Error', async () => {
      mockOutbox.guardar.mockRejectedValueOnce(new Error('outbox'));
      await expect(service.crearPagoTransfermovil(dtoTM())).rejects.toThrow(InternalServerErrorException);

      mockCb.crearPagoTransfermovil.mockRejectedValueOnce('boom');
      await expect(service.crearPagoTransfermovil(dtoTM())).rejects.toThrow(InternalServerErrorException);
    });

    it('invalida los IDs de Odoo si falla el payment.transaction TM', async () => {
      mockCb.crearRegistroOdoo.mockResolvedValueOnce(null);
      mockRedisService.keys.mockResolvedValueOnce(['odoo:resolved:currency_id']);
      await service.crearPagoTransfermovil(dtoTM());
      expect(mockRedisService.del).toHaveBeenCalled();
    });
  });

  describe('obtenerConfiguracionQRStatico — caché y validación (ramas adicionales)', () => {
    afterEach(() => {
      delete process.env.ENZONA_FUNDING_SOURCE_UUID;
      delete process.env.ENZONA_STATIC_QR_VENDOR_ID;
    });

    it('sirve una configuración cacheada válida sin llamar a EnZona', async () => {
      mockRedisService.get.mockResolvedValueOnce(
        JSON.stringify({ qrCodeData: 'cache-qr', qrImageUrl: null, vendorIdentityCode: 'v' }),
      );
      await expect(service.obtenerConfiguracionQRStatico()).resolves.toEqual({
        qrCodeData: 'cache-qr',
        qrImageUrl: null,
        vendorIdentityCode: 'v',
      });
      expect(mockCb.obtenerQRComercioEnzona).not.toHaveBeenCalled();
    });

    it('regenera si la caché está corrupta o incompleta', async () => {
      process.env.ENZONA_STATIC_QR_VENDOR_ID = 'vendor-env';
      mockRedisService.get.mockResolvedValueOnce('{json-roto');
      await expect(service.obtenerConfiguracionQRStatico()).resolves.toMatchObject({
        qrCodeData: 'vendor-env',
      });

      mockRedisService.get.mockResolvedValueOnce(JSON.stringify({ vendorIdentityCode: 'v' }));
      await expect(service.obtenerConfiguracionQRStatico()).resolves.toMatchObject({
        qrCodeData: 'vendor-env',
      });
    });

    it('devuelve error genérico si el circuit breaker no trae detalle y falla si no hay QR', async () => {
      process.env.ENZONA_FUNDING_SOURCE_UUID = 'funding-1';
      mockCb.obtenerQRComercioEnzona.mockResolvedValueOnce({ error: true });
      await expect(service.obtenerConfiguracionQRStatico()).rejects.toThrow(/circuito abierto o respuesta inválida/);

      mockCb.obtenerQRComercioEnzona.mockResolvedValueOnce({});
      await expect(service.obtenerConfiguracionQRStatico()).rejects.toThrow(/ni el código ni la imagen/);
    });
  });

  describe('crearPagoQRStatico — ramas adicionales', () => {
    afterEach(() => {
      delete process.env.ENZONA_FUNDING_SOURCE_UUID;
      delete process.env.ENZONA_STATIC_QR_VENDOR_ID;
    });

    it('retorna el pago existente por idempotencyKey con y sin metadata', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(
        makePayment({ id: 31, qrCode: 'qr-old', metadata: { qrImageUrl: 'https://img-old' } }),
      );
      await expect(
        service.crearPagoQRStatico({ orderId: 1, amount: 10, idempotencyKey: 'ks' } as CrearPagoDto),
      ).resolves.toMatchObject({ paymentId: 31, qrCode: 'qr-old', qrImageUrl: 'https://img-old' });

      mockPaymentRepo.findOneBy.mockResolvedValueOnce(
        makePayment({ id: 32, qrCode: 'qr-old2', metadata: null }),
      );
      await expect(
        service.crearPagoQRStatico({ orderId: 1, amount: 10, idempotencyKey: 'ks2' } as CrearPagoDto),
      ).resolves.toMatchObject({ paymentId: 32, qrImageUrl: null });
    });

    it('retorna idempotent si la race 23505 encuentra un pago existente', async () => {
      process.env.ENZONA_STATIC_QR_VENDOR_ID = 'v';
      mockPaymentRepo.findOneBy
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(
          makePayment({ id: 33, qrCode: 'qr-race', metadata: { qrImageUrl: 'img' }, idempotencyKey: 'ks3' }),
        );
      mockPaymentRepo.save.mockRejectedValueOnce({ code: '23505' });

      await expect(
        service.crearPagoQRStatico({ orderId: 1, amount: 10, idempotencyKey: 'ks3' } as CrearPagoDto),
      ).resolves.toMatchObject({ paymentId: 33, qrCode: 'qr-race', qrImageUrl: 'img' });
    });

    it('propaga 503 con el detalle accionable si falta la configuración del QR estático', async () => {
      delete process.env.ENZONA_FUNDING_SOURCE_UUID;
      delete process.env.ENZONA_STATIC_QR_VENDOR_ID;

      await expect(
        service.crearPagoQRStatico({ orderId: 1, amount: 10 } as CrearPagoDto),
      ).rejects.toThrow(ServiceUnavailableException);
      await expect(
        service.crearPagoQRStatico({ orderId: 1, amount: 10 } as CrearPagoDto),
      ).rejects.toThrow(/ENZONA_STATIC_QR_VENDOR_ID/);
    });

    it('convierte errores inesperados en 500 incluyendo el detalle real', async () => {
      process.env.ENZONA_STATIC_QR_VENDOR_ID = 'v';
      mockPaymentRepo.save.mockRejectedValue(new Error('fallo de base de datos'));

      await expect(
        service.crearPagoQRStatico({ orderId: 1, amount: 10 } as CrearPagoDto),
      ).rejects.toThrow(InternalServerErrorException);
      await expect(
        service.crearPagoQRStatico({ orderId: 1, amount: 10 } as CrearPagoDto),
      ).rejects.toThrow(/fallo de base de datos/);
    });

    it('invalida IDs de Odoo si falla el payment.transaction del QR estático', async () => {
      process.env.ENZONA_STATIC_QR_VENDOR_ID = 'v';
      mockCb.crearRegistroOdoo.mockResolvedValueOnce(null);
      mockRedisService.keys.mockResolvedValueOnce(['odoo:resolved:currency_id']);
      await service.crearPagoQRStatico({ orderId: 1, amount: 10 } as CrearPagoDto);
      expect(mockRedisService.del).toHaveBeenCalled();
    });
  });

  describe('procesarWebhookTransfermovil — ramas adicionales', () => {
    const dtoTM = (overrides: Partial<WebhookPagoDto> = {}): WebhookPagoDto => ({
      transactionId: 'tm-tx-001',
      status: 'completed',
      orderId: 100,
      amount: 250,
      ...overrides,
    });

    it('ignora un webhook TM de transacción desconocida', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(null);
      const res = await service.procesarWebhookTransfermovil(dtoTM(), 'sig');
      expect(res).toEqual({ received: true });
      expect(mockPollingService.registrarWebhookEvent).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'failed' }),
      );
    });

    it('rechaza un webhook TM fuera de ventana temporal', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ method: 'transfermovil' }));
      mockPollingService.validarVentanaTemporal.mockReturnValueOnce(false);
      const res = await service.procesarWebhookTransfermovil(dtoTM(), 'sig');
      expect(res).toEqual({ received: true });
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
      expect(mockPollingService.registrarWebhookEvent).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'rejected_window' }),
      );
    });

    it('doble verificación TM marca completed/failed según merchant_op_id', async () => {
      const pago = makePayment({ method: 'transfermovil', metadata: { merchant_op_id: 'MO-1' } });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(pago);
      mockCb.consultarEstadoTransfermovil.mockResolvedValueOnce({ status_code: 1111 });

      await service.procesarWebhookTransfermovil(dtoTM({ status: 'pending' }), 'sig');
      expect(mockCb.consultarEstadoTransfermovil).toHaveBeenCalledWith('MO-1');
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'payment.completed',
        expect.objectContaining({ orderId: 100 }),
      );

      mockPaymentRepo.findOneBy.mockResolvedValueOnce(
        makePayment({ method: 'transfermovil', metadata: { payload: { merchant_op_id: 'MO-2' } } }),
      );
      mockCb.consultarEstadoTransfermovil.mockResolvedValueOnce({ status_code: 1112 });
      await service.procesarWebhookTransfermovil(dtoTM(), 'sig');
      expect(mockCb.consultarEstadoTransfermovil).toHaveBeenCalledWith('MO-2');
      expect(mockOutbox.guardar).toHaveBeenLastCalledWith(
        'payment.failed',
        expect.objectContaining({ orderId: 100 }),
      );
    });

    it('doble verificación TM usa status paid y tolera respuestas nulas/erróneas/desconocidas', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(
        makePayment({ method: 'transfermovil', metadata: { merchant_op_id: 'MO-3' } }),
      );
      mockCb.consultarEstadoTransfermovil.mockResolvedValueOnce({ status_code: 9999 });
      await service.procesarWebhookTransfermovil(dtoTM({ status: 'pending' }), 'sig');
      expect(mockOutbox.guardar).not.toHaveBeenCalled();

      mockPaymentRepo.findOneBy.mockResolvedValueOnce(
        makePayment({ method: 'transfermovil', metadata: { merchant_op_id: 'MO-4' } }),
      );
      mockCb.consultarEstadoTransfermovil.mockResolvedValueOnce(null);
      await service.procesarWebhookTransfermovil(dtoTM(), 'sig');
      expect(mockOutbox.guardar).toHaveBeenCalledWith('payment.completed', expect.anything());

      mockPaymentRepo.findOneBy.mockResolvedValueOnce(
        makePayment({ method: 'transfermovil', metadata: { merchant_op_id: 'MO-5' } }),
      );
      mockCb.consultarEstadoTransfermovil.mockRejectedValueOnce(new Error('tm caído'));
      await expect(service.procesarWebhookTransfermovil(dtoTM(), 'sig')).resolves.toEqual({
        received: true,
      });

      mockPaymentRepo.findOneBy.mockResolvedValueOnce(
        makePayment({ method: 'transfermovil', metadata: null }),
      );
      await expect(service.procesarWebhookTransfermovil(dtoTM(), 'sig')).resolves.toEqual({
        received: true,
      });
    });

    it('actualiza Odoo, publica, tolera fallos de Odoo y WebSocket', async () => {
      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ method: 'transfermovil' }));
      mockCb.buscarRegistrosOdoo.mockResolvedValueOnce([{ id: 9 }]);
      await service.procesarWebhookTransfermovil(dtoTM(), 'sig');
      expect(mockCb.actualizarRegistroOdoo).toHaveBeenCalledWith('payment.transaction', 9, {
        state: 'done',
      });

      mockPaymentRepo.findOneBy.mockResolvedValueOnce(makePayment({ method: 'transfermovil' }));
      mockCb.buscarRegistrosOdoo.mockRejectedValueOnce(new Error('odoo'));
      mockPaymentsGateway.notificarPagoCompletado.mockImplementationOnce(() => {
        throw new Error('ws');
      });
      await expect(service.procesarWebhookTransfermovil(dtoTM(), 'sig')).resolves.toEqual({
        received: true,
      });
    });
  });
});
