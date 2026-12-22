/* eslint-disable @typescript-eslint/no-explicit-any */
import { InventorySyncService } from '../inventory-sync.service';
import { EventChannels } from '@project/redis';

const mockHttpGet = jest.fn();
jest.mock('http', () => ({
  get: (...args: any[]) => mockHttpGet(...args),
}));

function httpOk(body: unknown): any {
  mockHttpGet.mockImplementation((_url: string, cb: any) => {
    const resp: any = {
      on: jest.fn((ev: string, fn: any) => {
        if (ev === 'data') fn(JSON.stringify(body));
        if (ev === 'end') fn();
        return resp;
      }),
    };
    cb(resp);
    return { on: jest.fn() };
  });
}

function httpFail(): void {
  mockHttpGet.mockImplementation(() => {
    const req: any = {};
    req.on = jest.fn((ev: string, fn: any) => {
      if (ev === 'error') fn(new Error('network down'));
      return req;
    });
    return req;
  });
}

describe('InventorySyncService — cobertura extendida', () => {
  let service: InventorySyncService;
  let repo: any;
  let reservationRepo: any;
  let dlqRepo: any;
  let updateQb: any;
  let archiveQb: any;
  let qrManager: any;
  let qr: any;
  let dataSource: any;
  let cb: any;
  let redis: any;
  let outbox: any;

  beforeEach(() => {
    jest.useFakeTimers();
    mockHttpGet.mockReset();
    httpOk([]);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    updateQb = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      setParameters: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
      getMany: jest.fn().mockResolvedValue([]),
    };
    archiveQb = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    repo = {
      find: jest.fn().mockResolvedValue([]),
      findOneBy: jest.fn().mockResolvedValue(null),
      create: jest.fn((data: any) => data),
      save: jest.fn(async (x: any) => x),
      createQueryBuilder: jest.fn(() => updateQb),
    };
    reservationRepo = { find: jest.fn().mockResolvedValue([]) };
    dlqRepo = {
      save: jest.fn().mockResolvedValue(undefined),
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    qrManager = {
      createQueryBuilder: jest.fn(() => archiveQb),
      findOneBy: jest.fn().mockResolvedValue(null),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn((_e: any, data: any) => data),
      save: jest.fn(async (x: any) => x),
    };
    qr = {
      connect: jest.fn().mockResolvedValue(undefined),
      startTransaction: jest.fn().mockResolvedValue(undefined),
      commitTransaction: jest.fn().mockResolvedValue(undefined),
      rollbackTransaction: jest.fn().mockResolvedValue(undefined),
      release: jest.fn().mockResolvedValue(undefined),
      manager: qrManager,
    };
    dataSource = { createQueryRunner: jest.fn(() => qr) };

    cb = {
      buscarRegistrosOdoo: jest.fn().mockResolvedValue([]),
      httpGet: jest.fn().mockResolvedValue({ data: null }),
      httpPatch: jest.fn().mockResolvedValue(undefined),
      crearRegistroOdoo: jest.fn(),
      ejecutarMetodoOdoo: jest.fn().mockResolvedValue(undefined),
      searchRead: jest.fn(),
    };
    redis = {
      subscribeStream: jest.fn().mockResolvedValue(undefined),
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
      keys: jest.fn().mockResolvedValue([]),
      setNx: jest.fn().mockResolvedValue(true),
    };
    outbox = {
      guardar: jest.fn().mockResolvedValue(undefined),
      guardarTransaccional: jest.fn().mockResolvedValue('outbox-id'),
    };

    service = new InventorySyncService(
      repo,
      reservationRepo,
      dlqRepo,
      dataSource,
      cb,
      redis,
      outbox,
      { get: (_k: string, d: unknown) => d } as any,
    );
    (service as any).updateProductStock = jest.fn().mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  describe('onModuleInit / handleStreamMessage', () => {
    it('se suscribe a los 5 canales con el consumer group inventory-service', async () => {
      await service.onModuleInit();

      expect(redis.subscribeStream).toHaveBeenCalledTimes(5);
      for (const ch of [
        EventChannels.PAYMENT_COMPLETED,
        EventChannels.ORDER_CREATED,
        EventChannels.PAYMENT_FAILED,
        EventChannels.ORDER_CANCELLED,
        EventChannels.PAYMENT_REFUNDED,
      ]) {
        expect(redis.subscribeStream).toHaveBeenCalledWith(ch, 'inventory-service', expect.any(Function));
      }
    });

    it('el callback de la suscripción despacha al handler correspondiente', async () => {
      await service.onModuleInit();
      const cbPaymentCompleted = redis.subscribeStream.mock.calls.find(
        (c: any[]) => c[0] === EventChannels.PAYMENT_COMPLETED,
      )[2];
      const spy = jest
        .spyOn(service as any, 'handlePaymentCompleted')
        .mockResolvedValue(undefined);

      await cbPaymentCompleted({ payload: JSON.stringify({ orderId: 5, status: 'paid', transactionId: 't' }) });

      expect(spy).toHaveBeenCalledWith({ orderId: 5, status: 'paid', transactionId: 't' });
    });

    it('handleStreamMessage enruta cada canal al método correcto', async () => {
      const msgs: Array<[string, string]> = [
        ['payment.completed', 'handlePaymentCompleted'],
        ['order.created', 'handleOrderCreated'],
        ['payment.failed', 'handlePaymentFailed'],
        ['order.cancelled', 'handleOrderCancelled'],
        ['payment.refunded', 'handlePaymentRefunded'],
      ];
      for (const [channel, method] of msgs) {
        const spy = jest.spyOn(service as any, method).mockResolvedValue(undefined);
        await (service as any).handleStreamMessage(channel, { payload: JSON.stringify({ orderId: 1 }) });
        expect(spy).toHaveBeenCalledWith({ orderId: 1 });
        spy.mockRestore();
      }
    });

    it('handleStreamMessage ignora canales desconocidos sin lanzar', async () => {
      await expect(
        (service as any).handleStreamMessage('canal.raro', { payload: '{}' }),
      ).resolves.toBeUndefined();
    });
  });

  describe('exportarCsv', () => {
    it('genera CSV con nombres de productos y escapa caracteres especiales', async () => {
      repo.find.mockResolvedValue([
        { productId: 1, stockDisponible: 5, stockReservado: 1, stockMinimo: 2, odooSyncedAt: '2026-01-01' },
        { productId: 2, stockDisponible: 0, stockReservado: 0, stockMinimo: 0, odooSyncedAt: null },
      ]);
      httpOk([{ id: 1, nombre: 'Producto, con coma' }, { id: 2, nombre: 'Normal' }]);

      const csv = await service.exportarCsv();
      const lines = csv.split('\n');

      expect(lines[0]).toBe('product_id,nombre,stock_disponible,stock_reservado,stock_minimo,odoo_synced_at');
      expect(lines[1]).toBe('1,"Producto, con coma",5,1,2,2026-01-01');
      expect(lines[2]).toBe('2,Normal,0,0,0,');
    });

    it('usa nombre por defecto si el product-service falla', async () => {
      repo.find.mockResolvedValue([
        { productId: 9, stockDisponible: 3, stockReservado: 0, stockMinimo: 1, odooSyncedAt: null },
      ]);
      httpFail();

      const csv = await service.exportarCsv();

      expect(csv).toContain('9,Producto #9,3,0,1,');
      expect(mockHttpGet).toHaveBeenCalled();
    });

    it('respeta forma { data: [...] } y escapa comillas en el nombre', async () => {
      repo.find.mockResolvedValue([
        { productId: 3, stockDisponible: 1, stockReservado: 0, stockMinimo: 0, odooSyncedAt: null },
      ]);
      httpOk({ data: [{ id: 3, nombre: 'Di "Grande"' }] });

      const csv = await service.exportarCsv();

      expect(csv.split('\n')[1]).toBe('3,"Di ""Grande""",1,0,0,');
    });

    it('devuelve solo la cabecera si no hay items', async () => {
      repo.find.mockResolvedValue([]);

      const csv = await service.exportarCsv();

      expect(csv).toBe('product_id,nombre,stock_disponible,stock_reservado,stock_minimo,odoo_synced_at');
      expect(mockHttpGet).not.toHaveBeenCalled();
    });

    it('soporta respuesta JSON inválida del product-service', async () => {
      repo.find.mockResolvedValue([
        { productId: 4, stockDisponible: 2, stockReservado: 0, stockMinimo: 0, odooSyncedAt: null },
      ]);
      mockHttpGet.mockImplementation((_url: string, cb: any) => {
        const resp: any = {
          on: jest.fn((ev: string, fn: any) => {
            if (ev === 'data') fn('no-es-json');
            if (ev === 'end') fn();
            return resp;
          }),
        };
        cb(resp);
        return { on: jest.fn() };
      });

      const csv = await service.exportarCsv();

      expect(csv).toContain('4,Producto #4,2,0,0,');
    });
  });

  describe('validateStock', () => {
    it('calcula disponible como disponible - reservado y marca suficiencia', async () => {
      repo.findOneBy
        .mockResolvedValueOnce({ productId: 1, stockDisponible: 10, stockReservado: 2 })
        .mockResolvedValueOnce({ productId: 2, stockDisponible: 3, stockReservado: 1 });

      const res = await service.validateStock([
        { productId: 1, quantity: 5 },
        { productId: 2, quantity: 5 },
      ]);

      expect(res.valid).toBe(false);
      expect(res.items).toEqual([
        { productId: 1, requested: 5, available: 8, sufficient: true },
        { productId: 2, requested: 5, available: 2, sufficient: false },
      ]);
    });

    it('trata producto inexistente como disponible 0 y nunca negativo', async () => {
      repo.findOneBy
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ productId: 2, stockDisponible: 1, stockReservado: 4 });

      const res = await service.validateStock([
        { productId: 1, quantity: 1 },
        { productId: 2, quantity: 0 },
      ]);

      expect(res.items[0].available).toBe(0);
      expect(res.items[0].sufficient).toBe(false);
      expect(res.items[1].available).toBe(0);
      expect(res.items[1].sufficient).toBe(true);
    });
  });

  describe('findLowStock', () => {
    it('mapea nombres del product-service para items bajo mínimo', async () => {
      updateQb.getMany.mockResolvedValue([
        { productId: 7, stockDisponible: 1, stockMinimo: 5 },
        { productId: 8, stockDisponible: 0, stockMinimo: 3 },
      ]);
      httpOk([{ id: 7, nombre: 'Arroz' }]);

      const res = await service.findLowStock();

      expect(updateQb.where).toHaveBeenCalledWith('i.stock_disponible < i.stock_minimo');
      expect(updateQb.andWhere).toHaveBeenCalledWith('i.stock_minimo > 0');
      expect(res).toEqual([
        { productId: 7, nombre: 'Arroz', stockDisponible: 1, stockMinimo: 5 },
        { productId: 8, nombre: 'Producto #8', stockDisponible: 0, stockMinimo: 3 },
      ]);
    });

    it('no consulta el product-service si no hay items', async () => {
      updateQb.getMany.mockResolvedValue([]);

      const res = await service.findLowStock();

      expect(res).toEqual([]);
      expect(mockHttpGet).not.toHaveBeenCalled();
    });

    it('usa nombre por defecto si el product-service falla', async () => {
      updateQb.getMany.mockResolvedValue([{ productId: 9, stockDisponible: 0, stockMinimo: 1 }]);
      httpFail();

      const res = await service.findLowStock();

      expect(res[0].nombre).toBe('Producto #9');
    });
  });

  describe('helpers de dedup y locks', () => {
    it('isProcessed consulta la clave inventory:processed:*', async () => {
      redis.get.mockResolvedValueOnce('1');
      await expect((service as any).isProcessed('paid-order:1')).resolves.toBe(true);
      expect(redis.get).toHaveBeenCalledWith('inventory:processed:paid-order:1');

      redis.get.mockResolvedValueOnce(null);
      await expect((service as any).isProcessed('paid-order:2')).resolves.toBe(false);
    });

    it('markProcessed persiste 30 días', async () => {
      await (service as any).markProcessed('paid-order:1');
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:paid-order:1', '1', 86400 * 30);
    });

    it('adquirirLock y liberarLock usan la clave inventory:lock:*', async () => {
      await expect((service as any).adquirirLock('paid-order:1')).resolves.toBe(true);
      expect(redis.setNx).toHaveBeenCalledWith('inventory:lock:paid-order:1', '1', 120);

      await (service as any).liberarLock('paid-order:1');
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:paid-order:1');
    });

    it('liberarLock no propaga errores de Redis', async () => {
      redis.del.mockRejectedValueOnce(new Error('redis caído'));
      await expect((service as any).liberarLock('x')).resolves.toBeUndefined();
    });
  });

  describe('colas de reintento en Redis', () => {
    it('encolarReintentoOdoo guarda JSON con TTL de 3 días', async () => {
      const entry = { orderId: 1, productId: 2, quantity: 3, attempt: 1 };
      await (service as any).encolarReintentoOdoo(entry);

      expect(redis.set).toHaveBeenCalledWith(
        'inventory:odoo-retry:1:2',
        JSON.stringify(entry),
        86400 * 3,
      );
    });

    it('encolarReintentoReembolsoOdoo guarda JSON con TTL de 3 días', async () => {
      const entry = { orderId: 1, productId: 2, quantity: 3, paymentId: 9, attempt: 1 };
      await (service as any).encolarReintentoReembolsoOdoo(entry);

      expect(redis.set).toHaveBeenCalledWith(
        'inventory:odoo-refund-retry:1:2',
        JSON.stringify(entry),
        86400 * 3,
      );
    });
  });

  describe('procesarReintentosOdoo', () => {
    beforeEach(() => {
      (service as any).al4LocationId = 10;
      repo.find.mockResolvedValue([{ productId: 1 }]);
      reservationRepo.find.mockResolvedValue([{ orderId: 1 }]);
    });

    it('reintenta deducción Odoo y la marca exitosa si Odoo responde bien', async () => {
      redis.get.mockImplementation(async (key: string) =>
        key === 'inventory:odoo-retry:1:1'
          ? JSON.stringify({ orderId: 1, productId: 1, quantity: 2, attempt: 1 })
          : null,
      );
      (service as any).deducirStockOdoo = jest.fn().mockResolvedValue('ok');
      (service as any).ajustarPendienteOdoo = jest.fn().mockResolvedValue(undefined);

      await service.procesarReintentosOdoo();

      expect((service as any).deducirStockOdoo).toHaveBeenCalledWith(1, 2);
      expect(redis.del).toHaveBeenCalledWith('inventory:odoo-retry:1:1');
      expect((service as any).ajustarPendienteOdoo).toHaveBeenCalledWith(1, -2);
    });

    it('incrementa attempt y reencola si Odoo vuelve a fallar', async () => {
      const entry = { orderId: 1, productId: 1, quantity: 2, attempt: 2 };
      redis.get.mockImplementation(async (key: string) =>
        key === 'inventory:odoo-retry:1:1' ? JSON.stringify(entry) : null,
      );
      (service as any).deducirStockOdoo = jest.fn().mockResolvedValue('failed');
      (service as any).ajustarPendienteOdoo = jest.fn().mockResolvedValue(undefined);

      await service.procesarReintentosOdoo();

      expect(redis.set).toHaveBeenCalledWith(
        'inventory:odoo-retry:1:1',
        JSON.stringify({ ...entry, attempt: 3 }),
        86400 * 3,
      );
      expect((service as any).ajustarPendienteOdoo).not.toHaveBeenCalled();
    });

    it('manda a DLQ al agotar 5 intentos de deducción', async () => {
      redis.get.mockImplementation(async (key: string) =>
        key === 'inventory:odoo-retry:1:1'
          ? JSON.stringify({ orderId: 1, productId: 1, quantity: 2, attempt: 5 })
          : null,
      );

      await service.procesarReintentosOdoo();

      expect(dlqRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: 'odoo_stock_deduction',
          origen: 'procesarReintentosOdoo',
          orderId: 1,
          productId: 1,
          intentos: 5,
          estado: 'pendiente',
        }),
      );
      expect(redis.del).toHaveBeenCalledWith('inventory:odoo-retry:1:1');
    });

    it('reintenta reposición por reembolso y ajusta delta positivo', async () => {
      redis.get.mockImplementation(async (key: string) =>
        key === 'inventory:odoo-refund-retry:1:1'
          ? JSON.stringify({ orderId: 1, productId: 1, quantity: 2, paymentId: 9, attempt: 1 })
          : null,
      );
      (service as any).restaurarStockOdoo = jest.fn().mockResolvedValue('ok');
      (service as any).ajustarPendienteOdoo = jest.fn().mockResolvedValue(undefined);

      await service.procesarReintentosOdoo();

      expect((service as any).restaurarStockOdoo).toHaveBeenCalledWith(1, 2, 9);
      expect(redis.del).toHaveBeenCalledWith('inventory:odoo-refund-retry:1:1');
      expect((service as any).ajustarPendienteOdoo).toHaveBeenCalledWith(1, 2);
    });

    it('manda a DLQ al agotar 5 intentos de reposición', async () => {
      redis.get.mockImplementation(async (key: string) =>
        key === 'inventory:odoo-refund-retry:1:1'
          ? JSON.stringify({ orderId: 1, productId: 1, quantity: 2, attempt: 5 })
          : null,
      );

      await service.procesarReintentosOdoo();

      expect(dlqRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'odoo_stock_refund', intentos: 5 }),
      );
    });

    it('no hace nada si no hay ubicación AL4', async () => {
      jest.spyOn(service as any, 'getAl4LocationId').mockResolvedValue(null);

      await service.procesarReintentosOdoo();

      expect(repo.find).not.toHaveBeenCalled();
    });

    it('traga el error de nivel superior', async () => {
      repo.find.mockRejectedValue(new Error('boom'));

      await expect(service.procesarReintentosOdoo()).resolves.toBeUndefined();
    });
  });

  describe('getAl4LocationId', () => {
    it('encuentra la ubicación y la cachea', async () => {
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([{ id: 42 }]);

      await expect((service as any).getAl4LocationId()).resolves.toBe(42);
      await expect((service as any).getAl4LocationId()).resolves.toBe(42);
      expect(cb.buscarRegistrosOdoo).toHaveBeenCalledTimes(1);
    });

    it('devuelve null si no existe la ubicación', async () => {
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([]);
      await expect((service as any).getAl4LocationId()).resolves.toBeNull();
    });

    it('devuelve null si Odoo lanza error', async () => {
      cb.buscarRegistrosOdoo.mockRejectedValueOnce(new Error('timeout'));
      await expect((service as any).getAl4LocationId()).resolves.toBeNull();
    });
  });

  describe('helpers HTTP', () => {
    it('fetchProduct devuelve data y null en error o sin data', async () => {
      cb.httpGet.mockResolvedValueOnce({ data: { id: 1, stock: 5 } });
      await expect((service as any).fetchProduct(1)).resolves.toEqual({ id: 1, stock: 5 });

      cb.httpGet.mockResolvedValueOnce({ data: undefined });
      await expect((service as any).fetchProduct(1)).resolves.toBeNull();

      cb.httpGet.mockRejectedValueOnce(new Error('down'));
      await expect((service as any).fetchProduct(1)).resolves.toBeNull();
    });

    it('fetchOrderItems mapea items camelCase y snake_case', async () => {
      cb.httpGet.mockResolvedValueOnce({
        data: { items: [{ productId: 1, quantity: 2 }, { product_id: 3, quantity: 4 }] },
      });

      const items = await (service as any).fetchOrderItems(7);

      expect(items).toEqual([
        { productId: 1, quantity: 2 },
        { productId: 3, quantity: 4 },
      ]);
    });

    it('fetchOrderItems devuelve [] si la orden no existe o falla', async () => {
      cb.httpGet.mockResolvedValueOnce({ data: {} });
      await expect((service as any).fetchOrderItems(7)).resolves.toEqual([]);

      cb.httpGet.mockRejectedValueOnce(new Error('down'));
      await expect((service as any).fetchOrderItems(7)).resolves.toEqual([]);
    });

    it('updateProductStock hace PATCH y traga errores', async () => {
      delete (service as any).updateProductStock;

      await (service as any).updateProductStock(5, 12);
      expect(cb.httpPatch).toHaveBeenCalledWith(
        'http://localhost:3001/api/v1/products/5',
        { stock: 12 },
      );

      cb.httpPatch.mockRejectedValueOnce(new Error('down'));
      await expect((service as any).updateProductStock(5, 12)).resolves.toBeUndefined();
    });
  });

  describe('operaciones atómicas', () => {
    it('reservarStockAtomico devuelve true/false según affected', async () => {
      await expect((service as any).reservarStockAtomico(qr, 1, 2)).resolves.toBe(true);
      expect(archiveQb.update).toHaveBeenCalled();

      archiveQb.execute.mockResolvedValueOnce({ affected: 0 });
      await expect((service as any).reservarStockAtomico(qr, 1, 2)).resolves.toBe(false);

      archiveQb.execute.mockResolvedValueOnce({ affected: undefined });
      await expect((service as any).reservarStockAtomico(qr, 1, 2)).resolves.toBe(false);
    });

    it('liberarStockAtomico ejecuta UPDATE con GREATEST', async () => {
      await (service as any).liberarStockAtomico(qr, 1, 2);

      const setArg = archiveQb.set.mock.calls[0][0];
      expect(setArg.stockReservado()).toBe('GREATEST(0, stock_reservado - :qty)');
      expect(archiveQb.where).toHaveBeenCalledWith('product_id = :pid', { pid: 1, qty: 2 });
    });
  });

  describe('asegurarInventoryItem', () => {
    it('no crea el item si ya existe', async () => {
      qrManager.findOneBy.mockResolvedValueOnce({ id: 1, productId: 3 });

      await expect((service as any).asegurarInventoryItem(qr, 3)).resolves.toBe(true);
      expect(qrManager.save).not.toHaveBeenCalled();
    });

    it('crea el item con el stock del product-service si no existe', async () => {
      cb.httpGet.mockResolvedValueOnce({ data: { id: 3, stock: 7 } });

      await expect((service as any).asegurarInventoryItem(qr, 3)).resolves.toBe(true);

      expect(qrManager.create).toHaveBeenCalledWith(expect.anything(), {
        productId: 3,
        stockDisponible: 7,
        stockReservado: 0,
        stockMinimo: 5,
      });
      expect(qrManager.save).toHaveBeenCalled();
    });

    it('usa stock 0 si no se puede obtener el producto', async () => {
      cb.httpGet.mockRejectedValueOnce(new Error('down'));

      await (service as any).asegurarInventoryItem(qr, 3);

      expect(qrManager.save).toHaveBeenCalledWith(
        expect.objectContaining({ stockDisponible: 0 }),
      );
    });
  });

  describe('ajustarPendienteOdoo', () => {
    it('no hace nada si delta es 0', async () => {
      await (service as any).ajustarPendienteOdoo(1, 0);
      expect(repo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('ejecuta UPDATE con COALESCE y delta', async () => {
      await (service as any).ajustarPendienteOdoo(1, 3);

      const setArg = updateQb.set.mock.calls[0][0];
      expect(setArg.stockPendienteOdoo()).toBe('COALESCE(stock_pendiente_odoo, 0) + :delta');
      expect(updateQb.setParameters).toHaveBeenCalledWith({ delta: 3 });
    });

    it('traga errores de BD', async () => {
      updateQb.execute.mockRejectedValueOnce(new Error('db down'));
      await expect((service as any).ajustarPendienteOdoo(1, 3)).resolves.toBeUndefined();
    });
  });

  describe('reintentos inmediatos Odoo', () => {
    it('deducirConReintentosOdoo no reintenta si el primer intento va bien', async () => {
      (service as any).deducirStockOdoo = jest.fn().mockResolvedValue('ok');

      await expect((service as any).deducirConReintentosOdoo(1, 2)).resolves.toBe('ok');
      expect((service as any).deducirStockOdoo).toHaveBeenCalledTimes(1);
    });

    it('deducirConReintentosOdoo reintenta hasta 2 veces y luego devuelve failed', async () => {
      (service as any).deducirStockOdoo = jest.fn().mockResolvedValue('failed');

      const p = (service as any).deducirConReintentosOdoo(1, 2);
      await jest.advanceTimersByTimeAsync(1000);
      await jest.advanceTimersByTimeAsync(2000);

      await expect(p).resolves.toBe('failed');
      expect((service as any).deducirStockOdoo).toHaveBeenCalledTimes(3);
    });

    it('deducirConReintentosOdoo se detiene cuando un reintento tiene éxito', async () => {
      (service as any).deducirStockOdoo = jest
        .fn()
        .mockResolvedValueOnce('failed')
        .mockResolvedValueOnce('ok');

      const p = (service as any).deducirConReintentosOdoo(1, 2);
      await jest.advanceTimersByTimeAsync(1000);

      await expect(p).resolves.toBe('ok');
      expect((service as any).deducirStockOdoo).toHaveBeenCalledTimes(2);
    });

    it('restaurarConReintentosOdoo reintenta y propaga paymentId', async () => {
      (service as any).restaurarStockOdoo = jest
        .fn()
        .mockResolvedValueOnce('failed')
        .mockResolvedValueOnce('ok');

      const p = (service as any).restaurarConReintentosOdoo(1, 2, 9);
      await jest.advanceTimersByTimeAsync(1000);

      await expect(p).resolves.toBe('ok');
      expect((service as any).restaurarStockOdoo).toHaveBeenCalledWith(1, 2, 9);
      expect((service as any).restaurarStockOdoo).toHaveBeenCalledTimes(2);
    });

    it('restaurarConReintentosOdoo devuelve failed tras 3 intentos', async () => {
      (service as any).restaurarStockOdoo = jest.fn().mockResolvedValue('failed');

      const p = (service as any).restaurarConReintentosOdoo(1, 2);
      await jest.advanceTimersByTimeAsync(1000);
      await jest.advanceTimersByTimeAsync(2000);

      await expect(p).resolves.toBe('failed');
    });
  });

  describe('handleOrderCreated — casos límite', () => {
    it('omite productIds no numéricos y confirma la orden vacía', async () => {
      await (service as any).handleOrderCreated({
        orderId: 10,
        items: [{ productId: 'abc', quantity: 1, price: 1 }],
      });

      expect(archiveQb.update).not.toHaveBeenCalled();
      expect(outbox.guardarTransaccional).toHaveBeenCalledWith(
        qr,
        EventChannels.INVENTORY_RESERVED,
        { orderId: 10, exito: true },
      );
      expect(qr.commitTransaction).toHaveBeenCalled();
    });

    it('ignora una orden concurrente con violación de índice único (23505)', async () => {
      qrManager.save.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: '23505' }));

      await (service as any).handleOrderCreated({
        orderId: 11,
        items: [{ productId: 3, quantity: 1, price: 1 }],
      });

      expect(qr.rollbackTransaction).toHaveBeenCalled();
      expect(outbox.guardar).not.toHaveBeenCalled();
    });

    it('publica inventory.failed ante un error genérico', async () => {
      qrManager.save.mockRejectedValueOnce(new Error('boom'));

      await (service as any).handleOrderCreated({
        orderId: 12,
        items: [{ productId: 3, quantity: 1, price: 1 }],
      });

      expect(outbox.guardar).toHaveBeenCalledWith(EventChannels.INVENTORY_FAILED, {
        orderId: 12,
        error: 'boom',
      });
      expect(qr.release).toHaveBeenCalled();
    });

    it('acepta ordenId como alias de orderId', async () => {
      await (service as any).handleOrderCreated({
        ordenId: 13,
        items: [{ productId: 3, quantity: 1, price: 1 }],
      });

      expect(outbox.guardarTransaccional).toHaveBeenCalledWith(
        qr,
        EventChannels.INVENTORY_RESERVED,
        { orderId: 13, exito: true },
      );
    });
  });

  describe('handlePaymentCompleted — casos adicionales', () => {
    it('ignora si otra instancia tiene el lock', async () => {
      redis.setNx.mockResolvedValueOnce(false);
      (service as any).fetchOrderItems = jest.fn();

      await (service as any).handlePaymentCompleted({
        orderId: 20,
        transactionId: 'tx',
        status: 'completed',
        items: [{ productId: 1, quantity: 1 }],
      });

      expect((service as any).fetchOrderItems).not.toHaveBeenCalled();
      expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
    });

    it('encola reintento payment-retry si no hay items', async () => {
      (service as any).fetchOrderItems = jest.fn().mockResolvedValue([]);

      await (service as any).handlePaymentCompleted({
        orderId: 21,
        transactionId: 'tx-21',
        status: 'completed',
      });

      expect(redis.set).toHaveBeenCalledWith(
        'inventory:payment-retry:21',
        JSON.stringify({ orderId: 21, transactionId: 'tx-21', status: 'completed', attempt: 1 }),
        86400 * 3,
      );
      expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
    });

    it('ignora duplicado si la orden ya tenía reservas deducted', async () => {
      qrManager.find.mockResolvedValueOnce([]);
      qrManager.count.mockResolvedValueOnce(2);

      await (service as any).handlePaymentCompleted({
        orderId: 22,
        transactionId: 'tx-22',
        status: 'completed',
        items: [{ productId: 1, quantity: 1 }],
      });

      expect(qr.rollbackTransaction).toHaveBeenCalled();
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:paid-order:22', '1', 86400 * 30);
      expect(outbox.guardar).not.toHaveBeenCalled();
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:paid-order:22');
    });

    it('deduce stock libre cuando no hay reservas y actualiza product-service', async () => {
      qrManager.find.mockResolvedValueOnce([]);
      qrManager.count.mockResolvedValueOnce(0);
      (service as any).deducirConReintentosOdoo = jest.fn().mockResolvedValue('ok');
      (service as any).ajustarPendienteOdoo = jest.fn().mockResolvedValue(undefined);
      repo.findOneBy.mockResolvedValueOnce({ productId: 5, stockDisponible: 8 });

      await (service as any).handlePaymentCompleted({
        orderId: 23,
        transactionId: 'tx-23',
        status: 'completed',
        items: [{ productId: 5, quantity: 2 }],
      });

      expect(archiveQb.where).toHaveBeenCalledWith(
        'product_id = :pid AND stock_disponible - stock_reservado >= :qty',
        { pid: 5, qty: 2 },
      );
      expect((service as any).updateProductStock).toHaveBeenCalledWith(5, 8);
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:paid-order:23', '1', 86400 * 30);
    });

    it('encola reintento y publica fallo si Odoo falla tras la deducción local', async () => {
      qrManager.find.mockResolvedValueOnce([
        { orderId: 24, productId: 6, quantity: 1, status: 'reserved' },
      ]);
      qrManager.count.mockResolvedValueOnce(0);
      (service as any).deducirConReintentosOdoo = jest.fn().mockResolvedValue('failed');
      (service as any).ajustarPendienteOdoo = jest.fn().mockResolvedValue(undefined);

      await (service as any).handlePaymentCompleted({
        orderId: 24,
        transactionId: 'tx-24',
        status: 'completed',
        items: [{ productId: 6, quantity: 1 }],
      });

      expect(redis.set).toHaveBeenCalledWith(
        'inventory:odoo-retry:24:6',
        JSON.stringify({ orderId: 24, productId: 6, quantity: 1, attempt: 1 }),
        86400 * 3,
      );
      expect(outbox.guardar).toHaveBeenCalledWith(
        EventChannels.INVENTORY_FAILED,
        expect.objectContaining({ orderId: 24, failedItems: [{ productId: 6, quantity: 1 }] }),
      );
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:paid-order:24', '1', 86400 * 30);
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:paid-order:24');
    });

    it('publica fallo si la transacción lanza un error inesperado', async () => {
      qrManager.find.mockRejectedValueOnce(new Error('conexión perdida'));

      await (service as any).handlePaymentCompleted({
        orderId: 25,
        transactionId: 'tx-25',
        status: 'completed',
        items: [{ productId: 1, quantity: 1 }],
      });

      expect(qr.rollbackTransaction).toHaveBeenCalled();
      expect(outbox.guardar).toHaveBeenCalledWith(EventChannels.INVENTORY_FAILED, {
        orderId: 25,
        error: 'conexión perdida',
      });
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:paid-order:25');
    });
  });

  describe('handlePaymentFailed', () => {
    it('libera reservas y marca la orden como procesada', async () => {
      (service as any).liberarReservasOrden = jest.fn().mockResolvedValue(undefined);

      await (service as any).handlePaymentFailed({
        orderId: 30,
        transactionId: 'tx-30',
        error: 'rechazado',
      });

      expect((service as any).liberarReservasOrden).toHaveBeenCalledWith(30);
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:failed:30:tx-30', '1', 86400 * 30);
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:failed:30:tx-30');
    });

    it('usa notx cuando no hay transactionId', async () => {
      (service as any).liberarReservasOrden = jest.fn().mockResolvedValue(undefined);

      await (service as any).handlePaymentFailed({ orderId: 31 });

      expect(redis.setNx).toHaveBeenCalledWith('inventory:lock:failed:31:notx', '1', 120);
      expect((service as any).liberarReservasOrden).toHaveBeenCalledWith(31);
    });

    it('ignora duplicados (dedup Redis)', async () => {
      redis.get.mockResolvedValueOnce('1');
      (service as any).liberarReservasOrden = jest.fn();

      await (service as any).handlePaymentFailed({ orderId: 32, transactionId: 't' });

      expect(redis.setNx).not.toHaveBeenCalled();
      expect((service as any).liberarReservasOrden).not.toHaveBeenCalled();
    });

    it('ignora si otra instancia tiene el lock', async () => {
      redis.setNx.mockResolvedValueOnce(false);
      (service as any).liberarReservasOrden = jest.fn();

      await (service as any).handlePaymentFailed({ orderId: 33, transactionId: 't' });

      expect((service as any).liberarReservasOrden).not.toHaveBeenCalled();
    });
  });

  describe('handleOrderCancelled', () => {
    it('ignora payload sin orderId', async () => {
      await (service as any).handleOrderCancelled({ motivo: 'x' });
      expect(redis.get).not.toHaveBeenCalled();
    });

    it('ignora duplicados', async () => {
      redis.get.mockResolvedValueOnce('1');
      (service as any).liberarReservasOrden = jest.fn();

      await (service as any).handleOrderCancelled({ orderId: 40 });

      expect((service as any).liberarReservasOrden).not.toHaveBeenCalled();
    });

    it('ignora si otra instancia tiene el lock', async () => {
      redis.setNx.mockResolvedValueOnce(false);
      (service as any).liberarReservasOrden = jest.fn();

      await (service as any).handleOrderCancelled({ orderId: 40 });

      expect((service as any).liberarReservasOrden).not.toHaveBeenCalled();
    });

    it('acepta ordenId y libera reservas', async () => {
      (service as any).liberarReservasOrden = jest.fn().mockResolvedValue(undefined);

      await (service as any).handleOrderCancelled({ ordenId: 41, motivo: 'x' });

      expect((service as any).liberarReservasOrden).toHaveBeenCalledWith(41);
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:cancelled:41', '1', 86400 * 30);
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:cancelled:41');
    });
  });

  describe('liberarReservasOrden', () => {
    it('no abre transacción si no hay reservas activas', async () => {
      reservationRepo.find.mockResolvedValueOnce([]);

      await (service as any).liberarReservasOrden(50);

      expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
    });

    it('libera cada reserva y las marca como released', async () => {
      reservationRepo.find.mockResolvedValueOnce([
        { orderId: 51, productId: 1, quantity: 2, status: 'reserved' },
        { orderId: 51, productId: 2, quantity: 1, status: 'reserved' },
      ]);

      await (service as any).liberarReservasOrden(51);

      const sets = archiveQb.set.mock.calls.map((c: any[]) => c[0]);
      expect(sets[0].stockReservado()).toBe('GREATEST(0, stock_reservado - :qty)');
      expect(sets[2]).toEqual({ status: 'released' });
      expect(qr.commitTransaction).toHaveBeenCalled();
      expect(qr.release).toHaveBeenCalled();
    });

    it('hace rollback y relanza si falla la liberación', async () => {
      reservationRepo.find.mockResolvedValueOnce([
        { orderId: 52, productId: 1, quantity: 2, status: 'reserved' },
      ]);
      archiveQb.execute.mockRejectedValueOnce(new Error('deadlock'));

      await expect((service as any).liberarReservasOrden(52)).rejects.toThrow('deadlock');
      expect(qr.rollbackTransaction).toHaveBeenCalled();
      expect(qr.release).toHaveBeenCalled();
    });
  });

  describe('restaurarStockOdoo', () => {
    beforeEach(() => {
      (service as any).al4LocationId = 10;
      (service as any).fetchProduct = jest.fn().mockResolvedValue({ odooId: 500, nombre: 'Arroz' });
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string, domain?: any) => {
        if (model === 'product.product') return [{ type: 'consu', uom_id: [3] }];
        if (model === 'stock.picking') return [];
        if (model === 'stock.location') return [{ id: 9 }];
        if (model === 'stock.picking.type') return [{ id: 20 }];
        if (model === 'stock.quant') return [{ inventory_quantity: 5 }];
        void domain;
        return [];
      });
      cb.crearRegistroOdoo = jest.fn().mockResolvedValue({ id: 77 });
      cb.ejecutarMetodoOdoo = jest.fn().mockResolvedValue(undefined);
    });

    it('devuelve failed si no hay ubicación AL4', async () => {
      (service as any).al4LocationId = null;
      cb.buscarRegistrosOdoo.mockResolvedValue([]);

      await expect((service as any).restaurarStockOdoo(1, 2, 9)).resolves.toBe('failed');
    });

    it('devuelve skipped si el producto no tiene odoo_id', async () => {
      (service as any).fetchProduct.mockResolvedValueOnce({ id: 1 });

      await expect((service as any).restaurarStockOdoo(1, 2, 9)).resolves.toBe('skipped');
    });

    it('devuelve skipped si el producto no existe en Odoo', async () => {
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string) =>
        model === 'product.product' ? [] : [],
      );

      await expect((service as any).restaurarStockOdoo(1, 2, 9)).resolves.toBe('skipped');
    });

    it('devuelve skipped si el producto Odoo es tipo service', async () => {
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string) =>
        model === 'product.product' ? [{ type: 'service', uom_id: [3] }] : [],
      );

      await expect((service as any).restaurarStockOdoo(1, 2, 9)).resolves.toBe('skipped');
    });

    it('es idempotente si el picking de devolución ya existe', async () => {
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string) => {
        if (model === 'product.product') return [{ type: 'consu', uom_id: [3] }];
        if (model === 'stock.picking') return [{ id: 55 }];
        return [];
      });

      await expect((service as any).restaurarStockOdoo(1, 2, 9)).resolves.toBe('ok');
      expect(cb.crearRegistroOdoo).not.toHaveBeenCalled();
    });

    it('devuelve failed si no hay ubicación customer', async () => {
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string, domain?: any) => {
        if (model === 'product.product') return [{ type: 'consu', uom_id: [3] }];
        if (model === 'stock.picking') return [];
        if (model === 'stock.location' && domain?.[0]?.[0] === 'usage') return [];
        return [{ id: 1 }];
      });

      await expect((service as any).restaurarStockOdoo(1, 2, 9)).resolves.toBe('failed');
    });

    it('devuelve failed si no hay picking_type incoming ni internal', async () => {
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string) => {
        if (model === 'product.product') return [{ type: 'consu', uom_id: [3] }];
        if (model === 'stock.location') return [{ id: 9 }];
        if (model === 'stock.picking.type') return [];
        return [];
      });

      await expect((service as any).restaurarStockOdoo(1, 2, 9)).resolves.toBe('failed');
    });

    it('devuelve failed si no se puede crear el picking', async () => {
      cb.crearRegistroOdoo = jest.fn().mockResolvedValue({});

      await expect((service as any).restaurarStockOdoo(1, 2, 9)).resolves.toBe('failed');
    });

    it('completa la devolución en Odoo y tolera fallos de action_assign y de logs de quant', async () => {
      cb.ejecutarMetodoOdoo = jest
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('assign'))
        .mockResolvedValueOnce(undefined);
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string, domain?: any) => {
        if (model === 'product.product') return [{ type: 'consu', uom_id: [3] }];
        if (model === 'stock.picking') return [];
        if (model === 'stock.location') return [{ id: 9 }];
        if (model === 'stock.picking.type') return [{ id: 20 }];
        if (model === 'stock.quant') throw new Error('quant fail');
        void domain;
        return [];
      });

      await expect((service as any).restaurarStockOdoo(1, 2, 9)).resolves.toBe('ok');

      expect(cb.crearRegistroOdoo).toHaveBeenCalledWith(
        'stock.picking',
        expect.objectContaining({ name: 'ECOM-REFUND-P500-9', location_id: 9, location_dest_id: 10 }),
      );
      expect(cb.ejecutarMetodoOdoo).toHaveBeenCalledWith('stock.picking', 'action_confirm', [77]);
      expect(cb.ejecutarMetodoOdoo).toHaveBeenCalledWith('stock.picking', 'button_validate', [77]);
    });

    it('traga un error de Odoo y devuelve failed', async () => {
      cb.crearRegistroOdoo = jest.fn().mockRejectedValue(new Error('rpc down'));

      await expect((service as any).restaurarStockOdoo(1, 2, 9)).resolves.toBe('failed');
    });
  });

  describe('deducirStockOdoo', () => {
    beforeEach(() => {
      (service as any).al4LocationId = 10;
      (service as any).fetchProduct = jest.fn().mockResolvedValue({ odooId: 500, nombre: 'Arroz' });
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string) => {
        if (model === 'product.product') return [{ type: 'consu', uom_id: [3] }];
        if (model === 'stock.location') return [{ id: 9 }];
        if (model === 'stock.picking.type') return [{ id: 20 }];
        if (model === 'stock.quant') return [{ inventory_quantity: 5 }];
        return [];
      });
      cb.crearRegistroOdoo = jest.fn().mockResolvedValue({ id: 88 });
      cb.ejecutarMetodoOdoo = jest.fn().mockResolvedValue(undefined);
    });

    it('devuelve failed si no hay ubicación AL4', async () => {
      (service as any).al4LocationId = null;
      cb.buscarRegistrosOdoo.mockResolvedValue([]);

      await expect((service as any).deducirStockOdoo(1, 2)).resolves.toBe('failed');
    });

    it('devuelve skipped si el producto no tiene odoo_id', async () => {
      (service as any).fetchProduct.mockResolvedValueOnce({ id: 1 });

      await expect((service as any).deducirStockOdoo(1, 2)).resolves.toBe('skipped');
    });

    it('devuelve skipped si el producto no existe en Odoo', async () => {
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string) =>
        model === 'product.product' ? [] : [],
      );

      await expect((service as any).deducirStockOdoo(1, 2)).resolves.toBe('skipped');
    });

    it('devuelve skipped si el producto es tipo service', async () => {
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string) =>
        model === 'product.product' ? [{ type: 'service' }] : [],
      );

      await expect((service as any).deducirStockOdoo(1, 2)).resolves.toBe('skipped');
    });

    it('devuelve failed si no hay ubicación customer', async () => {
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string) => {
        if (model === 'product.product') return [{ type: 'consu', uom_id: [3] }];
        if (model === 'stock.location') return [];
        return [{ id: 1 }];
      });

      await expect((service as any).deducirStockOdoo(1, 2)).resolves.toBe('failed');
    });

    it('devuelve failed si no hay picking_type outgoing', async () => {
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string) => {
        if (model === 'product.product') return [{ type: 'consu', uom_id: [3] }];
        if (model === 'stock.location') return [{ id: 9 }];
        if (model === 'stock.picking.type') return [];
        return [];
      });

      await expect((service as any).deducirStockOdoo(1, 2)).resolves.toBe('failed');
    });

    it('devuelve failed si no se puede crear el picking', async () => {
      cb.crearRegistroOdoo = jest.fn().mockResolvedValue({});

      await expect((service as any).deducirStockOdoo(1, 2)).resolves.toBe('failed');
    });

    it('completa la deducción en Odoo y tolera fallos de action_assign y de logs de quant', async () => {
      cb.ejecutarMetodoOdoo = jest
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('assign'))
        .mockResolvedValueOnce(undefined);
      cb.buscarRegistrosOdoo.mockImplementation(async (model: string) => {
        if (model === 'product.product') return [{ type: 'consu', is_storable: true, uom_id: 3 }];
        if (model === 'stock.location') return [{ id: 9 }];
        if (model === 'stock.picking.type') return [{ id: 20 }];
        if (model === 'stock.quant') throw new Error('quant fail');
        return [];
      });

      await expect((service as any).deducirStockOdoo(1, 2)).resolves.toBe('ok');

      expect(cb.crearRegistroOdoo).toHaveBeenCalledWith(
        'stock.picking',
        expect.objectContaining({
          picking_type_id: 20,
          location_id: 10,
          location_dest_id: 9,
        }),
      );
      expect(cb.ejecutarMetodoOdoo).toHaveBeenCalledWith('stock.picking', 'action_confirm', [88]);
      expect(cb.ejecutarMetodoOdoo).toHaveBeenCalledWith('stock.picking', 'button_validate', [88]);
    });

    it('traga un error de Odoo y devuelve failed', async () => {
      cb.ejecutarMetodoOdoo = jest.fn().mockRejectedValue(new Error('rpc down'));

      await expect((service as any).deducirStockOdoo(1, 2)).resolves.toBe('failed');
    });
  });

  describe('syncWithOdoo — casos adicionales', () => {
    beforeEach(() => {
      (service as any).al4LocationId = 10;
    });

    it('sale si no hay quants', async () => {
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([]);

      await service.syncWithOdoo();

      expect(cb.httpGet).not.toHaveBeenCalled();
      expect(repo.find).not.toHaveBeenCalled();
    });

    it('usa inventory_quantity cuando quantity es 0', async () => {
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([
        { product_id: [500], quantity: 0, inventory_quantity: 4 },
      ]);
      cb.httpGet.mockResolvedValueOnce({ data: [{ id: 50, odooId: 500 }] });
      repo.find.mockResolvedValueOnce([{ productId: 50 }]);

      await service.syncWithOdoo();

      expect(updateQb.setParameters).toHaveBeenCalledWith({ odooQty: 4 });
    });

    it('ignora quants sin cantidad efectiva o con product_id inválido', async () => {
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([
        { product_id: [500], quantity: 0, inventory_quantity: 0 },
        { product_id: 'abc', quantity: 3, inventory_quantity: 0 },
      ]);

      await service.syncWithOdoo();

      expect(cb.httpGet).not.toHaveBeenCalled();
    });

    it('sale si falla el catálogo de productos (mapa vacío)', async () => {
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([
        { product_id: [500], quantity: 5, inventory_quantity: 5 },
      ]);
      cb.httpGet.mockRejectedValueOnce(new Error('down'));

      await service.syncWithOdoo();

      expect(repo.find).not.toHaveBeenCalled();
    });

    it('soporta respuesta { data: { data: [...] } } y crea items nuevos', async () => {
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([
        { product_id: [600], quantity: 0, inventory_quantity: 9 },
      ]);
      cb.httpGet.mockResolvedValueOnce({ data: { data: [{ id: 60, odoo_id: 600 }] } });
      repo.find.mockResolvedValueOnce([]);

      await service.syncWithOdoo();

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          productId: 60,
          stockDisponible: 9,
          stockReservado: 0,
          stockPendienteOdoo: 0,
          stockMinimo: 5,
        }),
      );
      expect(updateQb.execute).not.toHaveBeenCalled();
    });

    it('ignora productos de Odoo sin equivalencia local', async () => {
      cb.buscarRegistrosOdoo.mockResolvedValueOnce([
        { product_id: [700], quantity: 3, inventory_quantity: 3 },
      ]);
      cb.httpGet.mockResolvedValueOnce({ data: [{ id: 70, odooId: 999 }] });
      repo.find.mockResolvedValueOnce([]);

      await service.syncWithOdoo();

      expect(repo.save).not.toHaveBeenCalled();
      expect(updateQb.execute).not.toHaveBeenCalled();
    });

    it('traga el error de nivel superior', async () => {
      cb.buscarRegistrosOdoo.mockRejectedValue(new Error('odoo caído'));

      await expect(service.syncWithOdoo()).resolves.toBeUndefined();
    });
  });

  describe('procesarReintentosPaymentRetry', () => {
    it('no hace nada si no hay claves', async () => {
      await service.procesarReintentosPaymentRetry();
      expect(redis.get).not.toHaveBeenCalled();
    });

    it('ignora claves sin valor', async () => {
      redis.keys.mockResolvedValueOnce(['inventory:payment-retry:1']);
      redis.get.mockResolvedValueOnce(null);
      const spy = jest.spyOn(service as any, 'fetchOrderItems');

      await service.procesarReintentosPaymentRetry();

      expect(spy).not.toHaveBeenCalled();
    });

    it('reintenta con éxito: borra la clave y repreocesa payment.completed', async () => {
      redis.keys.mockResolvedValueOnce(['inventory:payment-retry:70']);
      redis.get.mockResolvedValueOnce(
        JSON.stringify({ orderId: 70, transactionId: 'tx-70', status: 'completed', attempt: 1 }),
      );
      (service as any).fetchOrderItems = jest.fn().mockResolvedValue([{ productId: 1, quantity: 2 }]);
      (service as any).handlePaymentCompleted = jest.fn().mockResolvedValue(undefined);

      await service.procesarReintentosPaymentRetry();

      expect(redis.del).toHaveBeenCalledWith('inventory:payment-retry:70');
      expect((service as any).handlePaymentCompleted).toHaveBeenCalledWith({
        orderId: 70,
        status: 'completed',
        transactionId: 'tx-70',
        items: [{ productId: 1, quantity: 2 }],
      });
    });

    it('incrementa attempt si aún no hay items', async () => {
      redis.keys.mockResolvedValueOnce(['inventory:payment-retry:71']);
      const entry = { orderId: 71, transactionId: 'tx-71', status: 'completed', attempt: 2 };
      redis.get.mockResolvedValueOnce(JSON.stringify(entry));
      (service as any).fetchOrderItems = jest.fn().mockResolvedValue([]);

      await service.procesarReintentosPaymentRetry();

      expect(redis.set).toHaveBeenCalledWith(
        'inventory:payment-retry:71',
        JSON.stringify({ ...entry, attempt: 3 }),
        86400 * 3,
      );
    });

    it('manda a DLQ y publica inventory.failed tras 5 intentos', async () => {
      redis.keys.mockResolvedValueOnce(['inventory:payment-retry:72']);
      const entry = { orderId: 72, transactionId: 'tx-72', status: 'completed', attempt: 5 };
      redis.get.mockResolvedValueOnce(JSON.stringify(entry));

      await service.procesarReintentosPaymentRetry();

      expect(dlqRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: 'payment_retry',
          origen: 'procesarReintentosPaymentRetry',
          orderId: 72,
          intentos: 5,
          estado: 'pendiente',
        }),
      );
      expect(outbox.guardar).toHaveBeenCalledWith(
        EventChannels.INVENTORY_FAILED,
        expect.objectContaining({ orderId: 72 }),
      );
      expect(redis.del).toHaveBeenCalledWith('inventory:payment-retry:72');
    });

    it('traga el error de nivel superior', async () => {
      redis.keys.mockRejectedValueOnce(new Error('redis caído'));

      await expect(service.procesarReintentosPaymentRetry()).resolves.toBeUndefined();
    });
  });

  describe('handlePaymentRefunded — casos adicionales', () => {
    beforeEach(() => {
      reservationRepo.find.mockResolvedValue([{ orderId: 1, productId: 5, quantity: 2 }]);
      repo.findOneBy.mockResolvedValue({ productId: 5, stockDisponible: 12 });
      redis.setNx.mockResolvedValue(true);
      dlqRepo.findOne.mockResolvedValue(null);
      (service as any).restaurarConReintentosOdoo = jest.fn().mockResolvedValue('ok');
      (service as any).ajustarPendienteOdoo = jest.fn().mockResolvedValue(undefined);
    });

    it('ignora payload sin orderId', async () => {
      await (service as any).handlePaymentRefunded({ paymentId: 1 });

      expect(redis.get).not.toHaveBeenCalled();
      expect(reservationRepo.find).not.toHaveBeenCalled();
    });

    it('ignora si otra instancia tiene el lock', async () => {
      redis.setNx.mockResolvedValueOnce(false);

      await (service as any).handlePaymentRefunded({ orderId: 1, paymentId: 77 });

      expect(reservationRepo.find).not.toHaveBeenCalled();
    });

    it('filtra items inválidos y cae a fetchOrderItems y luego a reservas deducidas', async () => {
      (service as any).fetchOrderItems = jest.fn().mockResolvedValue([]);

      await (service as any).handlePaymentRefunded({
        orderId: 1,
        paymentId: 77,
        items: [{ productId: 'x', quantity: 1 }, { productId: 5, quantity: 0 }],
      });

      expect((service as any).fetchOrderItems).toHaveBeenCalledWith(1);
      expect((service as any).restaurarConReintentosOdoo).toHaveBeenCalledWith(5, 2, 77);
      expect(qr.commitTransaction).toHaveBeenCalled();
    });

    it('marca la DLQ como resuelta y omite la reposición Odoo si la deducción nunca se aplicó', async () => {
      dlqRepo.findOne.mockResolvedValueOnce({ id: 9 });

      await (service as any).handlePaymentRefunded({
        orderId: 1,
        paymentId: 77,
        items: [{ productId: 5, quantity: 2 }],
      });

      expect(dlqRepo.update).toHaveBeenCalledWith(9, { estado: 'resuelto' });
      expect((service as any).restaurarConReintentosOdoo).not.toHaveBeenCalled();
      expect(qr.commitTransaction).toHaveBeenCalled();
    });

    it('encola reintento de reposición si Odoo falla', async () => {
      (service as any).restaurarConReintentosOdoo = jest.fn().mockResolvedValue('failed');

      await (service as any).handlePaymentRefunded({
        orderId: 1,
        paymentId: 77,
        items: [{ productId: 5, quantity: 2 }],
      });

      expect(redis.set).toHaveBeenCalledWith(
        'inventory:odoo-refund-retry:1:5',
        JSON.stringify({ orderId: 1, productId: 5, quantity: 2, paymentId: 77, attempt: 1 }),
        86400 * 3,
      );
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:refund:1:77', '1', 86400 * 30);
      expect(redis.del).toHaveBeenCalledWith('inventory:lock:refund:1:77');
    });

    it('usa ordenId como alias y product_id snake_case en items', async () => {
      await (service as any).handlePaymentRefunded({
        ordenId: 2,
        transactionId: 'tx-2',
        items: [{ product_id: 6, quantity: 1 }],
      });

      expect(reservationRepo.find).toHaveBeenCalledWith({ where: { orderId: 2, status: 'deducted' } });
      expect((service as any).restaurarConReintentosOdoo).toHaveBeenCalledWith(6, 1, undefined);
      expect(redis.set).toHaveBeenCalledWith('inventory:processed:refund:2:tx-2', '1', 86400 * 30);
    });
  });
});
