import { Test, TestingModule } from '@nestjs/testing';
import { InventorySyncService } from '../inventory-sync.service';
import { CircuitBreakerService } from '../circuit-breaker.service';
import { OdooService } from '@project/odoo-client';
import { RedisService } from '@project/redis';
import { InventoryItem } from '../inventory-item.entity';
import { StockReservation } from '../stock-reservation.entity';
import { DlqMensaje } from '../dlq-mensaje.entity';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { OutboxService } from '@project/outbox';
import { EventChannels } from '@project/redis';
import { DataSource, QueryRunner } from 'typeorm';

const mockRepo = {
  findOneBy: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  createQueryBuilder: jest.fn(),
};

const mockReservationRepo = {
  find: jest.fn().mockResolvedValue([]),
};

const mockDlqRepo = {
  save: jest.fn().mockResolvedValue(undefined),
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn().mockResolvedValue(null),
  update: jest.fn().mockResolvedValue({ affected: 1 }),
};

const mockUpdateQb = {
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  setParameters: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  execute: jest.fn().mockResolvedValue({ affected: 1 }),
};

const mockQueryRunner = {
  connect: jest.fn().mockResolvedValue(undefined),
  startTransaction: jest.fn().mockResolvedValue(undefined),
  commitTransaction: jest.fn().mockResolvedValue(undefined),
  rollbackTransaction: jest.fn().mockResolvedValue(undefined),
  release: jest.fn().mockResolvedValue(undefined),
  manager: {
    createQueryBuilder: jest.fn().mockReturnValue(mockUpdateQb),
    findOneBy: jest.fn().mockResolvedValue(null),
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn((_, data) => data),
    save: jest.fn().mockResolvedValue(true),
  },
};

const mockDataSource = {
  createQueryRunner: jest.fn().mockReturnValue(mockQueryRunner),
};

const mockOdoo = {
  searchRead: jest.fn(),
  updateRecord: jest.fn(),
  createRecord: jest.fn(),
  executeMethod: jest.fn(),
};

const mockRedis = {
  subscribe: jest.fn(),
  subscribeStream: jest.fn().mockResolvedValue(undefined),
  publish: jest.fn(),
  xadd: jest.fn().mockResolvedValue(undefined),
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue(undefined),
  del: jest.fn().mockResolvedValue(undefined),
  keys: jest.fn().mockResolvedValue([]),
  setNx: jest.fn().mockResolvedValue(true),
};

const mockOutbox = {
  guardar: jest.fn().mockResolvedValue(undefined),
  guardarTransaccional: jest.fn().mockResolvedValue('outbox-id'),
};

const mockConfigService = {
  get: jest.fn((key: string, defaultValue: any) => defaultValue),
};

describe('InventorySyncService', () => {
  let service: InventorySyncService;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(mockUpdateQb);
    mockUpdateQb.execute.mockResolvedValue({ affected: 1 });
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InventorySyncService,
        { provide: getRepositoryToken(InventoryItem), useValue: mockRepo },
        { provide: getRepositoryToken(StockReservation), useValue: mockReservationRepo },
        { provide: getRepositoryToken(DlqMensaje), useValue: mockDlqRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: OdooService, useValue: mockOdoo },
        { provide: RedisService, useValue: mockRedis },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: CircuitBreakerService, useValue: {} },
        { provide: OutboxService, useValue: mockOutbox },
      ],
    }).compile();

    service = module.get<InventorySyncService>(InventorySyncService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll / findByProductId', () => {
    it('findAll should return all items', async () => {
      mockRepo.find.mockResolvedValueOnce([{ id: 1, productId: 10 }]);
      const result = await service.findAll();
      expect(result).toEqual([{ id: 1, productId: 10 }]);
    });

    it('findByProductId should return item by productId', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ id: 1, productId: 10 });
      const result = await service.findByProductId(10);
      expect(result).toEqual({ id: 1, productId: 10 });
    });
  });

  describe('handlePaymentCompleted', () => {
    it('should skip if already processed (Redis dedup)', async () => {
      mockRedis.get.mockResolvedValueOnce('1');
      (service as any).fetchOrderItems = jest.fn();

      await (service as any).handlePaymentCompleted({
        orderId: 99,
        transactionId: 'tx123',
        status: 'paid',
      });

      expect((service as any).fetchOrderItems).not.toHaveBeenCalled();
    });

    it('should fetch order items when payload has no items', async () => {
      mockRedis.get.mockResolvedValue(null);
      mockRedis.setNx.mockResolvedValue(true);
      (service as any).fetchOrderItems = jest.fn().mockResolvedValue([
        { productId: 5, quantity: 2 },
      ]);
      (service as any).deducirConReintentosOdoo = jest.fn().mockResolvedValue('ok');

      await (service as any).handlePaymentCompleted({
        orderId: 99,
        transactionId: 'tx123',
        status: 'paid',
        items: undefined,
      });

      expect((service as any).fetchOrderItems).toHaveBeenCalledWith(99);
      expect((service as any).deducirConReintentosOdoo).toHaveBeenCalledWith(5, 2);
    });
  });

  describe('handleOrderCreated', () => {
    it('should reserve stock and publish inventory.reserved via outbox', async () => {
      mockUpdateQb.execute.mockResolvedValue({ affected: 1 });

      await (service as any).handleOrderCreated({
        orderId: 1,
        items: [{ productId: 3, quantity: 2, price: 50 }],
      });

      expect(mockQueryRunner.manager.createQueryBuilder).toHaveBeenCalled();
      expect(mockOutbox.guardarTransaccional).toHaveBeenCalledWith(
        mockQueryRunner,
        EventChannels.INVENTORY_RESERVED,
        expect.objectContaining({ orderId: 1, exito: true }),
      );
    });

    it('no vuelve a reservar si la orden ya tiene reservas (evento reentregado)', async () => {
      mockQueryRunner.manager.findOne.mockResolvedValueOnce({ id: 1, orderId: 1 });

      await (service as any).handleOrderCreated({
        orderId: 1,
        items: [{ productId: 3, quantity: 2, price: 50 }],
      });

      expect(mockQueryRunner.manager.createQueryBuilder).not.toHaveBeenCalled();
      expect(mockQueryRunner.commitTransaction).not.toHaveBeenCalled();
      expect(mockOutbox.guardarTransaccional).not.toHaveBeenCalled();
    });

    it('hace rollback total y publica fallo si no hay stock (sin reservas parciales)', async () => {
      mockQueryRunner.manager.findOne.mockResolvedValueOnce(null);
      mockUpdateQb.execute.mockResolvedValueOnce({ affected: 0 });

      await (service as any).handleOrderCreated({
        orderId: 2,
        items: [{ productId: 3, quantity: 2, price: 50 }],
      });

      expect(mockQueryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.commitTransaction).not.toHaveBeenCalled();
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        EventChannels.INVENTORY_RESERVED,
        expect.objectContaining({ orderId: 2, exito: false }),
      );
    });
  });

  describe('handlePaymentCompleted — protección contra sobreventa', () => {
    it('no marca el pago como procesado y manda a DLQ si la deducción no afecta filas', async () => {
      mockRedis.setNx.mockResolvedValueOnce(true);
      mockRedis.get.mockResolvedValue(null);
      mockQueryRunner.manager.find.mockResolvedValueOnce([
        { orderId: 7, productId: 3, quantity: 1, status: 'reserved' },
      ]);
      mockQueryRunner.manager.count.mockResolvedValueOnce(0);
      mockUpdateQb.execute.mockResolvedValueOnce({ affected: 0 });

      await (service as any).handlePaymentCompleted({
        orderId: 7,
        transactionId: 'tx-7',
        status: 'completed',
        items: [{ productId: 3, quantity: 1 }],
      });

      expect(mockQueryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.commitTransaction).not.toHaveBeenCalled();
      expect(mockDlqRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'stock_oversold', orderId: 7, productId: 3 }),
      );
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        EventChannels.INVENTORY_FAILED,
        expect.objectContaining({ orderId: 7 }),
      );
      // No se marca como procesado: queda para conciliación manual.
      expect(mockRedis.set).not.toHaveBeenCalledWith(
        expect.stringContaining('paid-order:7'),
        expect.anything(),
        expect.anything(),
      );
    });

    it('una deducción que respeta la reserva descuenta disponible y reservado juntos', async () => {
      mockRedis.setNx.mockResolvedValue(true);
      mockQueryRunner.manager.find.mockResolvedValueOnce([
        { orderId: 8, productId: 4, quantity: 2, status: 'reserved' },
      ]);
      mockQueryRunner.manager.count.mockResolvedValueOnce(0);
      (service as any).deducirConReintentosOdoo = jest.fn().mockResolvedValue('skipped');
      (service as any).ajustarPendienteOdoo = jest.fn().mockResolvedValue(undefined);

      await (service as any).handlePaymentCompleted({
        orderId: 8,
        transactionId: 'tx-8',
        status: 'completed',
        items: [{ productId: 4, quantity: 2 }],
      });

      const setArg = mockQueryRunner.manager.createQueryBuilder.mock.results[0].value.set.mock
        .calls[0][0];
      expect(setArg.stockDisponible).toEqual(expect.any(Function));
      expect(setArg.stockReservado).toEqual(expect.any(Function));
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
    });
  });

  describe('syncWithOdoo — no pisa reservas ni resucita stock vendido', () => {
    it('calcula disponible como quant Odoo menos el delta pendiente y no toca stockReservado', async () => {
      (service as any).getAl4LocationId = jest.fn().mockResolvedValue(10);
      (service as any).cb = {
        buscarRegistrosOdoo: jest.fn().mockResolvedValue([
          { product_id: [500], quantity: 5, inventory_quantity: 5 },
        ]),
        httpGet: jest.fn().mockResolvedValue({
          data: [{ id: 50, odooId: 500 }],
        }),
      };
      mockRepo.find.mockResolvedValueOnce([{ productId: 50 }]);

      await service.syncWithOdoo();

      const setArg = mockUpdateQb.set.mock.calls[0][0];
      expect(setArg.stockDisponible).toEqual(expect.any(Function));
      expect(setArg.stockDisponible()).toContain('stock_pendiente_odoo');
      expect(setArg).not.toHaveProperty('stockReservado');
      expect(mockUpdateQb.setParameters).toHaveBeenCalledWith({ odooQty: 5 });
      expect(mockUpdateQb.where).toHaveBeenCalledWith('product_id = :localId', { localId: 50 });
    });
  });

  describe('handlePaymentRefunded', () => {
    beforeEach(() => {
      mockReservationRepo.find.mockResolvedValue([
        { orderId: 1, productId: 5, quantity: 2 },
      ]);
      mockRepo.findOneBy.mockResolvedValue({ productId: 5, stockDisponible: 12 });
      mockRedis.setNx.mockResolvedValue(true);
      (service as any).updateProductStock = jest.fn().mockResolvedValue(undefined);
    });

    it('repone stock local y llama a Odoo por cada item del pago', async () => {
      (service as any).restaurarConReintentosOdoo = jest.fn().mockResolvedValue('ok');

      await (service as any).handlePaymentRefunded({
        orderId: 1,
        paymentId: 77,
        items: [{ productId: 5, quantity: 2 }],
      });

      expect((service as any).restaurarConReintentosOdoo).toHaveBeenCalledWith(5, 2, 77);
      expect(mockUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({ stockDisponible: expect.any(Function) }),
      );
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
      expect((service as any).updateProductStock).toHaveBeenCalledWith(5, 12);
    });

    it('cancela la deducción Odoo pendiente y no repone en Odoo si nunca se descontó', async () => {
      (service as any).restaurarConReintentosOdoo = jest.fn().mockResolvedValue('ok');
      mockRedis.get.mockImplementation(async (key: string) =>
        String(key).startsWith('inventory:odoo-retry:')
          ? JSON.stringify({ orderId: 1, productId: 5, quantity: 2 })
          : null,
      );

      await (service as any).handlePaymentRefunded({
        orderId: 1,
        paymentId: 77,
        items: [{ productId: 5, quantity: 2 }],
      });

      expect(mockRedis.del).toHaveBeenCalledWith('inventory:odoo-retry:1:5');
      expect((service as any).restaurarConReintentosOdoo).not.toHaveBeenCalled();
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
    });

    it('no repone stock si el pago nunca dedujo stock (sin reservas deducted)', async () => {
      mockReservationRepo.find.mockResolvedValue([]);
      (service as any).restaurarConReintentosOdoo = jest.fn().mockResolvedValue('ok');

      await (service as any).handlePaymentRefunded({
        orderId: 1,
        paymentId: 77,
        items: [{ productId: 5, quantity: 2 }],
      });

      expect((service as any).restaurarConReintentosOdoo).not.toHaveBeenCalled();
      expect(mockQueryRunner.commitTransaction).not.toHaveBeenCalled();
    });

    it('ignora un payment.refunded duplicado (dedup de Redis)', async () => {
      mockRedis.get.mockResolvedValueOnce('1');
      (service as any).restaurarConReintentosOdoo = jest.fn().mockResolvedValue('ok');

      await (service as any).handlePaymentRefunded({ orderId: 1, paymentId: 77 });

      expect((service as any).restaurarConReintentosOdoo).not.toHaveBeenCalled();
    });
  });
});
