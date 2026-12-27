import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PaymentPollingService } from './payment-polling.service';
import { Payment } from './payment.entity';
import { WebhookEvent } from './webhook-event.entity';
import { OutboxService } from '@project/outbox';
import { PaymentVerificationService } from './payment-verification.service';
import { CircuitBreakerService } from './circuit-breaker.service';
import { StaticQrPaymentService } from './static-qr-payment.service';

const mockPaymentRepo = { find: jest.fn(), createQueryBuilder: jest.fn() };
const mockWebhookRepo = { find: jest.fn(), save: jest.fn(), create: jest.fn() };
const mockOutbox = { guardar: jest.fn().mockResolvedValue('id') };
const mockVerification = {
  verificarEstado: jest.fn(),
  finalizar: jest.fn(),
};

const mockCircuitBreaker = {
  listarPagosEnzona: jest.fn().mockResolvedValue({ payments: [] }),
};

const mockStaticQrService = {
  registrarRecibido: jest.fn(),
  estaIgnorada: jest.fn().mockResolvedValue(false),
};

describe('PaymentPollingService', () => {
  let service: PaymentPollingService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentPollingService,
        { provide: getRepositoryToken(Payment), useValue: mockPaymentRepo },
        { provide: getRepositoryToken(WebhookEvent), useValue: mockWebhookRepo },
        { provide: OutboxService, useValue: mockOutbox },
        { provide: PaymentVerificationService, useValue: mockVerification },
        { provide: CircuitBreakerService, useValue: mockCircuitBreaker },
        { provide: StaticQrPaymentService, useValue: mockStaticQrService },
      ],
    }).compile();
    service = module.get<PaymentPollingService>(PaymentPollingService);
  });

  it('debe estar definido', () => expect(service).toBeDefined());

  describe('obtenerAntiguedadMs', () => {
    it('debe calcular la antigüedad con NOW() de PostgreSQL', async () => {
      const qb = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([{ id: 5, antiguedadMs: '1000' }]),
      };
      mockPaymentRepo.createQueryBuilder.mockReturnValueOnce(qb);

      const mapa = await (service as any).obtenerAntiguedadMs([{ id: 5 }]);

      expect(qb.addSelect).toHaveBeenCalledWith(
        'EXTRACT(EPOCH FROM (NOW() - p.created_at)) * 1000',
        'antiguedadMs',
      );
      expect(mapa.get(5)).toBe(1000);
    });

    it('no debe consultar la BD si no hay pagos', async () => {
      mockPaymentRepo.createQueryBuilder.mockClear();
      const mapa = await (service as any).obtenerAntiguedadMs([]);
      expect(mapa.size).toBe(0);
      expect(mockPaymentRepo.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('verificarPagosPendientes', () => {
    beforeEach(() => {
      mockPaymentRepo.find.mockResolvedValue([]);
      jest.spyOn(service as any, 'obtenerAntiguedadMs').mockImplementation(
        async (pagos: Array<{ id: number; createdAt: Date }>) =>
          new Map(pagos.map((pago) => [pago.id, Date.now() - pago.createdAt.getTime()])),
      );
    });

    const pagoStuck = () => ({
      id: 1,
      orderId: 100,
      status: 'pending',
      enzonaTransactionId: 'enz-123',
      createdAt: new Date(Date.now() - 15 * 60 * 1000), // >10 min pendiente
    });

    const pagoAbandonado = () => ({
      id: 9,
      orderId: 999,
      status: 'pending',
      enzonaTransactionId: 'enz-999',
      createdAt: new Date(Date.now() - 61 * 60 * 1000), // >60 min pendiente
    });

    it('debe delegar en PaymentVerificationService cuando el estado cambia', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoStuck()]);
      mockVerification.verificarEstado.mockResolvedValueOnce('completed');
      mockVerification.finalizar.mockResolvedValueOnce({ newStatus: 'completed', transitionApplied: true });

      await service.verificarPagosPendientes();

      expect(mockVerification.verificarEstado).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
      expect(mockVerification.finalizar).toHaveBeenCalledWith(
        expect.objectContaining({ id: 1 }),
        'completed',
        expect.objectContaining({ source: 'polling_pending' }),
      );
    });

    it('no debe finalizar si el estado no cambió', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoStuck()]);
      mockVerification.verificarEstado.mockResolvedValueOnce('pending');

      await service.verificarPagosPendientes();

      expect(mockVerification.finalizar).not.toHaveBeenCalled();
    });

    it('debe marcar como pending_verification los >60 min cuando la verificación devuelve null (QR sin status_code)', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoAbandonado()]);
      mockVerification.verificarEstado.mockResolvedValueOnce(null);
      mockVerification.finalizar.mockResolvedValueOnce({ newStatus: 'pending_verification', transitionApplied: true });

      await service.verificarPagosPendientes();

      expect(mockVerification.verificarEstado).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }));
      expect(mockVerification.finalizar).toHaveBeenCalledWith(
        expect.objectContaining({ id: 9 }),
        'pending_verification',
        expect.objectContaining({ source: 'polling_60min_awaiting_webhook' }),
      );
      // No debe publicar payment.failed
      expect(mockOutbox.guardar).not.toHaveBeenCalledWith('payment.failed', expect.anything());
    });

    it('debe marcar como failed los >60 min cuando la verificación devuelve un estado terminal', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoAbandonado()]);
      mockVerification.verificarEstado.mockResolvedValueOnce('failed');
      mockVerification.finalizar.mockResolvedValueOnce({ newStatus: 'failed', transitionApplied: true });

      await service.verificarPagosPendientes();

      expect(mockVerification.finalizar).toHaveBeenCalledWith(
        expect.objectContaining({ id: 9 }),
        'failed',
        expect.objectContaining({ source: 'polling_60min' }),
      );
    });

    it('debe marcar como failed los >60 min si la verificación lanza excepción', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoAbandonado()]);
      mockVerification.verificarEstado.mockRejectedValueOnce(new Error('network error'));
      mockVerification.finalizar.mockResolvedValueOnce({ newStatus: 'failed', transitionApplied: true });

      await service.verificarPagosPendientes();

      expect(mockVerification.finalizar).toHaveBeenCalledWith(
        expect.objectContaining({ id: 9 }),
        'failed',
        expect.objectContaining({ source: 'polling_60min_error' }),
      );
    });
  });

  describe('verificarPagosPendientesVerificacion', () => {
    it('debe delegar verificación para pagos en pending_verification', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([
        { id: 2, orderId: 200, status: 'pending_verification', qrCode: 'qr-1', enzonaTransactionId: null, metadata: {} },
      ]);
      mockVerification.verificarEstado.mockResolvedValueOnce('failed');
      mockVerification.finalizar.mockResolvedValueOnce({ newStatus: 'failed', transitionApplied: true });

      await service.verificarPagosPendientesVerificacion();

      expect(mockVerification.verificarEstado).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }));
      expect(mockVerification.finalizar).toHaveBeenCalledWith(
        expect.objectContaining({ id: 2 }),
        'failed',
        expect.objectContaining({ source: 'polling_pending_verification' }),
      );
    });
  });

  describe('registrarWebhookEvent', () => {
    it('debe crear y guardar un evento de webhook', async () => {
      const event = { id: 1, transactionId: 'tx1', status: 'processed' };
      mockWebhookRepo.create.mockReturnValueOnce(event);
      mockWebhookRepo.save.mockResolvedValueOnce(event);
      const result = await service.registrarWebhookEvent({
        transactionId: 'tx1', status: 'processed', signatureValid: true,
      });
      expect(result).toEqual(event);
    });
  });

  describe('validarVentanaTemporal', () => {
    it('debe retornar true para pago reciente', () => {
      const pago = { createdAt: new Date() } as Payment;
      expect(service.validarVentanaTemporal(pago)).toBe(true);
    });

    it('debe retornar false para pago de hace más de 60 min', () => {
      const pago = { createdAt: new Date(Date.now() - 61 * 60 * 1000) } as Payment;
      expect(service.validarVentanaTemporal(pago)).toBe(false);
    });
  });

  describe('reintentarWebhooksFallidos', () => {
    it('debe mover a DLQ si excede MAX_INTENTOS', async () => {
      mockWebhookRepo.find.mockResolvedValueOnce([
        { id: 1, intentos: 5, status: 'failed', transactionId: 'tx1' },
      ]);
      mockWebhookRepo.save.mockImplementation(async (e) => e);
      await service.reintentarWebhooksFallidos();
      expect(mockWebhookRepo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'dead_lettered' }));
    });

    it('debe incrementar intentos si no excede máximo', async () => {
      mockWebhookRepo.find.mockResolvedValueOnce([
        { id: 2, intentos: 2, status: 'failed', transactionId: 'tx2' },
      ]);
      mockWebhookRepo.save.mockImplementation(async (e) => e);
      await service.reintentarWebhooksFallidos();
      expect(mockWebhookRepo.save).toHaveBeenCalledWith(expect.objectContaining({ intentos: 3 }));
    });
  });

  describe('verificarPagosPendientes — ramas restantes', () => {
    const pago = (overrides: Record<string, unknown> = {}) => ({
      id: 1,
      orderId: 100,
      status: 'pending',
      method: 'enzona',
      enzonaTransactionId: 'enz-123',
      createdAt: new Date(Date.now() - 15 * 60 * 1000),
      metadata: { items: [{ productId: 1 }] },
      ...overrides,
    });

    beforeEach(() => {
      mockVerification.verificarEstado.mockReset();
      mockVerification.finalizar.mockReset();
      jest.spyOn(service as any, 'obtenerAntiguedadMs').mockImplementation(
        async (pagos: Array<{ id: number; createdAt: Date }>) =>
          new Map(pagos.map((pago) => [pago.id, Date.now() - pago.createdAt.getTime()])),
      );
    });

    it('ignora pagos sin referencia de pago y los del QR estático', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([
        pago({ id: 1, enzonaTransactionId: null, qrCode: null }),
        pago({ id: 2, method: 'enzona_qr_statico' }),
      ]);

      await service.verificarPagosPendientes();

      expect(mockVerification.verificarEstado).not.toHaveBeenCalled();
    });

    it('ignora pagos recientes (<10 min)', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([
        pago({ createdAt: new Date(Date.now() - 2 * 60 * 1000) }),
      ]);
      await service.verificarPagosPendientes();
      expect(mockVerification.verificarEstado).not.toHaveBeenCalled();
    });

    it('marca failed a los >60 min cuando el estado no cambió', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([
        pago({
          createdAt: new Date(Date.now() - 61 * 60 * 1000),
          metadata: undefined,
        }),
      ]);
      mockVerification.verificarEstado.mockResolvedValueOnce('pending');

      await service.verificarPagosPendientes();

      expect(mockVerification.finalizar).toHaveBeenCalledWith(
        expect.objectContaining({ id: 1 }),
        'failed',
        { source: 'polling_60min_failed', items: undefined },
      );
    });

    it('captura el error de la verificación en pagos de 10 a 60 min sin finalizar', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pago()]);
      mockVerification.verificarEstado.mockRejectedValueOnce(new Error('timeout'));

      await service.verificarPagosPendientes();

      expect(mockVerification.finalizar).not.toHaveBeenCalled();
    });

    it('incluye los items de metadata al finalizar en 10-60 min', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pago()]);
      mockVerification.verificarEstado.mockResolvedValueOnce('completed');

      await service.verificarPagosPendientes();

      expect(mockVerification.finalizar).toHaveBeenCalledWith(
        expect.objectContaining({ id: 1 }),
        'completed',
        { source: 'polling_pending', items: [{ productId: 1 }] },
      );
    });
  });

  describe('verificarPagosPendientes — pagos en pending_verification', () => {
    const pagoPV = (overrides: Record<string, unknown> = {}) => ({
      id: 86,
      orderId: 244,
      status: 'pending_verification',
      method: 'enzona_qr',
      enzonaTransactionId: null,
      qrCode: 'qr-86',
      createdAt: new Date(Date.now() - 5 * 60 * 1000),
      metadata: { items: [{ productId: 2, quantity: 2 }] },
      ...overrides,
    });

    beforeEach(() => {
      mockVerification.verificarEstado.mockReset();
      mockVerification.finalizar.mockReset();
      jest.spyOn(service as any, 'obtenerAntiguedadMs').mockImplementation(
        async (pagos: Array<{ id: number; createdAt: Date }>) =>
          new Map(pagos.map((pago) => [pago.id, Date.now() - pago.createdAt.getTime()])),
      );
    });

    it('rechequea el pago en cada pasada de 2 min y lo finaliza si cambió', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoPV()]);
      mockVerification.verificarEstado.mockResolvedValueOnce('completed');
      mockVerification.finalizar.mockResolvedValueOnce({ newStatus: 'completed', transitionApplied: true });

      await service.verificarPagosPendientes();

      expect(mockVerification.verificarEstado).toHaveBeenCalledWith(expect.objectContaining({ id: 86 }));
      expect(mockVerification.finalizar).toHaveBeenCalledWith(
        expect.objectContaining({ id: 86 }),
        'completed',
        { source: 'polling_pending_verification', items: [{ productId: 2, quantity: 2 }] },
      );
    });

    it('no finaliza si el estado no cambió o la verificación devuelve null', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoPV()]);
      mockVerification.verificarEstado.mockResolvedValueOnce('pending_verification');
      await service.verificarPagosPendientes();
      expect(mockVerification.finalizar).not.toHaveBeenCalled();

      mockPaymentRepo.find.mockResolvedValueOnce([pagoPV()]);
      mockVerification.verificarEstado.mockResolvedValueOnce(null);
      await service.verificarPagosPendientes();
      expect(mockVerification.finalizar).not.toHaveBeenCalled();
    });

    it('finaliza aunque el pago no tenga metadata', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoPV({ metadata: null })]);
      mockVerification.verificarEstado.mockResolvedValueOnce('completed');
      mockVerification.finalizar.mockResolvedValueOnce({ newStatus: 'completed', transitionApplied: true });

      await service.verificarPagosPendientes();

      expect(mockVerification.finalizar).toHaveBeenCalledWith(
        expect.objectContaining({ id: 86 }),
        'completed',
        { source: 'polling_pending_verification', items: undefined },
      );
    });

    it('tolera errores de verificación y omite el QR estático y pagos sin referencia', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([
        pagoPV({ id: 1, method: 'enzona_qr_statico', qrCode: 'QR-COMERCIO' }),
        pagoPV({ id: 2, qrCode: null, enzonaTransactionId: null }),
        pagoPV({ id: 3 }),
      ]);
      mockVerification.verificarEstado.mockRejectedValueOnce(new Error('timeout'));

      await expect(service.verificarPagosPendientes()).resolves.toBeUndefined();
      expect(mockVerification.verificarEstado).toHaveBeenCalledTimes(1);
      expect(mockVerification.verificarEstado).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
    });
  });

  describe('verificarPagosPendientesVerificacion — ramas restantes', () => {
    beforeEach(() => {
      mockVerification.verificarEstado.mockReset();
      mockVerification.finalizar.mockReset();
    });

    it('ignora pagos sin referencia y QR estático sin transaction_uuid', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([
        { id: 1, orderId: 1, status: 'pending_verification', qrCode: null, enzonaTransactionId: null },
        {
          id: 2,
          orderId: 2,
          status: 'pending_verification',
          method: 'enzona_qr_statico',
          qrCode: 'QR-COMERCIO',
          enzonaTransactionId: null,
        },
      ]);
      await service.verificarPagosPendientesVerificacion();
      expect(mockVerification.verificarEstado).not.toHaveBeenCalled();
    });

    it('procesa el QR estático cuando ya tiene transaction_uuid', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([
        {
          id: 3,
          orderId: 3,
          status: 'pending_verification',
          method: 'enzona_qr_statico',
          enzonaTransactionId: 'tx-qr',
          metadata: undefined,
        },
      ]);
      mockVerification.verificarEstado.mockResolvedValueOnce('completed');

      await service.verificarPagosPendientesVerificacion();

      expect(mockVerification.finalizar).toHaveBeenCalledWith(
        expect.objectContaining({ id: 3 }),
        'completed',
        { source: 'polling_pending_verification', items: undefined },
      );
    });

    it('no finaliza si la verificación devuelve null o el mismo estado', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([
        { id: 4, orderId: 4, status: 'pending_verification', enzonaTransactionId: 'tx', metadata: {} },
      ]);
      mockVerification.verificarEstado.mockResolvedValueOnce(null);
      await service.verificarPagosPendientesVerificacion();
      expect(mockVerification.finalizar).not.toHaveBeenCalled();

      mockPaymentRepo.find.mockResolvedValueOnce([
        { id: 5, orderId: 5, status: 'pending_verification', enzonaTransactionId: 'tx', metadata: {} },
      ]);
      mockVerification.verificarEstado.mockResolvedValueOnce('pending_verification');
      await service.verificarPagosPendientesVerificacion();
      expect(mockVerification.finalizar).not.toHaveBeenCalled();
    });

    it('registra advertencia si la verificación lanza error', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([
        { id: 6, orderId: 6, status: 'pending_verification', enzonaTransactionId: 'tx', metadata: {} },
      ]);
      mockVerification.verificarEstado.mockRejectedValueOnce(new Error('red caída'));
      await expect(service.verificarPagosPendientesVerificacion()).resolves.toBeUndefined();
    });
  });

  describe('reconciliarPagosQRStatico', () => {
    const pagoQr = (overrides: Record<string, unknown> = {}) => ({
      id: 11,
      orderId: 501,
      status: 'pending',
      method: 'enzona_qr_statico',
      amount: 100,
      currency: 'CUP',
      enzonaTransactionId: null,
      qrCode: 'QR-1',
      createdAt: new Date(Date.now() - 5 * 60_000),
      metadata: { items: [{ productId: 9, quantity: 1 }] },
      ...overrides,
    });

    const candidato = (overrides: Record<string, unknown> = {}) => ({
      transaction_uuid: 'uuid-1',
      merchant_op_id: 'op-1',
      transaction_code: '1504',
      amount: { total: '100' },
      ...overrides,
    });

    const qb = (affected: number | undefined | null) => ({
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected }),
    });

    beforeEach(() => {
      mockPaymentRepo.find.mockReset();
      mockPaymentRepo.createQueryBuilder.mockReset();
      mockVerification.verificarEstado.mockReset();
      mockVerification.finalizar.mockReset();
      mockStaticQrService.estaIgnorada.mockReset();
      mockStaticQrService.estaIgnorada.mockResolvedValue(false);
      mockStaticQrService.registrarRecibido.mockReset();
      delete process.env.ENZONA_STATIC_QR_WINDOW_MINUTES;
    });

    afterEach(() => {
      delete process.env.ENZONA_STATIC_QR_WINDOW_MINUTES;
    });

    it('no consulta EnZona si no hay pagos QR objetivo', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoQr({ enzonaTransactionId: 'ya-tx' })]);
      await service.reconciliarPagosQRStatico();
      expect(mockCircuitBreaker.listarPagosEnzona).not.toHaveBeenCalled();
    });

    it('no consulta EnZona si el pago QR es demasiado reciente', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoQr({ createdAt: new Date() })]);
      await service.reconciliarPagosQRStatico();
      expect(mockCircuitBreaker.listarPagosEnzona).not.toHaveBeenCalled();
    });

    it('reconcilia un único candidato válido, finaliza si está completado y registra el pago', async () => {
      const pago = pagoQr();
      mockPaymentRepo.find.mockResolvedValueOnce([pago]);
      mockPaymentRepo.find.mockResolvedValueOnce([
        { enzonaTransactionId: null },
        { enzonaTransactionId: 'uuid-usada' },
      ]);
      mockCircuitBreaker.listarPagosEnzona.mockResolvedValueOnce({
        payments: [
          candidato({ transaction_uuid: '', transaction_code: '1504' }),
          candidato({ transaction_uuid: 'uuid-usada', transaction_code: '1504' }),
          candidato({ transaction_uuid: 'mal-codigo', transaction_code: '9999' }),
          candidato({ transaction_uuid: 'mal-monto', transaction_code: '1505', amount: { total: '99' } }),
          candidato({ transaction_uuid: 'monto-no-num', transaction_code: '1505', amount: { total: 'abc' } }),
          candidato({ transaction_uuid: 'sin-importe', transaction_code: '1504', amount: undefined }),
          candidato({
            transaction_uuid: 'fecha-fuera',
            transaction_code: '1504',
            transaction_created_at: new Date(Date.now() - 90 * 60_000).toISOString(),
          }),
          candidato({ transaction_uuid: 'uuid-1', merchant_op_id: 77, transaction_code: '1505' }),
        ],
      });
      const builder = qb(1);
      mockPaymentRepo.createQueryBuilder.mockReturnValueOnce(builder);
      mockVerification.verificarEstado.mockResolvedValueOnce('completed');

      await service.reconciliarPagosQRStatico();

      expect(mockCircuitBreaker.listarPagosEnzona).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 200, offset: 0, startDate: expect.any(String), endDate: expect.any(String) }),
      );
      expect(mockPaymentRepo.createQueryBuilder).toHaveBeenCalled();
      expect(mockVerification.verificarEstado).toHaveBeenCalledWith(
        expect.objectContaining({ id: 11, enzonaTransactionId: 'uuid-1' }),
      );
      expect(mockVerification.finalizar).toHaveBeenCalledWith(
        expect.objectContaining({ id: 11 }),
        'completed',
        { source: 'reconciliacion_qr_statico', items: [{ productId: 9, quantity: 1 }] },
      );
      expect(mockStaticQrService.registrarRecibido).toHaveBeenCalledWith(
        expect.objectContaining({
          transactionId: 'uuid-1',
          amount: 100,
          currency: 'CUP',
          merchantOpId: '77',
          status: 'assigned',
          paymentId: 11,
          orderId: 501,
        }),
      );
    });

    it('acepta respuestas con data/items/results y descarta respuestas vacías o sin lista', async () => {
      for (const respuesta of [null, {}, { payments: 'no-lista' }, { data: [] }, { items: [] }, { results: [] }]) {
        mockPaymentRepo.find.mockReset();
        mockPaymentRepo.find.mockResolvedValueOnce([pagoQr()]);
        mockCircuitBreaker.listarPagosEnzona.mockResolvedValueOnce(respuesta as any);
        await service.reconciliarPagosQRStatico();
        expect(mockPaymentRepo.find).toHaveBeenCalledTimes(1);
      }

      for (const clave of ['data', 'items', 'results']) {
        mockPaymentRepo.find.mockReset();
        mockPaymentRepo.createQueryBuilder.mockReset();
        mockPaymentRepo.find.mockResolvedValueOnce([pagoQr()]);
        mockPaymentRepo.find.mockResolvedValueOnce([]);
        mockCircuitBreaker.listarPagosEnzona.mockResolvedValueOnce({
          [clave]: [candidato({ transaction_created_at: new Date().toISOString() })],
        });
        mockPaymentRepo.createQueryBuilder.mockReturnValueOnce(qb(1));
        mockVerification.verificarEstado.mockResolvedValueOnce('pending');

        await service.reconciliarPagosQRStatico();
        // Aunque el estado no sea terminal, el pago se registra como recibido.
        expect(mockStaticQrService.registrarRecibido).toHaveBeenCalled();
      }
    });

    it('deja para conciliación manual si hay más de un candidato', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoQr()]);
      mockPaymentRepo.find.mockResolvedValueOnce([]);
      mockCircuitBreaker.listarPagosEnzona.mockResolvedValueOnce({
        payments: [candidato({ transaction_uuid: 'a' }), candidato({ transaction_uuid: 'b' })],
      });

      await service.reconciliarPagosQRStatico();

      expect(mockPaymentRepo.createQueryBuilder).not.toHaveBeenCalled();
      expect(mockStaticQrService.registrarRecibido).not.toHaveBeenCalled();
    });

    it('ignora el candidato si el pago ya está marcado como ignorado', async () => {
      mockPaymentRepo.find.mockResolvedValueOnce([pagoQr()]);
      mockPaymentRepo.find.mockResolvedValueOnce([]);
      mockCircuitBreaker.listarPagosEnzona.mockResolvedValueOnce({ payments: [candidato()] });
      mockStaticQrService.estaIgnorada.mockResolvedValueOnce(true);

      await service.reconciliarPagosQRStatico();

      expect(mockStaticQrService.estaIgnorada).toHaveBeenCalledWith('uuid-1');
      expect(mockPaymentRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('no continúa si otra instancia ya reclamó el pago (affected 0 o ausente)', async () => {
      for (const affected of [0, undefined]) {
        mockPaymentRepo.find.mockReset();
        mockPaymentRepo.createQueryBuilder.mockReset();
        mockPaymentRepo.find.mockResolvedValueOnce([pagoQr()]);
        mockPaymentRepo.find.mockResolvedValueOnce([]);
        mockCircuitBreaker.listarPagosEnzona.mockResolvedValueOnce({ payments: [candidato()] });
        mockPaymentRepo.createQueryBuilder.mockReturnValueOnce(qb(affected));

        await service.reconciliarPagosQRStatico();

        expect(mockVerification.verificarEstado).not.toHaveBeenCalled();
        expect(mockStaticQrService.registrarRecibido).not.toHaveBeenCalled();
      }
    });

    it('finaliza como failed si EnZona confirma el fallo y acepta ventana configurada o inválida', async () => {
      process.env.ENZONA_STATIC_QR_WINDOW_MINUTES = '120';
      mockPaymentRepo.find.mockResolvedValueOnce([pagoQr({ metadata: undefined })]);
      mockPaymentRepo.find.mockResolvedValueOnce([]);
      mockCircuitBreaker.listarPagosEnzona.mockResolvedValueOnce({ payments: [candidato()] });
      mockPaymentRepo.createQueryBuilder.mockReturnValueOnce(qb(1));
      mockVerification.verificarEstado.mockResolvedValueOnce('failed');

      await service.reconciliarPagosQRStatico();

      expect(mockVerification.finalizar).toHaveBeenCalledWith(expect.objectContaining({ id: 11 }), 'failed', {
        source: 'reconciliacion_qr_statico',
        items: undefined,
      });

      process.env.ENZONA_STATIC_QR_WINDOW_MINUTES = 'no-numero';
      mockPaymentRepo.find.mockReset();
      mockPaymentRepo.find.mockResolvedValueOnce([pagoQr()]);
      mockPaymentRepo.find.mockResolvedValueOnce([]);
      mockCircuitBreaker.listarPagosEnzona.mockResolvedValueOnce({ payments: [candidato()] });
      mockPaymentRepo.createQueryBuilder.mockReturnValueOnce(qb(1));
      mockVerification.verificarEstado.mockResolvedValueOnce('pending');

      await service.reconciliarPagosQRStatico();
      expect(mockStaticQrService.registrarRecibido).toHaveBeenCalled();
    });

    it('rechaza una ventana no positiva y usa 60 minutos', async () => {
      process.env.ENZONA_STATIC_QR_WINDOW_MINUTES = '-5';
      mockPaymentRepo.find.mockResolvedValueOnce([pagoQr()]);
      mockPaymentRepo.find.mockResolvedValueOnce([]);
      mockCircuitBreaker.listarPagosEnzona.mockResolvedValueOnce({ payments: [] });

      await service.reconciliarPagosQRStatico();
      expect(mockCircuitBreaker.listarPagosEnzona).toHaveBeenCalled();
    });
  });

  describe('registrarWebhookEvent — valores por defecto', () => {
    it('rellena con null/false/0 los campos opcionales ausentes', async () => {
      const event = { id: 2 };
      mockWebhookRepo.create.mockReturnValueOnce(event);
      mockWebhookRepo.save.mockResolvedValueOnce(event);

      await service.registrarWebhookEvent({ transactionId: 'tx-min', status: 'failed' });

      expect(mockWebhookRepo.create).toHaveBeenCalledWith({
        transactionId: 'tx-min',
        status: 'failed',
        orderId: null,
        payload: null,
        signatureValid: false,
        processingTimeMs: null,
        errorMessage: null,
        intentos: 0,
      });
    });
  });
});