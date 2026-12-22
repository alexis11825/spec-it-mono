import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { RedisService, EventChannels } from '@project/redis';
import { OutboxService } from '@project/outbox';
import { InventorySyncService } from '../inventory-sync.service';
import { CircuitBreakerService } from '../circuit-breaker.service';
import { InventoryItem } from '../inventory-item.entity';
import { StockReservation } from '../stock-reservation.entity';
import { DlqMensaje } from '../dlq-mensaje.entity';

const inventoryRepo: any = {
  findOneBy: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  createQueryBuilder: jest.fn(),
};
const reservationRepo: any = { find: jest.fn() };
const dlqRepo: any = { save: jest.fn(), find: jest.fn(), findOne: jest.fn(), update: jest.fn() };
const repoQb: any = {
  update: jest.fn(),
  set: jest.fn(),
  setParameters: jest.fn(),
  where: jest.fn(),
  andWhere: jest.fn(),
  getMany: jest.fn(),
  execute: jest.fn(),
};
const qrQb: any = {
  update: jest.fn(),
  set: jest.fn(),
  setParameters: jest.fn(),
  where: jest.fn(),
  execute: jest.fn(),
};
const queryRunner: any = {
  connect: jest.fn(),
  startTransaction: jest.fn(),
  commitTransaction: jest.fn(),
  rollbackTransaction: jest.fn(),
  release: jest.fn(),
  manager: {
    createQueryBuilder: jest.fn(),
    findOneBy: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  },
};
const dataSource: any = { createQueryRunner: jest.fn() };
const cb: any = {
  buscarRegistrosOdoo: jest.fn(),
  crearRegistroOdoo: jest.fn(),
  ejecutarMetodoOdoo: jest.fn(),
  httpGet: jest.fn(),
  httpPatch: jest.fn(),
  httpPost: jest.fn(),
};
const redis: any = {
  subscribeStream: jest.fn(),
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
  keys: jest.fn(),
  setNx: jest.fn(),
};
const outbox: any = { guardar: jest.fn(), guardarTransaccional: jest.fn() };
const config: any = { get: jest.fn() };

function mockHttp(responseBody: string, opts: { error?: boolean } = {}) {
  const http = require('http');
  const getSpy = jest.spyOn(http, 'get').mockImplementation((_url: string, onResp: any) => {
    const req: any = {
      onError: null as any,
      on(event: string, cb: any) {
        if (event === 'error') this.onError = cb;
        return this;
      },
    };
    process.nextTick(() => {
      if (opts.error) {
        req.onError?.(new Error('http caído'));
        return;
      }
      const resp: any = {
        onData: null as any,
        onEnd: null as any,
        on(event: string, handler: any) {
          if (event === 'data') this.onData = handler;
          if (event === 'end') this.onEnd = handler;
          return this;
        },
      };
      onResp(resp);
      resp.onData?.(responseBody);
      resp.onEnd?.();
    });
    return req;
  });
  return getSpy;
}

describe('InventorySyncService — cobertura de flujos', () => {
  let service: InventorySyncService;

  beforeEach(async () => {
    jest.resetAllMocks();

    for (const qb of [repoQb, qrQb]) {
      qb.update.mockReturnThis();
      qb.set.mockReturnThis();
      qb.setParameters.mockReturnThis();
      qb.where.mockReturnThis();
      qb.execute.mockResolvedValue({ affected: 1 });
    }
    repoQb.andWhere.mockReturnThis();
    repoQb.getMany.mockResolvedValue([]);

    inventoryRepo.findOneBy.mockResolvedValue(null);
    inventoryRepo.create.mockImplementation((dto: any) => dto);
    inventoryRepo.save.mockImplementation(async (dto: any) => dto);
    inventoryRepo.find.mockResolvedValue([]);
    inventoryRepo.createQueryBuilder.mockReturnValue(repoQb);

    reservationRepo.find.mockResolvedValue([]);
    dlqRepo.save.mockResolvedValue(undefined);
    dlqRepo.find.mockResolvedValue([]);
    dlqRepo.findOne.mockResolvedValue(null);
    dlqRepo.update.mockResolvedValue({ affected: 1 });

    queryRunner.connect.mockResolvedValue(undefined);
    queryRunner.startTransaction.mockResolvedValue(undefined);
    queryRunner.commitTransaction.mockResolvedValue(undefined);
    queryRunner.rollbackTransaction.mockResolvedValue(undefined);
    queryRunner.release.mockResolvedValue(undefined);
    queryRunner.manager.createQueryBuilder.mockReturnValue(qrQb);
    queryRunner.manager.findOneBy.mockResolvedValue(null);
    queryRunner.manager.findOne.mockResolvedValue(null);
    queryRunner.manager.find.mockResolvedValue([]);
    queryRunner.manager.count.mockResolvedValue(0);
    queryRunner.manager.create.mockImplementation((_cls: any, data: any) => data);
    queryRunner.manager.save.mockResolvedValue(true);
    dataSource.createQueryRunner.mockReturnValue(queryRunner);

    cb.buscarRegistrosOdoo.mockResolvedValue([]);
    cb.crearRegistroOdoo.mockResolvedValue(1);
    cb.ejecutarMetodoOdoo.mockResolvedValue(undefined);
    cb.httpGet.mockResolvedValue({ data: {} });
    cb.httpPatch.mockResolvedValue(undefined);
    cb.httpPost.mockResolvedValue(undefined);

    redis.subscribeStream.mockResolvedValue(undefined);
    redis.get.mockResolvedValue(null);
    redis.set.mockResolvedValue(undefined);
    redis.del.mockResolvedValue(undefined);
    redis.keys.mockResolvedValue([]);
    redis.setNx.mockResolvedValue(true);

    outbox.guardar.mockResolvedValue(undefined);
    outbox.guardarTransaccional.mockResolvedValue('outbox-id');
    config.get.mockImplementation((_key: string, defaultValue: any) => defaultValue);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InventorySyncService,
        { provide: getRepositoryToken(InventoryItem), useValue: inventoryRepo },
        { provide: getRepositoryToken(StockReservation), useValue: reservationRepo },
        { provide: getRepositoryToken(DlqMensaje), useValue: dlqRepo },
        { provide: DataSource, useValue: dataSource },
        { provide: CircuitBreakerService, useValue: cb },
        { provide: RedisService, useValue: redis },
        { provide: OutboxService, useValue: outbox },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();

    service = module.get(InventorySyncService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('onModuleInit y enrutamiento de mensajes', () => {
    it('se suscribe a los cinco canales y despacha cada mensaje a su handler', async () => {
      const spies = {
        handlePaymentCompleted: jest.fn().mockResolvedValue(undefined),
        handleOrderCreated: jest.fn().mockResolvedValue(undefined),
        handlePaymentFailed: jest.fn().mockResolvedValue(undefined),
        handleOrderCancelled: jest.fn().mockResolvedValue(undefined),
        handlePaymentRefunded: jest.fn().mockResolvedValue(undefined),
      };
      Object.entries(spies).forEach(([name, fn]) => ((service as any)[name] = fn));

      await service.onModuleInit();

      expect(redis.subscribeStream).toHaveBeenCalledTimes(5);
      const llamadas = redis.subscribeStream.mock.calls;
      const llamada = (canal: string) => llamadas.find((c: any[]) => c[0] === canal)!;
      expect(llamada(EventChannels.PAYMENT_COMPLETED)[1]).toBe('inventory-service');

      await llamada(EventChannels.PAYMENT_COMPLETED)[2]({ payload: JSON.stringify({ orderId: 1 }) });
      await llamada(EventChannels.ORDER_CREATED)[2]({ payload: JSON.stringify({ orderId: 2 }) });
      await llamada(EventChannels.PAYMENT_FAILED)[2]({ payload: JSON.stringify({ orderId: 3 }) });
      await llamada(EventChannels.ORDER_CANCELLED)[2]({ payload: JSON.stringify({ orderId: 4 }) });
      await llamada(EventChannels.PAYMENT_REFUNDED)[2]({ payload: JSON.stringify({ orderId: 5 }) });

      expect(spies.handlePaymentCompleted).toHaveBeenCalledWith({ orderId: 1 });
      expect(spies.handleOrderCreated).toHaveBeenCalledWith({ orderId: 2 });
      expect(spies.handlePaymentFailed).toHaveBeenCalledWith({ orderId: 3 });
      expect(spies.handleOrderCancelled).toHaveBeenCalledWith({ orderId: 4 });
      expect(spies.handlePaymentRefunded).toHaveBeenCalledWith({ orderId: 5 });
    });

    it('ignora canales desconocidos con un warning', async () => {
      const warn = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
      await (service as any).handleStreamMessage('desconocido', { payload: '{}' });
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('Canal desconocido'));
    });
  });

  describe('validateStock', () => {
    it('calcula disponible descontando reservas y clamp a 0', async () => {
      inventoryRepo.findOneBy
        .mockResolvedValueOnce({ productId: 1, stockDisponible: 10, stockReservado: 3 })
        .mockResolvedValueOnce({ productId: 2, stockDisponible: 2, stockReservado: 5 })
        .mockResolvedValueOnce(null);

      const resultado = await service.validateStock([
        { productId: 1, quantity: 8 },
        { productId: 2, quantity: 1 },
        { productId: 3, quantity: 0 },
      ]);

      expect(resultado).toEqual({
        valid: false,
        items: [
          { productId: 1, requested: 8, available: 7, sufficient: false },
          { productId: 2, requested: 1, available: 0, sufficient: false },
          { productId: 3, requested: 0, available: 0, sufficient: true },
        ],
      });
    });
  });

  describe('exportarCsv y findLowStock', () => {
    it('exporta solo cabecera si no hay items y no consulta productos', async () => {
      inventoryRepo.find.mockResolvedValueOnce([]);
      const spy = mockHttp('[]');

      const csv = await service.exportarCsv();

      expect(csv).toBe('product_id,nombre,stock_disponible,stock_reservado,stock_minimo,odoo_synced_at');
      expect(spy).not.toHaveBeenCalled();
    });

    it('exporta CSV escapando comas, comillas y saltos de línea con nombres del catálogo', async () => {
      const syncedAt = new Date('2026-11-01T10:00:00.000Z');
      inventoryRepo.find.mockResolvedValueOnce([
        {
          productId: 1,
          stockDisponible: 10,
          stockReservado: 2,
          stockMinimo: 5,
          odooSyncedAt: syncedAt,
        },
        {
          productId: 2,
          stockDisponible: 0,
          stockReservado: 0,
          stockMinimo: 1,
          odooSyncedAt: null,
        },
      ]);
      mockHttp(JSON.stringify([{ id: 1, nombre: 'Prod, "A"\n;1' }, { id: 3, nombre: 'Otro' }, { id: 4 }]));

      const csv = await service.exportarCsv();
      const filas = csv.split('\n');

      expect(filas[0]).toBe('product_id,nombre,stock_disponible,stock_reservado,stock_minimo,odoo_synced_at');
      expect(csv).toContain('1,"Prod, ""A""');
      expect(csv).toContain('Producto #2');
      expect(csv).toContain(syncedAt.toString());
    });

    it('acepta respuesta con data y tolera JSON inválido o error HTTP', async () => {
      inventoryRepo.find.mockResolvedValue([
        { productId: 1, stockDisponible: 1, stockReservado: 0, stockMinimo: 0, odooSyncedAt: null },
      ]);
      mockHttp(JSON.stringify({ data: [{ id: 1, nombre: 'Desde data' }] }));
      await expect(service.exportarCsv()).resolves.toContain('Desde data');

      jest.restoreAllMocks();
      mockHttp('no-es-json');
      await expect(service.exportarCsv()).resolves.toContain('Producto #1');

      jest.restoreAllMocks();
      mockHttp('', { error: true });
      await expect(service.exportarCsv()).resolves.toContain('Producto #1');
    });

    it('findLowStock devuelve items con nombres o fallback', async () => {
      repoQb.getMany.mockResolvedValueOnce([
        { productId: 1, stockDisponible: 1, stockMinimo: 5 },
        { productId: 2, stockDisponible: 0, stockMinimo: 3 },
      ]);
      mockHttp(JSON.stringify({ data: [{ id: 1, nombre: 'Bajo' }] }));

      const resultado = await service.findLowStock();

      expect(repoQb.where).toHaveBeenCalledWith('i.stock_disponible < i.stock_minimo');
      expect(repoQb.andWhere).toHaveBeenCalledWith('i.stock_minimo > 0');
      expect(resultado).toEqual([
        { productId: 1, nombre: 'Bajo', stockDisponible: 1, stockMinimo: 5 },
        { productId: 2, nombre: 'Producto #2', stockDisponible: 0, stockMinimo: 3 },
      ]);
    });

    it('findLowStock sin items no consulta y tolera error HTTP', async () => {
      repoQb.getMany.mockResolvedValueOnce([]);
      const spy = mockHttp('[]');
      await expect(service.findLowStock()).resolves.toEqual([]);
      expect(spy).not.toHaveBeenCalled();

      repoQb.getMany.mockResolvedValueOnce([{ productId: 7, stockDisponible: 0, stockMinimo: 1 }]);
      mockHttp('', { error: true });
      await expect(service.findLowStock()).resolves.toEqual([
        { productId: 7, nombre: 'Producto #7', stockDisponible: 0, stockMinimo: 1 },
      ]);
    });
  });

  describe('dedup, locks y colas de reintento', () => {
    it('isProcessed / markProcessed / adquirirLock / liberarLock', async () => {
      const s = service as any;
      redis.get.mockResolvedValueOnce('1').mockResolvedValueOnce(null);
      await expect(s.isProcessed('k')).resolves.toBe(true);
      await expect(s.isProcessed('k')).resolves.toBe(false);

      await s.markProcessed('k');
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:k', '1', 86400 * 30);

      redis.setNx.mockResolvedValueOnce(true);
      await expect(s.adquirirLock('k')).resolves.toBe(true);
      expect(redis.setNx).toHaveBeenCalledWith('inventory:lock:k', '1', 120);
      await expect(s.adquirirLock('k', 30)).resolves.toBe(true);

      await s.liberarLock('k');
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:k');

      redis.del.mockRejectedValueOnce(new Error('redis caído'));
      await expect(s.liberarLock('k')).resolves.toBeUndefined();
    });

    it('encola reintentos de deducción y reembolso en Redis', async () => {
      const s = service as any;
      await s.encolarReintentoOdoo({ orderId: 1, productId: 2, quantity: 3, attempt: 1 });
      expect(redis.set).toHaveBeenCalledWith(
        'inventory:odoo-retry:1:2',
        JSON.stringify({ orderId: 1, productId: 2, quantity: 3, attempt: 1 }),
        86400 * 3,
      );
      await s.encolarReintentoReembolsoOdoo({ orderId: 1, productId: 2, quantity: 3, paymentId: 9, attempt: 2 });
      expect(redis.set).toHaveBeenCalledWith(
        'inventory:odoo-refund-retry:1:2',
        JSON.stringify({ orderId: 1, productId: 2, quantity: 3, paymentId: 9, attempt: 2 }),
        86400 * 3,
      );
    });
  });

  describe('getAl4LocationId', () => {
    it('cachea la ubicación y busca por complete_name', async () => {
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([{ id: 7, complete_name: 'AL4' }]);
      const s = service as any;
      await expect(s.getAl4LocationId()).resolves.toBe(7);
      await expect(s.getAl4LocationId()).resolves.toBe(7);
      expect(cb.buscarRegistrosOdoo).toHaveBeenCalledTimes(1);
      expect(cb.buscarRegistrosOdoo).toHaveBeenCalledWith(
        'stock.location',
        [['complete_name', '=', 'AL4/Existencias/Estanteria A']],
        ['id', 'complete_name'],
        1,
      );
    });

    it('devuelve null si no existe o si Odoo falla', async () => {
      const s = service as any;
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([]);
      await expect(s.getAl4LocationId()).resolves.toBeNull();

      cb.buscarRegistrosOdoo.mockRejectedValueOnce(new Error('odoo caído'));
      await expect(s.getAl4LocationId()).resolves.toBeNull();
    });
  });

  describe('helpers HTTP', () => {
    it('fetchProduct devuelve data o null y captura errores', async () => {
      const s = service as any;
      cb.httpGet.mockResolvedValueOnce({ data: { id: 5 } });
      await expect(s.fetchProduct(5)).resolves.toEqual({ id: 5 });

      cb.httpGet.mockResolvedValueOnce({});
      await expect(s.fetchProduct(5)).resolves.toBeNull();

      cb.httpGet.mockRejectedValueOnce(new Error('api caída'));
      await expect(s.fetchProduct(5)).resolves.toBeNull();
    });

    it('fetchOrderItems mapea items y tolera respuestas vacías o error', async () => {
      const s = service as any;
      cb.httpGet.mockResolvedValueOnce({
        data: { items: [{ productId: 1, quantity: 2 }, { product_id: 3, quantity: 4 }] },
      });
      await expect(s.fetchOrderItems(10)).resolves.toEqual([
        { productId: 1, quantity: 2 },
        { productId: 3, quantity: 4 },
      ]);

      cb.httpGet.mockResolvedValueOnce({ data: {} });
      await expect(s.fetchOrderItems(10)).resolves.toEqual([]);

      cb.httpGet.mockResolvedValueOnce(null);
      await expect(s.fetchOrderItems(10)).resolves.toEqual([]);

      cb.httpGet.mockRejectedValueOnce(new Error('order caída'));
      await expect(s.fetchOrderItems(10)).resolves.toEqual([]);
    });

    it('updateProductStock hace PATCH y tolera errores', async () => {
      const s = service as any;
      await s.updateProductStock(5, 9);
      expect(cb.httpPatch).toHaveBeenCalledWith('http://localhost:3001/api/v1/products/5', { stock: 9 });

      cb.httpPatch.mockRejectedValueOnce(new Error('patch caído'));
      await expect(s.updateProductStock(5, 9)).resolves.toBeUndefined();
    });
  });

  describe('helpers atómicos de stock', () => {
    it('reservarStockAtomico evalúa affected undefined, null, 0 y positivo', async () => {
      const s = service as any;
      qrQb.execute
        .mockResolvedValueOnce({ affected: undefined })
        .mockResolvedValueOnce({ affected: null })
        .mockResolvedValueOnce({ affected: 0 })
        .mockResolvedValueOnce({ affected: 2 });

      await expect(s.reservarStockAtomico(queryRunner, 1, 1)).resolves.toBe(false);
      await expect(s.reservarStockAtomico(queryRunner, 1, 1)).resolves.toBe(false);
      await expect(s.reservarStockAtomico(queryRunner, 1, 1)).resolves.toBe(false);
      await expect(s.reservarStockAtomico(queryRunner, 1, 1)).resolves.toBe(true);
      expect(qrQb.where).toHaveBeenCalledWith(
        'product_id = :pid AND stock_disponible - stock_reservado >= :qty',
        { pid: 1, qty: 1 },
      );
    });

    it('liberarStockAtomico actualiza stock reservado', async () => {
      await (service as any).liberarStockAtomico(queryRunner, 5, 2);
      expect(qrQb.update).toHaveBeenCalledWith(InventoryItem);
      expect(qrQb.where).toHaveBeenCalledWith('product_id = :pid', { pid: 5, qty: 2 });
    });

    it('asegurarInventoryItem reutiliza el existente o lo crea con stock del producto', async () => {
      const s = service as any;
      queryRunner.manager.findOneBy.mockResolvedValueOnce({ productId: 1 });
      await expect(s.asegurarInventoryItem(queryRunner, 1)).resolves.toBe(true);
      expect(queryRunner.manager.save).not.toHaveBeenCalled();

      const fetchSpy = jest.spyOn(s, 'fetchProduct').mockResolvedValueOnce({ stock: 12 });
      queryRunner.manager.findOneBy.mockResolvedValueOnce(null);
      await expect(s.asegurarInventoryItem(queryRunner, 2)).resolves.toBe(true);
      expect(fetchSpy).toHaveBeenCalledWith(2);
      expect(queryRunner.manager.create).toHaveBeenCalledWith(InventoryItem, {
        productId: 2,
        stockDisponible: 12,
        stockReservado: 0,
        stockMinimo: 5,
      });
      expect(queryRunner.manager.save).toHaveBeenCalled();

      jest.spyOn(s, 'fetchProduct').mockResolvedValueOnce(null);
      queryRunner.manager.findOneBy.mockResolvedValueOnce(null);
      await s.asegurarInventoryItem(queryRunner, 3);
      expect(queryRunner.manager.create).toHaveBeenLastCalledWith(
        InventoryItem,
        expect.objectContaining({ productId: 3, stockDisponible: 0 }),
      );
    });

    it('ajustarPendienteOdoo ignora delta 0, actualiza y captura errores', async () => {
      const s = service as any;
      await s.ajustarPendienteOdoo(1, 0);
      expect(inventoryRepo.createQueryBuilder).not.toHaveBeenCalled();

      await s.ajustarPendienteOdoo(1, -2);
      expect(repoQb.setParameters).toHaveBeenCalledWith({ delta: -2 });
      expect(repoQb.where).toHaveBeenCalledWith('product_id = :pid', { pid: 1 });

      repoQb.execute.mockRejectedValueOnce(new Error('db caída'));
      await expect(s.ajustarPendienteOdoo(1, 3)).resolves.toBeUndefined();
    });
  });

  describe('deducirConReintentosOdoo y restaurarConReintentosOdoo', () => {
    it('reintenta hasta dos veces con espera y devuelve el último resultado', async () => {
      jest.spyOn(global, 'setTimeout').mockImplementation(((fn: any) => {
        fn();
        return 0 as any;
      }) as any);
      const s = service as any;

      s.deducirStockOdoo = jest.fn().mockResolvedValueOnce('ok');
      await expect(s.deducirConReintentosOdoo(1, 2)).resolves.toBe('ok');
      expect(s.deducirStockOdoo).toHaveBeenCalledTimes(1);

      s.deducirStockOdoo = jest.fn().mockResolvedValueOnce('failed').mockResolvedValueOnce('ok');
      await expect(s.deducirConReintentosOdoo(1, 2)).resolves.toBe('ok');
      expect(s.deducirStockOdoo).toHaveBeenCalledTimes(2);

      s.deducirStockOdoo = jest
        .fn()
        .mockResolvedValueOnce('failed')
        .mockResolvedValueOnce('failed')
        .mockResolvedValueOnce('failed');
      await expect(s.deducirConReintentosOdoo(1, 2)).resolves.toBe('failed');
      expect(s.deducirStockOdoo).toHaveBeenCalledTimes(3);

      s.restaurarStockOdoo = jest.fn().mockResolvedValueOnce('ok');
      await expect(s.restaurarConReintentosOdoo(1, 2, 9)).resolves.toBe('ok');
      expect(s.restaurarStockOdoo).toHaveBeenCalledWith(1, 2, 9);

      s.restaurarStockOdoo = jest
        .fn()
        .mockResolvedValueOnce('failed')
        .mockResolvedValueOnce('failed')
        .mockResolvedValueOnce('failed');
      await expect(s.restaurarConReintentosOdoo(1, 2)).resolves.toBe('failed');
      expect(s.restaurarStockOdoo).toHaveBeenCalledTimes(3);
    });
  });

  describe('procesarReintentosOdoo', () => {
    it('sale si no hay ubicación Odoo', async () => {
      jest.spyOn(service as any, 'getAl4LocationId').mockResolvedValue(null);
      await expect(service.procesarReintentosOdoo()).resolves.toBeUndefined();
      expect(inventoryRepo.find).not.toHaveBeenCalled();
    });

    it('procesa deducciones y reposiciones: DLQ agotada, éxito y fallo con incremento', async () => {
      const s = service as any;
      jest.spyOn(s, 'getAl4LocationId').mockResolvedValue(10);
      inventoryRepo.find.mockResolvedValueOnce([{ productId: 5 }, { productId: 6 }]);
      reservationRepo.find.mockImplementation((options: any) =>
        Promise.resolve(options.where.productId === 5 ? [{ orderId: 1 }, { orderId: 2 }, { orderId: 3 }] : [{ orderId: 4 }]),
      );
      redis.get.mockImplementation(async (key: string) => {
        const data: Record<string, unknown> = {
          'inventory:odoo-retry:1:5': { orderId: 1, productId: 5, quantity: 2, attempt: 5 },
          'inventory:odoo-retry:2:5': { orderId: 2, productId: 5, quantity: 2, attempt: 2 },
          'inventory:odoo-retry:3:5': { orderId: 3, productId: 5, quantity: 2, attempt: 2 },
          'inventory:odoo-refund-retry:1:5': { orderId: 1, productId: 5, quantity: 2, attempt: 5 },
          'inventory:odoo-refund-retry:2:5': { orderId: 2, productId: 5, quantity: 2, paymentId: 7, attempt: 2 },
          'inventory:odoo-refund-retry:3:5': { orderId: 3, productId: 5, quantity: 2, attempt: 2 },
        };
        return data[key] ? JSON.stringify(data[key]) : null;
      });
      s.deducirStockOdoo = jest.fn().mockResolvedValueOnce('ok').mockResolvedValueOnce('failed');
      s.restaurarStockOdoo = jest.fn().mockResolvedValueOnce('ok').mockResolvedValueOnce('failed');
      s.ajustarPendienteOdoo = jest.fn().mockResolvedValue(undefined);

      await service.procesarReintentosOdoo();

      expect(dlqRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'odoo_stock_deduction', orderId: 1, intentos: 5 }),
      );
      expect(dlqRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'odoo_stock_refund', orderId: 1, intentos: 5 }),
      );
      expect(s.deducirStockOdoo).toHaveBeenCalledWith(5, 2);
      expect(s.restaurarStockOdoo).toHaveBeenCalledWith(5, 2, 7);
      expect(s.ajustarPendienteOdoo).toHaveBeenCalledWith(5, -2);
      expect(s.ajustarPendienteOdoo).toHaveBeenCalledWith(5, 2);
      expect(redis.del).toHaveBeenCalledWith('inventory:odoo-retry:1:5');
      expect(redis.del).toHaveBeenCalledWith('inventory:odoo-retry:2:5');
      expect(redis.del).toHaveBeenCalledWith('inventory:odoo-refund-retry:1:5');
      expect(redis.del).toHaveBeenCalledWith('inventory:odoo-refund-retry:2:5');
      expect(redis.set).toHaveBeenCalledWith(
        'inventory:odoo-retry:3:5',
        JSON.stringify({ orderId: 3, productId: 5, quantity: 2, attempt: 3 }),
        86400 * 3,
      );
      expect(redis.set).toHaveBeenCalledWith(
        'inventory:odoo-refund-retry:3:5',
        JSON.stringify({ orderId: 3, productId: 5, quantity: 2, attempt: 3 }),
        86400 * 3,
      );
    });

    it('captura errores generales sin lanzar', async () => {
      jest.spyOn(service as any, 'getAl4LocationId').mockResolvedValue(10);
      inventoryRepo.find.mockRejectedValueOnce(new Error('db caída'));
      await expect(service.procesarReintentosOdoo()).resolves.toBeUndefined();
    });
  });

  describe('handleOrderCreated — ramas de error y multi-item', () => {
    it('omite productId inválido, usa ordenId y crea reservas para cada item', async () => {
      await (service as any).handleOrderCreated({
        ordenId: 10,
        items: [
          { productId: 'no-num', quantity: 1, price: 1 },
          { productId: 3, quantity: 2, price: 50 },
          { productId: 4, quantity: 1, price: 20 },
        ],
      });

      expect(queryRunner.manager.create).toHaveBeenCalledWith(
        StockReservation,
        expect.objectContaining({ orderId: 10, productId: 3, quantity: 2, status: 'reserved' }),
      );
      expect(queryRunner.manager.create).toHaveBeenCalledWith(
        StockReservation,
        expect.objectContaining({ orderId: 10, productId: 4, quantity: 1, status: 'reserved' }),
      );
      const reservasGuardadas = queryRunner.manager.save.mock.calls.filter(
        ([arg]: any[]) => arg?.status === 'reserved',
      );
      expect(reservasGuardadas).toHaveLength(2);
      expect(outbox.guardarTransaccional).toHaveBeenCalledWith(
        queryRunner,
        EventChannels.INVENTORY_RESERVED,
        { orderId: 10, exito: true },
      );
      expect(queryRunner.commitTransaction).toHaveBeenCalled();
      expect(queryRunner.release).toHaveBeenCalled();
    });

    it('publica fallo y hace rollback si un item posterior no tiene stock', async () => {
      qrQb.execute.mockResolvedValueOnce({ affected: 1 }).mockResolvedValueOnce({ affected: 0 });
      await (service as any).handleOrderCreated({
        orderId: 11,
        items: [
          { productId: 3, quantity: 1, price: 5 },
          { productId: 4, quantity: 5, price: 5 },
        ],
      });

      expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(queryRunner.commitTransaction).not.toHaveBeenCalled();
      expect(outbox.guardar).toHaveBeenCalledWith(
        EventChannels.INVENTORY_RESERVED,
        { orderId: 11, exito: false },
      );
      expect(outbox.guardar).toHaveBeenCalledWith(
        EventChannels.INVENTORY_FAILED,
        expect.objectContaining({ orderId: 11, productId: 4, error: 'Stock insuficiente' }),
      );
    });

    it('ignora 23505 concurrente y registra otros errores en el outbox', async () => {
      queryRunner.manager.findOne.mockRejectedValueOnce({ code: '23505' });
      await expect(
        (service as any).handleOrderCreated({ orderId: 12, items: [{ productId: 1, quantity: 1, price: 1 }] }),
      ).resolves.toBeUndefined();
      expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(outbox.guardar).not.toHaveBeenCalled();

      queryRunner.manager.findOne.mockRejectedValueOnce(new Error('db caída'));
      await expect(
        (service as any).handleOrderCreated({ orderId: 13, items: [{ productId: 1, quantity: 1, price: 1 }] }),
      ).resolves.toBeUndefined();
      expect(outbox.guardar).toHaveBeenCalledWith(
        EventChannels.INVENTORY_FAILED,
        { orderId: 13, error: 'db caída' },
      );
      expect(queryRunner.release).toHaveBeenCalled();
    });
  });

  describe('handlePaymentCompleted — ramas adicionales', () => {
    it('sale si no adquiere el lock', async () => {
      redis.setNx.mockResolvedValueOnce(false);
      const fetchSpy = jest.spyOn(service as any, 'fetchOrderItems');
      await (service as any).handlePaymentCompleted({
        orderId: 1,
        transactionId: 'tx',
        status: 'completed',
        items: [{ productId: 1, quantity: 1 }],
      });
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
    });

    it('encola reintento si no hay items tras consultar order-service', async () => {
      jest.spyOn(service as any, 'fetchOrderItems').mockResolvedValueOnce([]);
      await (service as any).handlePaymentCompleted({
        orderId: 2,
        transactionId: 'tx2',
        status: 'completed',
        items: [],
      });
      expect(redis.set).toHaveBeenCalledWith(
        'inventory:payment-retry:2',
        JSON.stringify({ orderId: 2, transactionId: 'tx2', status: 'completed', attempt: 1 }),
        86400 * 3,
      );
      expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:paid-order:2');
    });

    it('ignora si ya existían reservas deducidas y marca procesado', async () => {
      queryRunner.manager.find.mockResolvedValueOnce([]);
      queryRunner.manager.count.mockResolvedValueOnce(1);
      await (service as any).handlePaymentCompleted({
        orderId: 3,
        transactionId: 'tx3',
        status: 'completed',
        items: [{ productId: 1, quantity: 1 }],
      });
      expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:paid-order:3', '1', 86400 * 30);
      expect(queryRunner.commitTransaction).not.toHaveBeenCalled();
    });

    it('deduce stock libre, ajusta delta Odoo y actualiza product-service', async () => {
      jest.spyOn(service as any, 'deducirConReintentosOdoo').mockResolvedValueOnce('ok');
      const ajustar = jest.spyOn(service as any, 'ajustarPendienteOdoo').mockResolvedValue(undefined);
      const updateProduct = jest.spyOn(service as any, 'updateProductStock').mockResolvedValue(undefined);
      inventoryRepo.findOneBy.mockResolvedValueOnce({ productId: 5, stockDisponible: 8 });
      qrQb.execute.mockResolvedValueOnce({ affected: 1 }).mockResolvedValueOnce({ affected: 1 });

      await (service as any).handlePaymentCompleted({
        orderId: 4,
        transactionId: 'tx4',
        status: 'completed',
        items: [{ productId: 5, quantity: 2 }],
      });

      const primerSet = qrQb.set.mock.calls[0][0];
      expect(primerSet.stockDisponible).toEqual(expect.any(Function));
      expect(primerSet.stockPendienteOdoo).toEqual(expect.any(Function));
      expect(primerSet).not.toHaveProperty('stockReservado');
      expect(ajustar).toHaveBeenCalledWith(5, -2);
      expect(updateProduct).toHaveBeenCalledWith(5, 8);
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:paid-order:4', '1', 86400 * 30);
      expect(queryRunner.commitTransaction).toHaveBeenCalled();
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:paid-order:4');
    });

    it('combina reserva y libre y encola reintento Odoo si falla', async () => {
      queryRunner.manager.find.mockResolvedValueOnce([
        { orderId: 5, productId: 5, quantity: 1, status: 'reserved' },
      ]);
      qrQb.execute.mockResolvedValueOnce({ affected: 1 }).mockResolvedValueOnce({ affected: 1 });
      jest.spyOn(service as any, 'deducirConReintentosOdoo').mockResolvedValueOnce('failed');
      inventoryRepo.findOneBy.mockResolvedValueOnce(null);

      await (service as any).handlePaymentCompleted({
        orderId: 5,
        transactionId: 'tx5',
        status: 'completed',
        items: [{ productId: 5, quantity: 3 }],
      });

      const setReservado = qrQb.set.mock.calls[0][0];
      expect(setReservado.stockReservado).toEqual(expect.any(Function));
      const setLibre = qrQb.set.mock.calls[1][0];
      expect(setLibre).not.toHaveProperty('stockReservado');
      expect(redis.set).toHaveBeenCalledWith(
        'inventory:odoo-retry:5:5',
        JSON.stringify({ orderId: 5, productId: 5, quantity: 3, attempt: 1 }),
        86400 * 3,
      );
      expect(outbox.guardar).toHaveBeenCalledWith(
        EventChannels.INVENTORY_FAILED,
        expect.objectContaining({
          orderId: 5,
          failedItems: [{ productId: 5, quantity: 3 }],
        }),
      );
    });

    it('manda a DLQ si el stock libre no alcanza', async () => {
      queryRunner.manager.find.mockResolvedValueOnce([]);
      queryRunner.manager.count.mockResolvedValueOnce(0);
      qrQb.execute.mockResolvedValueOnce({ affected: 0 });

      await (service as any).handlePaymentCompleted({
        orderId: 6,
        transactionId: 'tx6',
        status: 'completed',
        items: [{ productId: 9, quantity: 2 }],
      });

      expect(dlqRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'stock_oversold', orderId: 6, productId: 9 }),
      );
      expect(outbox.guardar).toHaveBeenCalledWith(
        EventChannels.INVENTORY_FAILED,
        expect.objectContaining({ orderId: 6, productId: 9 }),
      );
      expect(queryRunner.commitTransaction).not.toHaveBeenCalled();
    });

    it('captura errores del commit y publica INVENTORY_FAILED', async () => {
      queryRunner.commitTransaction.mockRejectedValueOnce(new Error('commit falló'));
      await (service as any).handlePaymentCompleted({
        orderId: 7,
        transactionId: 'tx7',
        status: 'completed',
        items: [{ productId: 1, quantity: 1 }],
      });
      expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(outbox.guardar).toHaveBeenCalledWith(
        EventChannels.INVENTORY_FAILED,
        { orderId: 7, error: 'commit falló' },
      );
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:paid-order:7');
    });
  });

  describe('handlePaymentFailed', () => {
    it('ignora duplicado, sin lock y procesa correctamente', async () => {
      const s = service as any;
      const liberar = jest.spyOn(s, 'liberarReservasOrden').mockResolvedValue(undefined);

      redis.get.mockResolvedValueOnce('1');
      await s.handlePaymentFailed({ orderId: 1, transactionId: 'tx' });
      expect(liberar).not.toHaveBeenCalled();

      redis.setNx.mockResolvedValueOnce(false);
      await s.handlePaymentFailed({ orderId: 1 });
      expect(liberar).not.toHaveBeenCalled();

      await s.handlePaymentFailed({ orderId: 2 });
      expect(redis.get).toHaveBeenCalledWith('inventory:processed:failed:2:notx');
      expect(liberar).toHaveBeenCalledWith(2);
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:failed:2:notx', '1', 86400 * 30);
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:failed:2:notx');
    });

    it('libera el lock aunque liberarReservasOrden falle', async () => {
      jest.spyOn(service as any, 'liberarReservasOrden').mockRejectedValueOnce(new Error('db'));
      await expect(
        (service as any).handlePaymentFailed({ orderId: 3, transactionId: 'tx3' }),
      ).rejects.toThrow('db');
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:failed:3:tx3');
    });
  });

  describe('handleOrderCancelled', () => {
    it('ignora sin orderId, duplicado o sin lock y procesa en el flujo normal', async () => {
      const s = service as any;
      const liberar = jest.spyOn(s, 'liberarReservasOrden').mockResolvedValue(undefined);

      await s.handleOrderCancelled({});
      expect(liberar).not.toHaveBeenCalled();

      redis.get.mockResolvedValueOnce('1');
      await s.handleOrderCancelled({ orderId: 1 });
      expect(liberar).not.toHaveBeenCalled();

      redis.setNx.mockResolvedValueOnce(false);
      await s.handleOrderCancelled({ orderId: 1 });
      expect(liberar).not.toHaveBeenCalled();

      await s.handleOrderCancelled({ ordenId: 2, motivo: 'admin' });
      expect(liberar).toHaveBeenCalledWith(2);
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:cancelled:2', '1', 86400 * 30);
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:cancelled:2');
    });
  });

  describe('liberarReservasOrden', () => {
    it('no hace nada si no hay reservas activas', async () => {
      reservationRepo.find.mockResolvedValueOnce([]);
      await (service as any).liberarReservasOrden(1);
      expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
    });

    it('libera reservas, actualiza estado y hace commit', async () => {
      reservationRepo.find.mockResolvedValueOnce([
        { productId: 5, quantity: 2 },
        { productId: 6, quantity: 1 },
      ]);
      await (service as any).liberarReservasOrden(1);

      expect(qrQb.execute).toHaveBeenCalledTimes(3);
      expect(qrQb.where).toHaveBeenCalledWith('order_id = :oid AND status = :status', {
        oid: 1,
        status: 'reserved',
      });
      expect(qrQb.set).toHaveBeenCalledWith({ status: 'released' });
      expect(queryRunner.commitTransaction).toHaveBeenCalled();
      expect(queryRunner.release).toHaveBeenCalled();
    });

    it('hace rollback, registra error y relanza si falla', async () => {
      reservationRepo.find.mockResolvedValueOnce([{ productId: 5, quantity: 2 }]);
      qrQb.execute.mockRejectedValueOnce(new Error('db caída'));
      await expect((service as any).liberarReservasOrden(1)).rejects.toThrow('db caída');
      expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(queryRunner.release).toHaveBeenCalled();
    });
  });

  describe('handlePaymentRefunded — ramas adicionales', () => {
    it('ignora sin orderId, duplicado o sin lock', async () => {
      const s = service as any;
      const restore = jest.spyOn(s, 'restaurarConReintentosOdoo').mockResolvedValue('ok');

      await s.handlePaymentRefunded({ paymentId: 1 });
      expect(restore).not.toHaveBeenCalled();

      redis.get.mockResolvedValueOnce('1');
      await s.handlePaymentRefunded({ orderId: 1, paymentId: 9 });
      expect(restore).not.toHaveBeenCalled();

      redis.setNx.mockResolvedValueOnce(false);
      await s.handlePaymentRefunded({ orderId: 1, paymentId: 9 });
      expect(restore).not.toHaveBeenCalled();
    });

    it('usa ordenId y transactionId en la dedup y sale si no hay reservas deducidas', async () => {
      reservationRepo.find.mockResolvedValueOnce([]);
      await (service as any).handlePaymentRefunded({ ordenId: 5, transactionId: 'tx-5' });
      expect(redis.get).toHaveBeenCalledWith('inventory:processed:refund:5:tx-5');
      expect(reservationRepo.find).toHaveBeenCalledWith({
        where: { orderId: 5, status: 'deducted' },
      });
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:refund:5:tx-5');
    });

    it('filtra items inválidos, usa reservas como fallback y repone solo si procede', async () => {
      const s = service as any;
      reservationRepo.find.mockResolvedValueOnce([{ productId: 5, quantity: 2 }]);
      jest.spyOn(s, 'fetchOrderItems').mockResolvedValueOnce([]);
      jest.spyOn(s, 'restaurarConReintentosOdoo').mockResolvedValueOnce('ok');
      jest.spyOn(s, 'ajustarPendienteOdoo').mockResolvedValue(undefined);
      jest.spyOn(s, 'updateProductStock').mockResolvedValue(undefined);
      inventoryRepo.findOneBy.mockResolvedValueOnce({ productId: 5, stockDisponible: 12 });
      dlqRepo.findOne.mockResolvedValueOnce(null);

      await s.handlePaymentRefunded({
        orderId: 1,
        paymentId: 77,
        reason: 'devolución',
        items: [{ productId: 'x', quantity: 1 }],
      });

      expect(s.fetchOrderItems).toHaveBeenCalledWith(1);
      expect(s.restaurarConReintentosOdoo).toHaveBeenCalledWith(5, 2, 77);
      expect(s.ajustarPendienteOdoo).toHaveBeenCalledWith(5, 2);
      expect(s.updateProductStock).toHaveBeenCalledWith(5, 12);
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:refund:1:77', '1', 86400 * 30);
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:refund:1:77');
    });

    it('no repone en Odoo si la deducción está en la DLQ pendiente', async () => {
      const s = service as any;
      reservationRepo.find.mockResolvedValueOnce([{ productId: 5, quantity: 2 }]);
      jest.spyOn(s, 'restaurarConReintentosOdoo').mockResolvedValue('ok');
      jest.spyOn(s, 'ajustarPendienteOdoo').mockResolvedValue(undefined);
      jest.spyOn(s, 'updateProductStock').mockResolvedValue(undefined);
      dlqRepo.findOne.mockResolvedValueOnce({ id: 4 });

      await s.handlePaymentRefunded({
        orderId: 1,
        paymentId: 78,
        items: [{ product_id: '5', quantity: '2' }],
      });

      expect(dlqRepo.update).toHaveBeenCalledWith(4, { estado: 'resuelto' });
      expect(s.restaurarConReintentosOdoo).not.toHaveBeenCalled();
      expect(s.ajustarPendienteOdoo).not.toHaveBeenCalled();
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:refund:1:78', '1', 86400 * 30);
    });

    it('encola reintento Odoo si la reposición falla', async () => {
      const s = service as any;
      reservationRepo.find.mockResolvedValueOnce([{ productId: 5, quantity: 2 }]);
      jest.spyOn(s, 'restaurarConReintentosOdoo').mockResolvedValueOnce('failed');
      jest.spyOn(s, 'updateProductStock').mockResolvedValue(undefined);
      inventoryRepo.findOneBy.mockResolvedValueOnce(null);

      await s.handlePaymentRefunded({
        orderId: 1,
        paymentId: 79,
        items: [{ productId: 5, quantity: 2 }],
      });

      expect(redis.set).toHaveBeenCalledWith(
        'inventory:odoo-refund-retry:1:5',
        JSON.stringify({ orderId: 1, productId: 5, quantity: 2, paymentId: 79, attempt: 1 }),
        86400 * 3,
      );
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:refund:1:79', '1', 86400 * 30);
    });

    it('captura error de la transacción local y libera el lock', async () => {
      reservationRepo.find.mockResolvedValueOnce([{ productId: 5, quantity: 2 }]);
      qrQb.execute.mockRejectedValueOnce(new Error('tx falló'));

      await expect(
        (service as any).handlePaymentRefunded({
          orderId: 1,
          paymentId: 80,
          items: [{ productId: 5, quantity: 2 }],
        }),
      ).resolves.toBeUndefined();

      expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:refund:1:80');
    });
  });

  describe('restaurarStockOdoo', () => {
    const s = () => service as any;
    const baseProducto = { type: 'product', uom_id: [7] };

    beforeEach(() => {
      jest.spyOn(s(), 'getAl4LocationId').mockResolvedValue(10);
      jest.spyOn(s(), 'fetchProduct').mockResolvedValue({ odooId: 500, nombre: 'Producto' });
    });

    it('devuelve failed sin ubicación y skipped sin odoo_id, sin producto o service', async () => {
      jest.spyOn(s(), 'getAl4LocationId').mockResolvedValueOnce(null);
      await expect(s().restaurarStockOdoo(5, 2, 1)).resolves.toBe('failed');

      jest.spyOn(s(), 'fetchProduct').mockResolvedValueOnce(null);
      await expect(s().restaurarStockOdoo(5, 2, 1)).resolves.toBe('skipped');

      cb.buscarRegistrosOdoo.mockResolvedValueOnce([]);
      await expect(s().restaurarStockOdoo(5, 2, 1)).resolves.toBe('skipped');

      cb.buscarRegistrosOdoo.mockResolvedValueOnce([{ type: 'service' }]);
      await expect(s().restaurarStockOdoo(5, 2, 1)).resolves.toBe('skipped');
    });

    it('devuelve ok si el picking de devolución ya existe', async () => {
      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([baseProducto])
        .mockResolvedValueOnce([{ id: 99 }]);
      await expect(s().restaurarStockOdoo(5, 2, 1)).resolves.toBe('ok');
    });

    it('devuelve failed sin ubicación customer, sin picking type o sin picking creado', async () => {
      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([baseProducto])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
      await expect(s().restaurarStockOdoo(5, 2, 1)).resolves.toBe('failed');

      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([baseProducto])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 5 }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
      await expect(s().restaurarStockOdoo(5, 2, 1)).resolves.toBe('failed');

      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([baseProducto])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 5 }])
        .mockResolvedValueOnce([{ id: 3 }])
        .mockResolvedValueOnce([{ inventory_quantity: 8 }]);
      cb.crearRegistroOdoo.mockResolvedValueOnce(null);
      await expect(s().restaurarStockOdoo(5, 2, 1)).resolves.toBe('failed');
    });

    it('completa la devolución con picking incoming y registra stock antes/después', async () => {
      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([baseProducto])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 5 }])
        .mockResolvedValueOnce([{ id: 3 }])
        .mockResolvedValueOnce([{ inventory_quantity: 10 }])
        .mockResolvedValueOnce([{ inventory_quantity: 12 }]);
      cb.crearRegistroOdoo.mockResolvedValueOnce({ id: 44 });

      await expect(s().restaurarStockOdoo(5, 2, 77)).resolves.toBe('ok');

      expect(cb.crearRegistroOdoo).toHaveBeenCalledWith(
        'stock.picking',
        expect.objectContaining({
          name: 'ECOM-REFUND-P500-77',
          origin: 'ECOM-REFUND-P500-77',
          picking_type_id: 3,
          location_id: 5,
          location_dest_id: 10,
          move_ids: [
            [0, 0, expect.objectContaining({
              product_id: 500,
              product_uom_qty: 2,
              product_uom: 7,
              location_id: 5,
              location_dest_id: 10,
            })],
          ],
        }),
      );
      expect(cb.ejecutarMetodoOdoo).toHaveBeenCalledWith('stock.picking', 'action_confirm', [44]);
      expect(cb.ejecutarMetodoOdoo).toHaveBeenCalledWith('stock.picking', 'action_assign', [44]);
      expect(cb.ejecutarMetodoOdoo).toHaveBeenCalledWith('stock.picking', 'button_validate', [44]);
    });

    it('usa picking internal si no hay incoming, tolera action_assign y quants fallidos y uom simple', async () => {
      jest.spyOn(s(), 'fetchProduct').mockResolvedValueOnce({ odoo_id: 500 });
      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([{ type: 'product', uom_id: 9 }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 5 }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 4 }])
        .mockRejectedValueOnce(new Error('quant before'))
        .mockRejectedValueOnce(new Error('quant after'));
      cb.crearRegistroOdoo.mockResolvedValueOnce(44);
      cb.ejecutarMetodoOdoo
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('assign falló'))
        .mockResolvedValueOnce(undefined);

      await expect(s().restaurarStockOdoo(5, 2)).resolves.toBe('ok');

      expect(cb.buscarRegistrosOdoo).toHaveBeenCalledWith(
        'stock.picking.type',
        [['code', '=', 'internal']],
        ['id'],
        1,
      );
      const payload = cb.crearRegistroOdoo.mock.calls[0][1];
      expect(payload.move_ids[0][2].product_uom).toBe(9);
      expect(payload.move_ids[0][2].name).toContain('Producto #5');
      expect(String(payload.name)).toContain('ECOM-REFUND-P500-');
    });

    it('usa uom 1 por defecto y devuelve failed si Odoo lanza error', async () => {
      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([{ type: 'product' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 5 }])
        .mockResolvedValueOnce([{ id: 3 }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
      cb.crearRegistroOdoo.mockResolvedValueOnce({ id: 44 });
      await s().restaurarStockOdoo(5, 2, 1);
      expect(cb.crearRegistroOdoo.mock.calls[0][1].move_ids[0][2].product_uom).toBe(1);

      cb.buscarRegistrosOdoo.mockRejectedValueOnce(new Error('odoo caído'));
      await expect(s().restaurarStockOdoo(5, 2, 1)).resolves.toBe('failed');
    });
  });

  describe('deducirStockOdoo', () => {
    const s = () => service as any;
    const baseProducto = { type: 'product', uom_id: [7] };

    beforeEach(() => {
      jest.spyOn(s(), 'getAl4LocationId').mockResolvedValue(10);
      jest.spyOn(s(), 'fetchProduct').mockResolvedValue({ odooId: 500, nombre: 'Producto' });
    });

    it('devuelve failed/skipped cuando aplica', async () => {
      jest.spyOn(s(), 'getAl4LocationId').mockResolvedValueOnce(null);
      await expect(s().deducirStockOdoo(5, 2)).resolves.toBe('failed');

      jest.spyOn(s(), 'fetchProduct').mockResolvedValueOnce({});
      await expect(s().deducirStockOdoo(5, 2)).resolves.toBe('skipped');

      cb.buscarRegistrosOdoo.mockResolvedValueOnce([]);
      await expect(s().deducirStockOdoo(5, 2)).resolves.toBe('skipped');

      cb.buscarRegistrosOdoo.mockResolvedValueOnce([{ type: 'service' }]);
      await expect(s().deducirStockOdoo(5, 2)).resolves.toBe('skipped');
    });

    it('devuelve failed sin ubicación customer, sin picking type o sin picking creado', async () => {
      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([baseProducto])
        .mockResolvedValueOnce([{ inventory_quantity: 5 }])
        .mockResolvedValueOnce([]);
      await expect(s().deducirStockOdoo(5, 2)).resolves.toBe('failed');

      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([baseProducto])
        .mockResolvedValueOnce([{ inventory_quantity: 5 }])
        .mockResolvedValueOnce([{ id: 5 }])
        .mockResolvedValueOnce([]);
      await expect(s().deducirStockOdoo(5, 2)).resolves.toBe('failed');

      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([baseProducto])
        .mockResolvedValueOnce([{ inventory_quantity: 5 }])
        .mockResolvedValueOnce([{ id: 5 }])
        .mockResolvedValueOnce([{ id: 3 }]);
      cb.crearRegistroOdoo.mockResolvedValueOnce(0);
      await expect(s().deducirStockOdoo(5, 2)).resolves.toBe('failed');
    });

    it('crea stock.picking de salida y completa la deducción', async () => {
      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([baseProducto])
        .mockResolvedValueOnce([{ inventory_quantity: 10 }])
        .mockResolvedValueOnce([{ id: 5 }])
        .mockResolvedValueOnce([{ id: 3 }])
        .mockResolvedValueOnce([{ inventory_quantity: 8 }]);
      cb.crearRegistroOdoo.mockResolvedValueOnce({ id: 55 });

      await expect(s().deducirStockOdoo(5, 2)).resolves.toBe('ok');

      expect(cb.crearRegistroOdoo).toHaveBeenCalledWith(
        'stock.picking',
        expect.objectContaining({
          picking_type_id: 3,
          location_id: 10,
          location_dest_id: 5,
          move_ids: [
            [0, 0, expect.objectContaining({
              name: 'Deducción e-commerce: Producto',
              product_id: 500,
              product_uom_qty: 2,
              product_uom: 7,
            })],
          ],
        }),
      );
      expect(String(cb.crearRegistroOdoo.mock.calls[0][1].name)).toContain('ECOM-DEDUCT-P500-');
      expect(cb.ejecutarMetodoOdoo).toHaveBeenCalledWith('stock.picking', 'action_assign', [55]);
      expect(cb.ejecutarMetodoOdoo).toHaveBeenCalledWith('stock.picking', 'button_validate', [55]);
    });

    it('tolera action_assign y quants fallidos, nombre ausente y uom simple', async () => {
      jest.spyOn(s(), 'fetchProduct').mockResolvedValueOnce({ odoo_id: 500 });
      cb.buscarRegistrosOdoo
        .mockResolvedValueOnce([{ type: 'product', uom_id: 4 }])
        .mockRejectedValueOnce(new Error('before'))
        .mockResolvedValueOnce([{ id: 5 }])
        .mockResolvedValueOnce([{ id: 3 }])
        .mockRejectedValueOnce(new Error('after'));
      cb.crearRegistroOdoo.mockResolvedValueOnce(55);
      cb.ejecutarMetodoOdoo
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('assign'))
        .mockResolvedValueOnce(undefined);

      await expect(s().deducirStockOdoo(5, 2)).resolves.toBe('ok');
      const payload = cb.crearRegistroOdoo.mock.calls[0][1];
      expect(payload.move_ids[0][2].name).toContain('Producto #5');
      expect(payload.move_ids[0][2].product_uom).toBe(4);
    });

    it('captura errores generales de Odoo', async () => {
      cb.buscarRegistrosOdoo.mockRejectedValueOnce(new Error('odoo caído'));
      await expect(s().deducirStockOdoo(5, 2)).resolves.toBe('failed');
    });
  });

  describe('syncWithOdoo — ramas adicionales', () => {
    const s = () => service as any;

    it('sale si no hay ubicación o no hay existencias', async () => {
      jest.spyOn(s(), 'getAl4LocationId').mockResolvedValueOnce(null);
      await service.syncWithOdoo();
      expect(cb.buscarRegistrosOdoo).not.toHaveBeenCalled();

      jest.spyOn(s(), 'getAl4LocationId').mockResolvedValueOnce(10);
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([]);
      await service.syncWithOdoo();
      expect(cb.httpGet).not.toHaveBeenCalled();
    });

    it('agrega quants, mapea catálogo, actualiza existentes y crea nuevos', async () => {
      jest.spyOn(s(), 'getAl4LocationId').mockResolvedValueOnce(10);
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([
        { product_id: [500], quantity: 5, inventory_quantity: 3 },
        { product_id: [500], quantity: 2, inventory_quantity: 0 },
        { product_id: 501, quantity: 0, inventory_quantity: 4 },
        { product_id: 502, quantity: 0, inventory_quantity: 0 },
        { product_id: 'no-num', quantity: 10, inventory_quantity: 10 },
      ]);
      cb.httpGet.mockResolvedValueOnce({
        data: [
          { id: 50, odooId: 500 },
          { id: 51, odoo_id: 501 },
          { id: 52, odooId: 999 },
          { id: 53 },
        ],
      });
      inventoryRepo.find.mockResolvedValueOnce([{ productId: 50 }]);

      await service.syncWithOdoo();

      expect(repoQb.setParameters).toHaveBeenCalledWith({ odooQty: 7 });
      expect(repoQb.where).toHaveBeenCalledWith('product_id = :localId', { localId: 50 });
      expect(inventoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          productId: 51,
          stockDisponible: 4,
          stockReservado: 0,
          stockPendienteOdoo: 0,
          stockMinimo: 5,
          odooSyncedAt: expect.any(Date),
        }),
      );
    });

    it('soporta respuesta nested data.data y corta si el mapa queda vacío tras error HTTP', async () => {
      jest.spyOn(s(), 'getAl4LocationId').mockResolvedValue(10);
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([
        { product_id: [500], quantity: 1, inventory_quantity: 1 },
      ]);
      cb.httpGet.mockResolvedValueOnce({ data: { data: [{ id: 50, odooId: 500 }] } });
      inventoryRepo.find.mockResolvedValueOnce([]);
      await service.syncWithOdoo();
      expect(inventoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ productId: 50, stockDisponible: 1 }),
      );

      inventoryRepo.save.mockClear();
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([
        { product_id: [500], quantity: 1, inventory_quantity: 1 },
      ]);
      cb.httpGet.mockRejectedValueOnce(new Error('product-service caído'));
      await service.syncWithOdoo();
      expect(inventoryRepo.save).not.toHaveBeenCalled();
    });

    it('captura errores generales del cron', async () => {
      jest.spyOn(s(), 'getAl4LocationId').mockResolvedValueOnce(10);
      cb.buscarRegistrosOdoo.mockRejectedValueOnce(new Error('odoo caído'));
      await expect(service.syncWithOdoo()).resolves.toBeUndefined();
    });
  });

  describe('procesarReintentosPaymentRetry', () => {
    it('sale si no hay claves', async () => {
      redis.keys.mockResolvedValueOnce([]);
      await service.procesarReintentosPaymentRetry();
      expect(redis.get).not.toHaveBeenCalled();
    });

    it('procesa claves: omite vacías, manda agotadas a DLQ, reintenta con éxito o incrementa intentos', async () => {
      const s = service as any;
      redis.keys.mockResolvedValueOnce([
        'inventory:payment-retry:10',
        'inventory:payment-retry:11',
        'inventory:payment-retry:12',
        'inventory:payment-retry:13',
      ]);
      redis.get.mockImplementation(async (key: string) => {
        const data: Record<string, unknown> = {
          'inventory:payment-retry:11': { orderId: 11, status: 'completed', transactionId: 'tx11', attempt: 5 },
          'inventory:payment-retry:12': { orderId: 12, status: 'completed', transactionId: 'tx12', attempt: 2 },
          'inventory:payment-retry:13': { orderId: 13, status: 'completed', transactionId: 'tx13', attempt: 1 },
        };
        return data[key] ? JSON.stringify(data[key]) : null;
      });
      const fetch = jest
        .spyOn(s, 'fetchOrderItems')
        .mockResolvedValueOnce([{ productId: 5, quantity: 1 }])
        .mockResolvedValueOnce([]);
      const handle = jest.spyOn(s, 'handlePaymentCompleted').mockResolvedValue(undefined);

      await service.procesarReintentosPaymentRetry();

      expect(dlqRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'payment_retry', orderId: 11, intentos: 5 }),
      );
      expect(outbox.guardar).toHaveBeenCalledWith(
        EventChannels.INVENTORY_FAILED,
        expect.objectContaining({ orderId: 11 }),
      );
      expect(redis.del).toHaveBeenCalledWith('inventory:payment-retry:11');
      expect(fetch).toHaveBeenCalledWith(12);
      expect(redis.del).toHaveBeenCalledWith('inventory:payment-retry:12');
      expect(handle).toHaveBeenCalledWith({
        orderId: 12,
        status: 'completed',
        transactionId: 'tx12',
        items: [{ productId: 5, quantity: 1 }],
      });
      expect(redis.set).toHaveBeenCalledWith(
        'inventory:payment-retry:13',
        JSON.stringify({ orderId: 13, status: 'completed', transactionId: 'tx13', attempt: 2 }),
        86400 * 3,
      );
    });

    it('captura errores de Redis sin lanzar', async () => {
      redis.keys.mockRejectedValueOnce(new Error('redis caído'));
      await expect(service.procesarReintentosPaymentRetry()).resolves.toBeUndefined();
    });
  });
});
