import { ConflictException, NotFoundException } from '@nestjs/common';
import { StaticQrPaymentService } from './static-qr-payment.service';

const crearQb = (affected: number) => ({
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  execute: jest.fn().mockResolvedValue({ affected }),
});

const itemBase = {
  id: 1,
  enzonaTransactionId: 'tx-1',
  amount: 100,
  currency: 'CUP',
  status: 'unassigned',
  paymentId: null,
  orderId: null,
  rawPayload: null,
  notes: null,
  claimedAt: null,
  claimedBy: null,
};

const pagoBase = {
  id: 5,
  orderId: 10,
  amount: 100,
  currency: 'CUP',
  method: 'enzona_qr_statico',
  status: 'pending',
  enzonaTransactionId: null,
  metadata: { items: [{ productId: 1, quantity: 1, price: 100 }] },
};

describe('StaticQrPaymentService', () => {
  let service: StaticQrPaymentService;
  let colaQb: any[];
  let mockRepo: {
    createQueryBuilder: jest.Mock;
    findOneBy: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
    create: jest.Mock;
  };
  let mockPaymentRepo: {
    findOne: jest.Mock;
    findOneBy: jest.Mock;
    update: jest.Mock;
  };
  let mockVerification: { finalizar: jest.Mock };

  beforeEach(() => {
    colaQb = [];
    mockRepo = {
      createQueryBuilder: jest.fn(() => colaQb.shift() ?? crearQb(0)),
      findOneBy: jest.fn(),
      save: jest.fn().mockImplementation(async (data: any) => data),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockImplementation((data: any) => data),
    };
    mockPaymentRepo = {
      findOne: jest.fn(),
      findOneBy: jest.fn(),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    mockVerification = { finalizar: jest.fn().mockResolvedValue({ transitionApplied: true }) };

    service = new StaticQrPaymentService(
      mockRepo as any,
      mockPaymentRepo as any,
      mockVerification as any,
    );
  });

  describe('asignar (claim atómico)', () => {
    it('debe rechazar si otro operador ya asignó el pago (lease perdido)', async () => {
      colaQb.push(crearQb(0));
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase, status: 'assigned' });

      await expect(service.asignar(1, 10)).rejects.toThrow('ya fue asignado');
      expect(mockPaymentRepo.findOne).not.toHaveBeenCalled();
    });

    it('debe rechazar si el pago está ignorado', async () => {
      colaQb.push(crearQb(0));
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase, status: 'ignored' });

      await expect(service.asignar(1, 10)).rejects.toThrow('fue ignorado');
    });

    it('debe rechazar con 409 si el lease está vivo en otro proceso', async () => {
      colaQb.push(crearQb(0));
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase, status: 'unassigned' });

      await expect(service.asignar(1, 10)).rejects.toThrow('siendo asignado');
    });

    it('debe rechazar con 404 si el pago no existe', async () => {
      colaQb.push(crearQb(0));
      mockRepo.findOneBy.mockResolvedValueOnce(null);

      await expect(service.asignar(1, 10)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('debe liberar el lease si la asignación falla después de reclamar', async () => {
      colaQb.push(crearQb(1)); // claim
      colaQb.push(crearQb(1)); // liberar
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase });
      mockPaymentRepo.findOne.mockResolvedValueOnce(null); // la orden no tiene pago QR estático

      await expect(service.asignar(1, 10)).rejects.toBeInstanceOf(ConflictException);
      expect(mockRepo.createQueryBuilder).toHaveBeenCalledTimes(2);
      expect(mockVerification.finalizar).not.toHaveBeenCalled();
    });

    it('debe completar el pago y cerrar el lease en el flujo feliz', async () => {
      colaQb.push(crearQb(1)); // claim
      colaQb.push(crearQb(1)); // marcarAsignado
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase });
      mockPaymentRepo.findOne.mockResolvedValueOnce({ ...pagoBase });

      const resultado = await service.asignar(1, 10, { actor: 'admin@test.cu' });

      expect(resultado).toEqual({ paymentId: 5, orderId: 10, status: 'completed' });
      expect(mockVerification.finalizar).toHaveBeenCalledTimes(1);
      expect(mockPaymentRepo.update).toHaveBeenCalledWith(
        5,
        expect.objectContaining({ enzonaTransactionId: 'tx-1' }),
      );
      expect(mockRepo.createQueryBuilder).toHaveBeenCalledTimes(2);
    });

    it('debe rechazar si el lease se perdió antes del cierre (marcarAsignado affected 0)', async () => {
      colaQb.push(crearQb(1)); // claim
      colaQb.push(crearQb(0)); // marcarAsignado pierde el lease
      colaQb.push(crearQb(1)); // liberar
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase });
      mockPaymentRepo.findOne.mockResolvedValueOnce({ ...pagoBase });

      await expect(service.asignar(1, 10)).rejects.toThrow('reclamado por otra operación');
    });
  });

  describe('ignorar', () => {
    it('debe marcar el pago como ignorado con UPDATE condicional', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase });
      colaQb.push(crearQb(1));

      const resultado = await service.ignorar(1, { reason: 'no reconocido', actor: 'admin' });

      expect(resultado).toEqual({ id: 1, status: 'ignored' });
    });

    it('debe rechazar si ya fue asignado', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase, status: 'assigned' });

      await expect(service.ignorar(1)).rejects.toThrow('ya fue asignado');
      expect(mockRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('debe rechazar si otro operador lo está asignando', async () => {
      mockRepo.findOneBy
        .mockResolvedValueOnce({ ...itemBase }) // lectura inicial
        .mockResolvedValueOnce({ ...itemBase }); // relectura tras affected 0
      colaQb.push(crearQb(0));

      await expect(service.ignorar(1)).rejects.toThrow('siendo asignado');
    });
  });

  describe('registrarRecibido (idempotente por transaction_id)', () => {
    it('debe re-aplicar el estado cuando el INSERT choca con el UNIQUE', async () => {
      const existente = { ...itemBase, status: 'unassigned', paymentId: null };
      const duplicado: any = new Error('duplicate key value violates unique constraint');
      duplicado.code = '23505';
      mockRepo.findOneBy
        .mockResolvedValueOnce(null) // no existía
        .mockResolvedValueOnce(existente); // aparece tras el 23505
      mockRepo.save
        .mockRejectedValueOnce(duplicado)
        .mockImplementationOnce(async (data: any) => data);

      const resultado = await service.registrarRecibido({
        transactionId: 'tx-1',
        amount: 100,
        status: 'assigned',
        paymentId: 5,
        orderId: 10,
      });

      expect(resultado).toMatchObject({ status: 'assigned', paymentId: 5, orderId: 10 });
      expect(mockRepo.save).toHaveBeenCalledTimes(2);
    });

    it('rechaza un transaction_id vacío o ausente', async () => {
      await expect(service.registrarRecibido({ transactionId: '   ' })).rejects.toBeInstanceOf(
        ConflictException,
      );
      await expect(service.registrarRecibido({} as any)).rejects.toBeInstanceOf(ConflictException);
      expect(mockRepo.findOneBy).not.toHaveBeenCalled();
    });

    it('actualiza todos los campos de un pago existente cuando se envían', async () => {
      const existente = { ...itemBase, status: 'unassigned', paymentId: null, orderId: null };
      mockRepo.findOneBy.mockResolvedValueOnce(existente);

      const resultado = await service.registrarRecibido({
        transactionId: ' tx-1 ',
        status: 'assigned',
        paymentId: 5,
        orderId: 10,
        amount: 99,
        notes: 'nota',
        rawPayload: { ok: true },
      });

      expect(resultado).toMatchObject({
        status: 'assigned',
        paymentId: 5,
        orderId: 10,
        amount: 99,
        notes: 'nota',
        rawPayload: { ok: true },
      });
    });

    it('no modifica un pago existente si el reintento no trae campos', async () => {
      const existente = { ...itemBase, status: 'ignored', paymentId: 5, orderId: 10, notes: 'n' };
      mockRepo.findOneBy.mockResolvedValueOnce(existente);

      await service.registrarRecibido({ transactionId: 'tx-1' });

      expect(existente).toMatchObject({ status: 'ignored', paymentId: 5, orderId: 10, notes: 'n' });
    });

    it('crea un pago nuevo con los valores por defecto', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);

      await service.registrarRecibido({ transactionId: 'tx-nuevo' });

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          enzonaTransactionId: 'tx-nuevo',
          amount: null,
          currency: 'CUP',
          vendorIdentityCode: null,
          merchantOpId: null,
          rawPayload: null,
          status: 'unassigned',
          paymentId: null,
          orderId: null,
          notes: null,
          receivedAt: expect.any(Date),
        }),
      );
    });

    it('normaliza la moneda a mayúsculas y conserva los campos opcionales', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      mockRepo.save.mockImplementationOnce(async (data: any) => data);

      const resultado = await service.registrarRecibido({
        transactionId: 'tx-2',
        amount: 50,
        currency: 'usd',
        vendorIdentityCode: 'V1',
        merchantOpId: 'M1',
        rawPayload: { a: 1 },
        status: 'assigned',
        paymentId: 5,
        orderId: 10,
        notes: 'ok',
      });

      expect(resultado).toMatchObject({ currency: 'USD', amount: 50, status: 'assigned' });
    });

    it('relanza errores de guardado que no son de clave duplicada', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      mockRepo.save.mockRejectedValueOnce(new Error('disco lleno'));

      await expect(service.registrarRecibido({ transactionId: 'tx-3' })).rejects.toThrow(
        'disco lleno',
      );
    });

    it('relanza el 23505 si la fila ya no aparece en la relectura', async () => {
      const duplicado: any = new Error('duplicate key');
      duplicado.code = '23505';
      mockRepo.findOneBy.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
      mockRepo.save.mockRejectedValueOnce(duplicado);

      await expect(service.registrarRecibido({ transactionId: 'tx-4' })).rejects.toBe(
        duplicado,
      );
    });

    it('re-aplica solo los campos presentes en el ganador tras un 23505', async () => {
      const existente = { ...itemBase, status: 'unassigned', paymentId: null, orderId: null };
      const duplicado: any = new Error('duplicate key');
      duplicado.code = '23505';
      mockRepo.findOneBy.mockResolvedValueOnce(null).mockResolvedValueOnce(existente);
      mockRepo.save
        .mockRejectedValueOnce(duplicado)
        .mockImplementationOnce(async (data: any) => data);

      const resultado = await service.registrarRecibido({ transactionId: 'tx-5' });

      expect(resultado).toMatchObject({ status: 'unassigned', paymentId: null, orderId: null });
      expect(mockRepo.save).toHaveBeenCalledTimes(2);
    });
  });

  describe('consultas', () => {
    it('listarPendientes filtra por unassigned y ordena por fecha descendente', async () => {
      await service.listarPendientes();
      expect(mockRepo.find).toHaveBeenCalledWith({
        where: { status: 'unassigned' },
        order: { receivedAt: 'DESC' },
      });
    });

    it('listarRecientes usa 50 por defecto y respeta el límite indicado', async () => {
      await service.listarRecientes();
      expect(mockRepo.find).toHaveBeenCalledWith({ order: { receivedAt: 'DESC' }, take: 50 });
      await service.listarRecientes(10);
      expect(mockRepo.find).toHaveBeenLastCalledWith({ order: { receivedAt: 'DESC' }, take: 10 });
    });

    it('estaIgnorada distingue ignorado, otro estado y pago inexistente', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase, status: 'ignored' });
      await expect(service.estaIgnorada('tx-1')).resolves.toBe(true);
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase, status: 'assigned' });
      await expect(service.estaIgnorada('tx-1')).resolves.toBe(false);
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.estaIgnorada('tx-1')).resolves.toBe(false);
    });
  });

  describe('asignar — ramas restantes', () => {
    it('cierra la asignación sin finalizar si el pago ya está completado', async () => {
      colaQb.push(crearQb(1)); // claim
      colaQb.push(crearQb(1)); // marcarAsignado
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase });
      mockPaymentRepo.findOne.mockResolvedValueOnce({ ...pagoBase, status: 'completed' });

      const resultado = await service.asignar(1, 10);

      expect(resultado).toEqual({ paymentId: 5, orderId: 10, status: 'completed' });
      expect(mockVerification.finalizar).not.toHaveBeenCalled();
    });

    it('rechaza pagos failed o refunded y libera el lease', async () => {
      for (const status of ['failed', 'refunded']) {
        colaQb.length = 0;
        mockRepo.findOneBy.mockReset();
        mockPaymentRepo.findOne.mockReset();
        mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase });
        mockPaymentRepo.findOne.mockResolvedValueOnce({ ...pagoBase, status });
        colaQb.push(crearQb(1), crearQb(1)); // claim + liberar

        await expect(service.asignar(1, 10)).rejects.toThrow(`estado "${status}"`);
      }
    });

    it('rechaza una orden ya vinculada a otra transacción', async () => {
      colaQb.push(crearQb(1), crearQb(1));
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase });
      mockPaymentRepo.findOne.mockResolvedValueOnce({ ...pagoBase, enzonaTransactionId: 'otra-tx' });

      await expect(service.asignar(1, 10)).rejects.toThrow('ya está vinculada a otra transacción');
    });

    it('rechaza un monto distinto sin force y lo permite con force', async () => {
      colaQb.push(crearQb(1), crearQb(1));
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase, amount: 90 });
      mockPaymentRepo.findOne.mockResolvedValueOnce({ ...pagoBase });

      await expect(service.asignar(1, 10)).rejects.toThrow('no coincide con la orden');

      colaQb.push(crearQb(1), crearQb(1));
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase, amount: 90 });
      mockPaymentRepo.findOne.mockResolvedValueOnce({ ...pagoBase });

      const resultado = await service.asignar(1, 10, { force: true, actor: 'admin' });

      expect(resultado.status).toBe('completed');
      expect(mockPaymentRepo.update).toHaveBeenCalledWith(
        5,
        expect.objectContaining({
          metadata: expect.objectContaining({
            qrStaticAssignment: expect.objectContaining({ forced: true, actor: 'admin' }),
          }),
        }),
      );
    });

    it('acepta monto desconocido y metadata nula', async () => {
      colaQb.push(crearQb(1), crearQb(1));
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase, amount: null });
      mockPaymentRepo.findOne.mockResolvedValueOnce({
        ...pagoBase,
        metadata: null,
      });

      await expect(service.asignar(1, 10)).resolves.toMatchObject({ status: 'completed' });
    });

    it('tolera transitionApplied=false si el pago ya figura completado', async () => {
      colaQb.push(crearQb(1), crearQb(1));
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase });
      mockPaymentRepo.findOne.mockResolvedValueOnce({ ...pagoBase });
      mockVerification.finalizar.mockResolvedValueOnce({ transitionApplied: false });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce({ id: 5, status: 'completed' });

      await expect(service.asignar(1, 10)).resolves.toMatchObject({ status: 'completed' });
    });

    it('rechaza si transitionApplied=false y el pago no quedó completado', async () => {
      colaQb.push(crearQb(1), crearQb(1));
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase });
      mockPaymentRepo.findOne.mockResolvedValueOnce({ ...pagoBase });
      mockVerification.finalizar.mockResolvedValueOnce({ transitionApplied: false });
      mockPaymentRepo.findOneBy.mockResolvedValueOnce({ id: 5, status: 'pending' });

      await expect(service.asignar(1, 10)).rejects.toThrow('No se pudo completar el pago');
    });

    it('libera el lease aunque el UPDATE de liberación falle', async () => {
      colaQb.push(crearQb(1));
      colaQb.push({
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute: jest.fn().mockRejectedValue(new Error('db caída')),
      });
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase });
      mockPaymentRepo.findOne.mockResolvedValueOnce(null);

      await expect(service.asignar(1, 10)).rejects.toThrow('no tiene un pago por QR estático');
    });

    it('propaga NotFound si la fila desaparece justo después del claim', async () => {
      colaQb.push(crearQb(1));
      mockRepo.findOneBy.mockResolvedValueOnce(null);

      await expect(service.asignar(1, 10)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('ignorar — ramas restantes', () => {
    it('rechaza con 404 si el pago no existe', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.ignorar(99)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('usa las notas previas o el texto por defecto según el motivo', async () => {
      const conNotas = crearQb(1);
      colaQb.push(conNotas);
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase, notes: 'nota previa' });

      await service.ignorar(1, { reason: '   ' });
      expect(conNotas.set).toHaveBeenCalledWith(
        expect.objectContaining({ notes: 'nota previa', assignedBy: null }),
      );

      const sinNotas = crearQb(1);
      colaQb.push(sinNotas);
      mockRepo.findOneBy.mockResolvedValueOnce({ ...itemBase, notes: null });

      await service.ignorar(1);
      expect(sinNotas.set).toHaveBeenCalledWith(
        expect.objectContaining({ notes: 'Ignorado por el administrador' }),
      );
    });

    it('rechaza si tras un affected=0 el pago quedó asignado', async () => {
      mockRepo.findOneBy
        .mockResolvedValueOnce({ ...itemBase })
        .mockResolvedValueOnce({ ...itemBase, status: 'assigned' });
      colaQb.push(crearQb(0));

      await expect(service.ignorar(1)).rejects.toThrow('ya fue asignado');
    });

    it('trata un affected ausente como 0', async () => {
      mockRepo.findOneBy
        .mockResolvedValueOnce({ ...itemBase })
        .mockResolvedValueOnce(null);
      colaQb.push(crearQb(undefined as any));

      await expect(service.ignorar(1)).rejects.toThrow('siendo asignado');
    });
  });
});
