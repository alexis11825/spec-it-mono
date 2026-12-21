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
  });
});
