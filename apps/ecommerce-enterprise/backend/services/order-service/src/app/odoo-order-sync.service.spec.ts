import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { OdooOrderSyncService } from './odoo-order-sync.service';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { OdooService } from '@project/odoo-client';
import { RedisService, EventChannels } from '@project/redis';

describe('OdooOrderSyncService', () => {
  let service: OdooOrderSyncService;
  let orderRepoMock: any;
  let itemRepoMock: any;
  let odooServiceMock: any;
  let redisServiceMock: any;
  let configServiceMock: any;

  beforeEach(async () => {
    orderRepoMock = {
      findOne: jest.fn(),
      find: jest.fn(),
    };
    itemRepoMock = {};
    odooServiceMock = {
      searchRead: jest.fn(),
      createRecord: jest.fn(),
      executeMethod: jest.fn(),
    };
    redisServiceMock = {
      subscribeStream: jest.fn(),
      get: jest.fn(),
      set: jest.fn(),
    };
    configServiceMock = {
      get: jest.fn((key: string, defaultValue: any) => defaultValue),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OdooOrderSyncService,
        { provide: getRepositoryToken(Order), useValue: orderRepoMock },
        { provide: getRepositoryToken(OrderItem), useValue: itemRepoMock },
        { provide: OdooService, useValue: odooServiceMock },
        { provide: RedisService, useValue: redisServiceMock },
        { provide: ConfigService, useValue: configServiceMock },
      ],
    }).compile();

    service = module.get<OdooOrderSyncService>(OdooOrderSyncService);
    (service as any).logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  });

  it('debería estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('onModuleInit', () => {
    it('debería suscribirse al stream de Redis', async () => {
      await service.onModuleInit();
      expect(redisServiceMock.subscribeStream).toHaveBeenCalledWith(
        EventChannels.PAYMENT_COMPLETED,
        'odoo-order-sync',
        expect.any(Function),
      );
    });
  });

  describe('sincronizarOrdenPagada', () => {
    const payload = { orderId: 1, transactionId: 'tx-123', status: 'paid' };

    it('debería ignorar la sincronización si ya existe en Redis (dedup)', async () => {
      redisServiceMock.get.mockResolvedValue('1');
      await service.sincronizarOrdenPagada(payload);
      expect(orderRepoMock.findOne).not.toHaveBeenCalled();
    });

    it('debería no sincronizar si la orden no existe', async () => {
      redisServiceMock.get.mockResolvedValue(null);
      orderRepoMock.findOne.mockResolvedValue(null);
      await service.sincronizarOrdenPagada(payload);
      expect(odooServiceMock.createRecord).not.toHaveBeenCalled();
    });

    it('debería no sincronizar si la orden no está pagada', async () => {
      redisServiceMock.get.mockResolvedValue(null);
      orderRepoMock.findOne.mockResolvedValue({ id: 1, status: 'pending', items: [] });
      await service.sincronizarOrdenPagada(payload);
      expect(odooServiceMock.createRecord).not.toHaveBeenCalled();
    });

    it('debería sincronizar correctamente y guardar en dedup', async () => {
      redisServiceMock.get.mockResolvedValue(null);
      const mockOrder = { id: 1, status: 'paid', createdAt: new Date(), items: [{ productId: 1, quantity: 2, price: 10, nombre: 'Test' }] };
      orderRepoMock.findOne.mockResolvedValue(mockOrder);
      
      odooServiceMock.searchRead.mockResolvedValue([{ id: 1, name: 'Partner' }]); // Partner resolve
      odooServiceMock.createRecord.mockResolvedValue({ id: 100 }); // Sale order create

      await service.sincronizarOrdenPagada(payload);

      expect(odooServiceMock.createRecord).toHaveBeenCalledWith('sale.order', expect.any(Object));
      expect(odooServiceMock.createRecord).toHaveBeenCalledWith('sale.order.line', expect.any(Object));
      expect(redisServiceMock.set).toHaveBeenCalledWith(`order:odoo-sync:${payload.orderId}`, '1', 86400);
    });

    it('debería encolar reintento si falla la sincronización', async () => {
      redisServiceMock.get.mockResolvedValue(null);
      const mockOrder = { id: 1, status: 'paid', createdAt: new Date(), items: [] };
      orderRepoMock.findOne.mockResolvedValue(mockOrder);
      odooServiceMock.searchRead.mockResolvedValue([{ id: 1, name: 'Partner' }]);
      odooServiceMock.createRecord.mockRejectedValue(new Error('Odoo DB Error'));

      await service.sincronizarOrdenPagada(payload);

      expect(redisServiceMock.set).toHaveBeenCalledWith(
        `order:odoo-retry:${payload.orderId}`,
        JSON.stringify({ orderId: 1, attempt: 1 }),
        86400 * 3
      );
    });
  });

  describe('procesarReintentosSincronizacion', () => {
    it('debería procesar órdenes pendientes y retornar métricas', async () => {
      orderRepoMock.find.mockResolvedValue([
        { id: 1, status: 'paid', items: [] },
      ]);
      redisServiceMock.get.mockResolvedValue(null); // No sincronizada
      odooServiceMock.searchRead.mockResolvedValue([{ id: 1, name: 'Partner' }]);
      odooServiceMock.createRecord.mockResolvedValue({ id: 100 });

      const result = await service.procesarReintentosSincronizacion();

      expect(result).toEqual({ procesados: 1, exitosos: 1, fallidos: 0 });
    });
  });
});