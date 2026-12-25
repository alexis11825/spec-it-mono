import { PaymentVerificationService } from './payment-verification.service';
import { Payment } from './payment.entity';
import { mapEnzonaStatusOrDefault } from './payment-status.mapper';

describe('PaymentVerificationService', () => {
  let service: PaymentVerificationService;
  let paymentRepo: { findOneBy: jest.Mock; update: jest.Mock };
  let qr: {
    connect: jest.Mock;
    startTransaction: jest.Mock;
    commitTransaction: jest.Mock;
    rollbackTransaction: jest.Mock;
    release: jest.Mock;
    manager: { createQueryBuilder: jest.Mock };
  };
  let qb: {
    update: jest.Mock;
    set: jest.Mock;
    where: jest.Mock;
    execute: jest.Mock;
  };
  let dataSource: { createQueryRunner: jest.Mock };
  let cb: {
    consultarEstadoQREnzona: jest.Mock;
    consultarEstadoEnzona: jest.Mock;
    completarPagoEnzona: jest.Mock;
    listarPagosEnzona: jest.Mock;
    buscarRegistrosOdoo: jest.Mock;
    actualizarRegistroOdoo: jest.Mock;
  };
  let outbox: { guardarTransaccional: jest.Mock };
  let redis: { setNx: jest.Mock };
  let gateway: { notificarPagoCompletado: jest.Mock };

  let qbResultado: { affected?: number };
  let qbError: Error | null;

  const pagoBase = (overrides: Partial<Payment> = {}): Payment =>
    ({
      id: 1,
      orderId: 10,
      status: 'pending',
      method: 'enzona',
      enzonaTransactionId: 'tx-1',
      qrCode: null,
      metadata: { items: [{ productId: 1, quantity: 2 }], odooTransactionId: 55 },
      ...overrides,
    }) as unknown as Payment;

  beforeEach(() => {
    qbResultado = { affected: 1 };
    qbError = null;
    qb = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn(() => (qbError ? Promise.reject(qbError) : Promise.resolve(qbResultado))),
    };
    qr = {
      connect: jest.fn().mockResolvedValue(undefined),
      startTransaction: jest.fn().mockResolvedValue(undefined),
      commitTransaction: jest.fn().mockResolvedValue(undefined),
      rollbackTransaction: jest.fn().mockResolvedValue(undefined),
      release: jest.fn().mockResolvedValue(undefined),
      manager: { createQueryBuilder: jest.fn(() => qb) },
    };
    paymentRepo = { findOneBy: jest.fn(), update: jest.fn().mockResolvedValue({ affected: 1 }) };
    dataSource = { createQueryRunner: jest.fn(() => qr) };
    cb = {
      consultarEstadoQREnzona: jest.fn(),
      consultarEstadoEnzona: jest.fn(),
      completarPagoEnzona: jest.fn(),
      listarPagosEnzona: jest.fn().mockResolvedValue({ payments: [] }),
      buscarRegistrosOdoo: jest.fn().mockResolvedValue([]),
      actualizarRegistroOdoo: jest.fn().mockResolvedValue(undefined),
    };
    outbox = { guardarTransaccional: jest.fn().mockResolvedValue(undefined) };
    redis = { setNx: jest.fn().mockResolvedValue(true) };
    gateway = { notificarPagoCompletado: jest.fn() };

    service = new PaymentVerificationService(
      paymentRepo as any,
      dataSource as any,
      cb as any,
      outbox as any,
      redis as any,
      gateway as any,
    );
  });

  describe('verificarEstado', () => {
    it('devuelve el estado actual del QR estático sin transaction_uuid sin consultar EnZona', async () => {
      const pago = pagoBase({
        method: 'enzona_qr_statico',
        enzonaTransactionId: null,
        status: 'pending_verification',
      });

      await expect(service.verificarEstado(pago)).resolves.toBe('pending_verification');
      expect(cb.consultarEstadoEnzona).not.toHaveBeenCalled();
    });

    it('verifica el QR estático por Wallet cuando ya tiene transaction_uuid', async () => {
      const pago = pagoBase({ method: 'enzona_qr_statico' });
      cb.consultarEstadoEnzona.mockResolvedValue({ status_code: 1111 });

      await expect(service.verificarEstado(pago)).resolves.toBe('completed');
      expect(cb.consultarEstadoEnzona).toHaveBeenCalledWith('tx-1');
    });

    it('devuelve pending si un pago Wallet no tiene transaction_id', async () => {
      const pago = pagoBase({ enzonaTransactionId: null, qrCode: null });
      await expect(service.verificarEstado(pago)).resolves.toBe('pending');
      expect(cb.consultarEstadoEnzona).not.toHaveBeenCalled();
    });

    it('verifica pagos QR contra la QRAPI y mapea el código de estado', async () => {
      const pago = pagoBase({ method: 'enzona_qr', enzonaTransactionId: null, qrCode: 'qr-1' });
      cb.consultarEstadoQREnzona.mockResolvedValueOnce({ status_code: 1111, status_denom: 'Aceptada' });
      await expect(service.verificarEstado(pago)).resolves.toBe('completed');

      cb.consultarEstadoQREnzona.mockResolvedValueOnce({ statusCode: 1112 });
      await expect(service.verificarEstado(pago)).resolves.toBe('failed');

      cb.consultarEstadoQREnzona.mockResolvedValueOnce({ status_code: 1113, status: 'pendiente' });
      await expect(service.verificarEstado(pago)).resolves.toBe('pending');
    });

    it('usa el flujo Wallet si la QRAPI expone transaction_uuid con 1116', async () => {
      const pago = pagoBase({ method: 'enzona_qr', enzonaTransactionId: null, qrCode: 'qr-1' });

      cb.consultarEstadoQREnzona.mockResolvedValueOnce({
        status_code: 1116,
        transaction_uuid: 'tx-real',
      });
      cb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1116 });
      cb.completarPagoEnzona.mockResolvedValueOnce({ status_code: 1111 });
      await expect(service.verificarEstado(pago)).resolves.toBe('completed');
      expect(cb.completarPagoEnzona).toHaveBeenCalledWith('tx-real');

      cb.consultarEstadoQREnzona.mockResolvedValueOnce({
        status_code: 1116,
        transaction_uuid: 'tx-real',
      });
      cb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1116 });
      cb.completarPagoEnzona.mockResolvedValueOnce({ status_code: 1112 });
      await expect(service.verificarEstado(pago)).resolves.toBe('failed');
    });

    it('cae al mapeo directo del QR si Wallet no devuelve un estado terminal', async () => {
      const pago = pagoBase({ method: 'enzona_qr', enzonaTransactionId: null, qrCode: 'qr-1' });
      cb.consultarEstadoQREnzona.mockResolvedValueOnce({
        status_code: 1116,
        transaction_uuid: 'tx-real',
      });
      cb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1113 });

      await expect(service.verificarEstado(pago)).resolves.toBe(mapEnzonaStatusOrDefault(1116, ''));
    });

    it('devuelve null si la QRAPI no trae status_code válido', async () => {
      const pago = pagoBase({ method: 'enzona_qr', enzonaTransactionId: null, qrCode: 'qr-1' });
      for (const respuesta of [
        undefined,
        {},
        { status_code: null },
        { status_code: 'no-numero' },
      ]) {
        cb.consultarEstadoQREnzona.mockResolvedValueOnce(respuesta);
        await expect(service.verificarEstado(pago)).resolves.toBeNull();
      }
    });

    it('devuelve pending si la QRAPI lanza un error', async () => {
      const pago = pagoBase({ method: 'enzona_qr', enzonaTransactionId: null, qrCode: 'qr-1' });
      cb.consultarEstadoQREnzona.mockRejectedValueOnce(new Error('QRAPI caída'));
      await expect(service.verificarEstado(pago)).resolves.toBe('pending');
      cb.consultarEstadoQREnzona.mockRejectedValueOnce('fallo texto');
      await expect(service.verificarEstado(pago)).resolves.toBe('pending');
    });

    it('reconcilia el transaction_uuid vía GET /payments y completa el pago cuando la QRAPI no lo refleja', async () => {
      const pago = pagoBase({
        method: 'enzona_qr',
        enzonaTransactionId: null,
        qrCode: 'qr-1',
        amount: 0.04,
        orderId: 244,
        createdAt: new Date('2026-12-25T18:07:22.000Z'),
        metadata: { description: 'Orden No244' } as any,
      });
      cb.consultarEstadoQREnzona.mockResolvedValueOnce(null);
      cb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [
          {
            transaction_uuid: 'tx-qr-real',
            transaction_code: '1504',
            transaction_description: 'Orden No244',
            amount: { total: '0.04' },
          },
        ],
      });
      cb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1116 });
      cb.completarPagoEnzona.mockResolvedValueOnce({ status_code: 1111 });

      await expect(service.verificarEstado(pago)).resolves.toBe('completed');
      expect(paymentRepo.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ enzonaTransactionId: 'tx-qr-real' }),
      );
      expect(cb.completarPagoEnzona).toHaveBeenCalledWith('tx-qr-real');
    });

    it('reconcilia también si la QRAPI devuelve error de red', async () => {
      const pago = pagoBase({
        method: 'enzona_qr',
        enzonaTransactionId: null,
        qrCode: 'qr-1',
        amount: 0.04,
        orderId: 244,
        createdAt: new Date('2026-12-25T18:07:22.000Z'),
        metadata: { description: 'Orden No244' } as any,
      });
      cb.consultarEstadoQREnzona.mockRejectedValueOnce(new Error('QRAPI caída'));
      cb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [
          {
            transaction_uuid: 'tx-qr-real',
            transaction_code: '1505',
            transaction_description: 'Pago orden 244',
            amount: { total: '0.04' },
          },
        ],
      });
      cb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1111 });

      await expect(service.verificarEstado(pago)).resolves.toBe('completed');
    });

    it('tolera errores al reconciliar contra GET /payments', async () => {
      const pago = pagoBase({
        method: 'enzona_qr',
        enzonaTransactionId: null,
        qrCode: 'qr-1',
        amount: 0.04,
        orderId: 244,
        createdAt: new Date('2026-12-25T18:07:22.000Z'),
        metadata: { description: 'Orden No244' } as any,
      });
      cb.consultarEstadoQREnzona.mockResolvedValueOnce(null);
      cb.listarPagosEnzona.mockRejectedValueOnce(new Error('listar caido'));
      await expect(service.verificarEstado(pago)).resolves.toBeNull();

      cb.consultarEstadoQREnzona.mockResolvedValueOnce(null);
      cb.listarPagosEnzona.mockRejectedValueOnce('fallo texto');
      await expect(service.verificarEstado(pago)).resolves.toBeNull();
    });

    it('devuelve el estado Wallet no terminal cuando la QRAPI no da estado y la reconciliación encuentra el pago', async () => {
      const pago = pagoBase({
        method: 'enzona_qr',
        enzonaTransactionId: null,
        qrCode: 'qr-1',
        amount: 0.04,
        orderId: 244,
        createdAt: new Date('2026-12-25T18:07:22.000Z'),
        metadata: { description: 'Orden No244' } as any,
      });
      cb.consultarEstadoQREnzona.mockResolvedValueOnce(null);
      cb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [
          {
            transaction_uuid: 'tx-qr-real',
            transaction_code: '1504',
            transaction_description: 'Orden No244',
            amount: { total: '0.04' },
          },
        ],
      });
      cb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 5001 });

      await expect(service.verificarEstado(pago)).resolves.toBe('pending_verification');
    });

    it('devuelve failed cuando la reconciliación encuentra un pago rechazado en Wallet', async () => {
      const pago = pagoBase({
        method: 'enzona_qr',
        enzonaTransactionId: null,
        qrCode: 'qr-1',
        amount: 0.04,
        orderId: 244,
        createdAt: new Date('2026-12-25T18:07:22.000Z'),
        metadata: { description: 'Orden No244' } as any,
      });
      cb.consultarEstadoQREnzona.mockResolvedValueOnce(null);
      cb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [
          {
            transaction_uuid: 'tx-qr-real',
            transaction_code: '1504',
            transaction_description: 'Orden No244',
            amount: { total: '0.04' },
          },
        ],
      });
      cb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1112 });

      await expect(service.verificarEstado(pago)).resolves.toBe('failed');
    });

    it('mantiene el estado pendiente del QR si la reconciliación encuentra un Wallet aún pendiente', async () => {
      const pago = pagoBase({
        method: 'enzona_qr',
        enzonaTransactionId: null,
        qrCode: 'qr-1',
        amount: 0.04,
        orderId: 244,
        createdAt: new Date('2026-12-25T18:07:22.000Z'),
        metadata: { description: 'Orden No244' } as any,
      });
      cb.consultarEstadoQREnzona.mockResolvedValueOnce({ status_code: 1113 });
      cb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [
          {
            transaction_uuid: 'tx-qr-real',
            transaction_code: '1504',
            transaction_description: 'Orden No244',
            amount: { total: '0.04' },
          },
        ],
      });
      cb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1120 });

      await expect(service.verificarEstado(pago)).resolves.toBe('pending');
    });

    it('resuelve el transaction_uuid con descripción en payload y tolera campos opcionales ausentes', async () => {
      const pago = pagoBase({
        method: 'enzona_qr',
        enzonaTransactionId: null,
        qrCode: 'qr-1',
        amount: 0.04,
        orderId: 244,
        createdAt: new Date('2026-12-25T18:07:22.000Z'),
        metadata: { payload: { description: 'Orden No244' } } as any,
      });
      cb.listarPagosEnzona.mockResolvedValueOnce({
        payments: [
          { transaction_uuid: 'u-sin-codigo', transaction_code: null, amount: null },
          { transaction_uuid: 'u-sin-monto', transaction_code: '1504', amount: { total: undefined } },
          {
            transaction_uuid: 'tx-ok',
            transaction_code: '1504',
            transaction_description: 'Orden No244',
            amount: { total: '0.04' },
            merchant_op_id: 'op-1',
          },
        ],
      });

      await expect(service.resolverTransactionUuidQR(pago)).resolves.toBe('tx-ok');
      expect(paymentRepo.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ enzonaTransactionId: 'tx-ok' }),
      );
    });
  });

  describe('verificación Wallet (a través de verificarEstado)', () => {
    it('mapea códigos y textos de estado terminales o pendientes', async () => {
      const pago = pagoBase();
      const casos: Array<[unknown, string]> = [
        [{ status_code: 1111 }, 'completed'],
        [{ status: 'completed' }, 'completed'],
        [{ status: 'paid' }, 'completed'],
        [{ status_code: 1112 }, 'failed'],
        [{ status: 'failed' }, 'failed'],
        [{ status_code: 1113 }, 'pending'],
        [{ status_code: 5001 }, 'pending_verification'],
        [{ status_code: 900900 }, 'pending_verification'],
        [{ status_code: 4065 }, 'pending_verification'],
        [null, 'pending'],
        [{ status_code: 9999 }, 'pending'],
      ];

      for (const [respuesta, esperado] of casos) {
        cb.consultarEstadoEnzona.mockResolvedValueOnce(respuesta);
        await expect(service.verificarEstado(pago)).resolves.toBe(esperado);
      }
    });

    it('completa el pago cuando EnZona confirma (1116 / confirmed)', async () => {
      const pago = pagoBase();
      const casos: Array<[unknown, unknown, string]> = [
        [{ status_code: 1116 }, { status_code: 1111 }, 'completed'],
        [{ status: 'confirmed' }, { statusCode: 1111 }, 'completed'],
        [{ status_code: 1116 }, { status_code: 1112 }, 'failed'],
        [{ status_code: 1116 }, { status_code: 5001 }, 'pending_verification'],
        [{ status_code: 1116 }, { status_code: 4065 }, 'pending_verification'],
        [{ status_code: 1116 }, { status_code: 9999 }, 'pending_verification'],
        [{ status_code: 1116 }, undefined, 'pending_verification'],
      ];

      for (const [estado, complete, esperado] of casos) {
        cb.consultarEstadoEnzona.mockResolvedValueOnce(estado);
        cb.completarPagoEnzona.mockResolvedValueOnce(complete);
        await expect(service.verificarEstado(pago)).resolves.toBe(esperado);
      }
    });

    it('devuelve pending si la consulta Wallet lanza error', async () => {
      const pago = pagoBase();
      cb.consultarEstadoEnzona.mockRejectedValueOnce(new Error('red caída'));
      await expect(service.verificarEstado(pago)).resolves.toBe('pending');
      cb.consultarEstadoEnzona.mockRejectedValueOnce('texto');
      await expect(service.verificarEstado(pago)).resolves.toBe('pending');
    });

    it('devuelve pending si /complete lanza error', async () => {
      const pago = pagoBase();
      cb.consultarEstadoEnzona.mockResolvedValueOnce({ status_code: 1116 });
      cb.completarPagoEnzona.mockRejectedValueOnce(new Error('complete falló'));
      await expect(service.verificarEstado(pago)).resolves.toBe('pending');
    });
  });

  describe('finalizar', () => {
    it('no finaliza un pago en estado terminal', async () => {
      for (const status of ['completed', 'failed', 'refunded'] as const) {
        const pago = pagoBase({ status });
        await expect(service.finalizar(pago, 'completed')).resolves.toEqual({
          newStatus: status,
          transitionApplied: false,
        });
      }
      expect(redis.setNx).not.toHaveBeenCalled();
      expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
    });

    it('omite la finalización si el throttle de Redis está activo', async () => {
      redis.setNx.mockResolvedValueOnce(false);
      await expect(service.finalizar(pagoBase(), 'completed')).resolves.toEqual({
        newStatus: 'pending',
        transitionApplied: false,
      });
      expect(redis.setNx).toHaveBeenCalledWith('pay:verify:1', '1', 15);
      expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
    });

    it('completa el pago, guarda el evento en Outbox, actualiza Odoo y notifica por WebSocket', async () => {
      const pago = pagoBase();

      const resultado = await service.finalizar(pago, 'completed', {
        source: 'test-source',
        signatureValid: false,
      });

      expect(resultado).toEqual({ newStatus: 'completed', transitionApplied: true });
      expect(qr.connect).toHaveBeenCalled();
      expect(qr.startTransaction).toHaveBeenCalled();
      expect(qr.commitTransaction).toHaveBeenCalled();
      expect(qr.release).toHaveBeenCalled();
      expect(qb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'completed',
          metadata: expect.objectContaining({
            lastVerification: expect.objectContaining({ status: 'completed', source: 'test-source' }),
          }),
        }),
      );
      expect(outbox.guardarTransaccional).toHaveBeenCalledWith(qr, 'payment.completed', {
        orderId: 10,
        status: 'completed',
        transactionId: 'tx-1',
        items: [{ productId: 1, quantity: 2 }],
        source: 'test-source',
        signatureValid: false,
      });
      expect(cb.actualizarRegistroOdoo).toHaveBeenCalledWith('payment.transaction', 55, {
        state: 'done',
      });
      expect(gateway.notificarPagoCompletado).toHaveBeenCalledWith(10, 'completed');
    });

    it('para failed usa payment.failed, busca el transaction de Odoo si falta y avisa por WebSocket', async () => {
      const pago = pagoBase({ metadata: undefined });
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([{ id: 77 }]);

      const resultado = await service.finalizar(pago, 'failed', { items: [{ productId: 9 }] });

      expect(resultado).toEqual({ newStatus: 'failed', transitionApplied: true });
      expect(outbox.guardarTransaccional).toHaveBeenCalledWith(
        qr,
        'payment.failed',
        expect.objectContaining({
          orderId: 10,
          status: 'failed',
          items: [{ productId: 9 }],
          reason: 'Pago reportado como fallido por la pasarela',
        }),
      );
      const payload = outbox.guardarTransaccional.mock.calls[0][2];
      expect(payload).not.toHaveProperty('signatureValid');
      expect(cb.buscarRegistrosOdoo).toHaveBeenCalledWith('payment.transaction', [
        ['reference', '=', 'order_10'],
      ]);
      expect(cb.actualizarRegistroOdoo).toHaveBeenCalledWith('payment.transaction', 77, {
        state: 'error',
      });
      expect(gateway.notificarPagoCompletado).toHaveBeenCalledWith(10, 'failed');
    });

    it('avisa pero no falla si no encuentra el payment.transaction en Odoo', async () => {
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([]);
      const resultado = await service.finalizar(pagoBase({ metadata: undefined }), 'failed');
      expect(resultado.transitionApplied).toBe(true);
      expect(cb.actualizarRegistroOdoo).not.toHaveBeenCalled();
    });

    it('con estado refunded no publica evento ni notifica WebSocket y mapea a cancel', async () => {
      const pago = pagoBase();
      const resultado = await service.finalizar(pago, 'refunded');

      expect(resultado).toEqual({ newStatus: 'refunded', transitionApplied: true });
      expect(outbox.guardarTransaccional).not.toHaveBeenCalled();
      expect(gateway.notificarPagoCompletado).not.toHaveBeenCalled();
      expect(cb.actualizarRegistroOdoo).toHaveBeenCalledWith('payment.transaction', 55, {
        state: 'cancel',
      });
    });

    it('con estado pending/desconocido no publica evento y mapea sin tabla', async () => {
      await service.finalizar(pagoBase(), 'pending');
      expect(outbox.guardarTransaccional).not.toHaveBeenCalled();
      expect(cb.actualizarRegistroOdoo).toHaveBeenCalledWith('payment.transaction', 55, {
        state: 'pending',
      });

      await service.finalizar(pagoBase(), 'pending_verification');
      expect(cb.actualizarRegistroOdoo).toHaveBeenLastCalledWith('payment.transaction', 55, {
        state: 'pending_verification',
      });
    });

    it('permite finalizar desde pending_verification', async () => {
      const pago = pagoBase({ status: 'pending_verification' });
      const resultado = await service.finalizar(pago, 'completed');
      expect(resultado.transitionApplied).toBe(true);
    });

    it('devuelve el estado real si otro proceso ya aplicó la transición (affected 0)', async () => {
      qbResultado = { affected: 0 };
      paymentRepo.findOneBy.mockResolvedValueOnce({ id: 1, status: 'completed' });

      await expect(service.finalizar(pagoBase(), 'completed')).resolves.toEqual({
        newStatus: 'completed',
        transitionApplied: false,
      });
      expect(outbox.guardarTransaccional).not.toHaveBeenCalled();
      expect(qr.commitTransaction).toHaveBeenCalled();
    });

    it('trata un affected ausente como 0 y conserva el estado del pago', async () => {
      qbResultado = { affected: undefined };
      paymentRepo.findOneBy.mockResolvedValueOnce(null);

      await expect(service.finalizar(pagoBase(), 'completed')).resolves.toEqual({
        newStatus: 'pending',
        transitionApplied: false,
      });
    });

    it('hace rollback y relanza si falla la transacción', async () => {
      qbError = new Error('base caída');
      await expect(service.finalizar(pagoBase(), 'completed')).rejects.toThrow('base caída');
      expect(qr.rollbackTransaction).toHaveBeenCalled();
      expect(qr.commitTransaction).not.toHaveBeenCalled();
      expect(qr.release).toHaveBeenCalled();
    });

    it('tolera errores de Odoo y del WebSocket sin fallar la finalización', async () => {
      cb.actualizarRegistroOdoo.mockRejectedValueOnce(new Error('odoo caído'));
      const primero = await service.finalizar(pagoBase(), 'completed');
      expect(primero.transitionApplied).toBe(true);

      cb.actualizarRegistroOdoo.mockRejectedValueOnce('odoo texto');
      gateway.notificarPagoCompletado.mockImplementationOnce(() => {
        throw new Error('ws caído');
      });
      const segundo = await service.finalizar(pagoBase(), 'completed');
      expect(segundo.transitionApplied).toBe(true);

      gateway.notificarPagoCompletado.mockImplementationOnce(() => {
        throw 'ws texto';
      });
      await expect(service.finalizar(pagoBase(), 'failed')).resolves.toEqual({
        newStatus: 'failed',
        transitionApplied: true,
      });
    });
  });
});
