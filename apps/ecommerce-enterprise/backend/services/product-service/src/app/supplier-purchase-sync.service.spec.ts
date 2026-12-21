import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { OdooService } from '@project/odoo-client';
import { SupplierPurchase } from './supplier-purchase.entity';
import { SupplierPurchaseSyncService } from './supplier-purchase-sync.service';

const mockQueryBuilder = () => ({
  insert: jest.fn().mockReturnThis(),
  into: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  orUpdate: jest.fn().mockReturnThis(),
  execute: jest.fn().mockResolvedValue({ raw: [] }),
});

const mockOdooService = () => ({ searchRead: jest.fn() });

const mockRepo = () => ({
  query: jest.fn().mockResolvedValue([{ ultima: null }]),
  createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder()),
});

describe('SupplierPurchaseSyncService', () => {
  let service: SupplierPurchaseSyncService;
  let odoo: ReturnType<typeof mockOdooService>;
  let repo: ReturnType<typeof mockRepo>;

  beforeEach(async () => {
    odoo = mockOdooService();
    repo = mockRepo();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SupplierPurchaseSyncService,
        { provide: OdooService, useValue: odoo },
        { provide: getRepositoryToken(SupplierPurchase), useValue: repo },
      ],
    }).compile();

    service = module.get(SupplierPurchaseSyncService);
  });

  it('debe estar definido', () => expect(service).toBeDefined());

  it('sincroniza líneas con proveedor, moneda y estado de la orden', async () => {
    odoo.searchRead.mockResolvedValueOnce([
      {
        id: 5,
        name: 'PO00005',
        partner_id: [9, 'Wood Corner'],
        date_order: '2026-11-20 10:00:00',
        currency_id: [2, 'USD'],
        state: 'purchase',
      },
    ]);
    odoo.searchRead.mockResolvedValueOnce([
      {
        id: 77,
        order_id: [5, 'PO00005'],
        product_id: [17, '[E-COM07] Large Cabinet'],
        name: '[E-COM07] Large Cabinet',
        product_qty: 3,
        price_unit: 750,
        price_subtotal: 2250,
      },
    ]);

    const resultado = await service.syncPurchases();

    expect(resultado).toEqual({ ordenes: 1, lineas: 1 });
    const qb = repo.createQueryBuilder.mock.results[0].value;
    expect(qb.values.mock.calls[0][0][0]).toMatchObject({
      odooLineId: 77,
      supplierId: 9,
      supplierName: 'Wood Corner',
      productOdooId: 17,
      qty: 3,
      priceUnit: 750,
      subtotal: 2250,
      currency: 'USD',
      orderName: 'PO00005',
      state: 'purchase',
      orderedAt: new Date('2026-11-20T10:00:00.000Z'),
    });
    const columnas = qb.orUpdate.mock.calls[0][0];
    expect(columnas).toEqual(expect.arrayContaining(['subtotal', 'state', 'ordered_at', 'synced_at']));
    expect(qb.orUpdate.mock.calls[0][1]).toEqual(['odoo_line_id']);
  });

  it('no escribe nada si no hay órdenes de compra', async () => {
    odoo.searchRead.mockResolvedValueOnce([]);

    const resultado = await service.syncPurchases();

    expect(resultado).toEqual({ ordenes: 0, lineas: 0 });
    expect(repo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('omite la sincronización y no reintenta si el módulo purchase no está instalado', async () => {
    odoo.searchRead.mockRejectedValue(new Error("odoo.exceptions.UserError: Object purchase.order doesn't exist"));

    const primero = await service.syncPurchases();
    const segundo = await service.syncPurchases();

    expect(primero).toEqual({ ordenes: 0, lineas: 0 });
    expect(segundo).toEqual({ ordenes: 0, lineas: 0 });
    expect(odoo.searchRead).toHaveBeenCalledTimes(1);
  });

  it('usa la última compra guardada como inicio incremental', async () => {
    repo.query.mockResolvedValueOnce([{ ultima: '2026-11-20T10:00:00.000Z' }]);
    odoo.searchRead.mockResolvedValueOnce([]);

    await service.syncPurchases();

    const dominio = odoo.searchRead.mock.calls[0][1];
    // 7 días de solape antes del 20/11
    expect(dominio[0][2]).toBe('2026-11-13T10:00:00.000Z');
  });
});
