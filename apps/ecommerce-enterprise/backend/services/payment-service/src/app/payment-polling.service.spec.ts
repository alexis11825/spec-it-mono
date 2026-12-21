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

  describe('verificarPagosPendientes', () => {
    beforeEach(() => {
      mockPaymentRepo.find.mockResolvedValue([]);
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
});