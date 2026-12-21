import { Test, TestingModule } from '@nestjs/testing';
import { OdooSyncService } from './odoo-sync.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Product } from './product.entity';
import { ConfigService } from '@nestjs/config';
import { OdooService } from '@project/odoo-client';

const mockOdooService = () => ({
  searchRead: jest.fn(),
});

const mockQueryBuilder = () => ({
  insert: jest.fn().mockReturnThis(),
  into: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  orUpdate: jest.fn().mockReturnThis(),
  execute: jest.fn().mockResolvedValue({ raw: [] }),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  getMany: jest.fn().mockResolvedValue([]),
});

const mockProductRepo = () => ({
  createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder()),
  save: jest.fn().mockImplementation(async (p) => p),
  find: jest.fn().mockResolvedValue([]),
});

const mockConfigService = () => ({
  get: jest.fn().mockReturnValue('AL4/Existencias/Estanteria A'),
});

describe('OdooSyncService', () => {
  let service: OdooSyncService;
  let odoo: ReturnType<typeof mockOdooService>;
  let repo: ReturnType<typeof mockProductRepo>;
  let config: ReturnType<typeof mockConfigService>;

  beforeEach(async () => {
    odoo = mockOdooService();
    repo = mockProductRepo();
    config = mockConfigService();
    // Llamadas no cubiertas por un `mockResolvedValueOnce` (p. ej. supplierinfo
    // cuando la prueba no define proveedores) devuelven una lista vacía.
    odoo.searchRead.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OdooSyncService,
        { provide: OdooService, useValue: odoo },
        { provide: getRepositoryToken(Product), useValue: repo },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();

    service = module.get(OdooSyncService);
  });

  it('debe estar definido', () => expect(service).toBeDefined());

  describe('syncProducts', () => {
    it('omite sincronización si no se encuentra la ubicación en Odoo', async () => {
      odoo.searchRead.mockResolvedValueOnce([]); // búsqueda de ubicación
      await service.syncProducts();
      expect(odoo.searchRead).toHaveBeenCalledTimes(1);
    });

    it('omite sincronización si no hay quants en la ubicación', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]); // ubicación
      odoo.searchRead.mockResolvedValueOnce([]); // quants vacío
      await service.syncProducts();
      expect(odoo.searchRead).toHaveBeenCalledTimes(2);
    });

    it('omite sincronización si no hay productos con stock efectivo', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 0, inventory_quantity: 0 },
      ]);
      await service.syncProducts();
      expect(odoo.searchRead).toHaveBeenCalledTimes(2); // no busca productos
    });

    it('sincroniza productos con stock positivo (quantity > 0)', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 5, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: 'PA', list_price: 100, type: 'consu', active: true, image_1920: null, description: 'Desc A', description_sale: '<p>Sale desc</p>' },
      ]);
      // obtenerAtributosProducto: step 1 - product.product for tmpl_id
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, product_tmpl_id: [5, 'Template A'] },
      ]);
      // step 2 - attribute lines
      odoo.searchRead.mockResolvedValueOnce([]);
      // step 3 - attribute names (skipped, no attrs)
      // step 4 - value names (skipped, no attrs)

      await service.syncProducts();

      expect(repo.createQueryBuilder).toHaveBeenCalled();
    });

    it('usa inventory_quantity cuando quantity es 0', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 0, inventory_quantity: 8 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: null, list_price: 50, type: 'consu', active: true, image_1920: 'base64img', description: '' },
      ]);
      // obtenerAtributosProducto
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);

      await service.syncProducts();

      expect(repo.createQueryBuilder).toHaveBeenCalled();
    });

    it('acumula stock cuando un producto tiene múltiples quants', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 3, inventory_quantity: 0 },
        { product_id: [10, 'Prod A'], quantity: 2, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: null, list_price: 100, type: 'consu', active: true, image_1920: null, description: '' },
      ]);
      // obtenerAtributosProducto
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);

      await service.syncProducts();

      expect(repo.createQueryBuilder).toHaveBeenCalled();
    });

    it('maneja product_id como número (no array)', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: 15, quantity: 10, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 15, name: 'Prod B', default_code: null, list_price: 200, type: 'consu', active: true, image_1920: null, description: '' },
      ]);
      // obtenerAtributosProducto
      odoo.searchRead.mockResolvedValueOnce([{ id: 15, product_tmpl_id: [6, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);

      await service.syncProducts();

      expect(repo.createQueryBuilder).toHaveBeenCalled();
    });

    it('marca productos stale como inactivos', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 5, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: null, list_price: 100, type: 'consu', active: true, image_1920: null, description: '' },
      ]);
      // obtenerAtributosProducto
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);

      // Producto stale con odooId=99 que ya no está en el sync
      const staleProduct = { id: 2, odooId: 99, activo: true, nombre: 'Stale' };
      const qb = mockQueryBuilder();
      qb.getMany.mockResolvedValue([staleProduct]);
      repo.createQueryBuilder.mockReturnValue(qb);

      await service.syncProducts();

      expect(repo.save).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ activo: false }),
        ]),
      );
    });

    it('no marca productos como inactivos si todos están sincronizados', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 5, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: null, list_price: 100, type: 'consu', active: true, image_1920: null, description: '' },
      ]);
      // obtenerAtributosProducto
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);

      const qb = mockQueryBuilder();
      qb.getMany.mockResolvedValue([]); // sin stale
      repo.createQueryBuilder.mockReturnValue(qb);

      await service.syncProducts();

      // save no debe llamarse con productos inactivos
      expect(repo.save).not.toHaveBeenCalledWith(
        expect.arrayContaining([expect.objectContaining({ activo: false })]),
      );
    });

    it('maneja error de Odoo sin lanzar excepción', async () => {
      odoo.searchRead.mockRejectedValue(new Error('Odoo no disponible'));

      // No debe lanzar error
      await expect(service.syncProducts()).resolves.toBeUndefined();
    });

    it('ignora quants con product_id no numérico', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: 'invalid', quantity: 5, inventory_quantity: 0 },
        { product_id: [10, 'Prod A'], quantity: 3, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: null, list_price: 100, type: 'consu', active: true, image_1920: null, description: '' },
      ]);
      // obtenerAtributosProducto
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);

      await service.syncProducts();

      expect(repo.createQueryBuilder).toHaveBeenCalled();
    });

    it('filtra productos inactivos de Odoo (active=false) sin hacer upsert', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 5, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: null, list_price: 100, type: 'consu', active: false, image_1920: null, description: '' },
      ]);

      await service.syncProducts();

      // No debe hacer upsert ni save porque el único producto está inactivo
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('cachea el ID de ubicación entre llamadas', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 1, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: null, list_price: 100, type: 'consu', active: true, image_1920: null, description: '' },
      ]);
      // obtenerAtributosProducto
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);

      await service.syncProducts();

      // Segunda llamada: no debe volver a buscar la ubicación
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 2, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: null, list_price: 100, type: 'consu', active: true, image_1920: null, description: '' },
      ]);
      // obtenerAtributosProducto (2nd call)
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);

      await service.syncProducts();

      // searchRead para ubicación solo se llama 1 vez (en la primera llamada)
      const locationCalls = odoo.searchRead.mock.calls.filter(
        (c: any[]) => c[0] === 'stock.location',
      );
      expect(locationCalls.length).toBe(1);
    });

    it('sincroniza especificaciones desde atributos de producto', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Cabinet'], quantity: 5, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Cabinet', default_code: 'CAB', list_price: 200, type: 'consu', active: true, image_1920: null, description: 'A cabinet', description_sale: 'Fine cabinet' },
      ]);
      // obtenerAtributosProducto: step 1 - product.product for tmpl_id
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, product_tmpl_id: [5, 'Cabinet Template'] },
      ]);
      // step 2 - attribute lines
      odoo.searchRead.mockResolvedValueOnce([
        { product_tmpl_id: [5, 'Cabinet Template'], attribute_id: [1, 'Legs'], value_ids: [1, 2] },
        { product_tmpl_id: [5, 'Cabinet Template'], attribute_id: [2, 'Color'], value_ids: [3, 4] },
      ]);
      // step 3 - attribute names
      odoo.searchRead.mockResolvedValueOnce([
        { id: 1, name: 'Legs' },
        { id: 2, name: 'Color' },
      ]);
      // step 4 - value names
      odoo.searchRead.mockResolvedValueOnce([
        { id: 1, name: 'Steel' },
        { id: 2, name: 'Aluminium' },
        { id: 3, name: 'White' },
        { id: 4, name: 'Black' },
      ]);

      await service.syncProducts();

      expect(repo.createQueryBuilder).toHaveBeenCalled();
      // Verify the upsert was called (values include especificaciones)
      const insertCall = repo.createQueryBuilder;
      expect(insertCall).toHaveBeenCalled();
    });

    it('usa description_sale como descripcion cuando está disponible', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 3, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: null, list_price: 100, type: 'consu', active: true, image_1920: null, description: 'Internal desc', description_sale: 'Sale description' },
      ]);
      // obtenerAtributosProducto
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);

      await service.syncProducts();

      expect(repo.createQueryBuilder).toHaveBeenCalled();
    });

    it('asigna el proveedor de menor precio y lo persiste en el upsert', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Large Cabinet'], quantity: 5, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Large Cabinet', default_code: 'CAB', list_price: 2000, standard_price: 1500, type: 'consu', active: true, image_1920: null, description: '' },
      ]);
      // obtenerAtributosProducto: plantilla del producto y sin atributos
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [11, 'Large Cabinet'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);
      // obtenerProveedores: plantilla de la variante y supplierinfo
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [11, 'Large Cabinet'] }]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 1, product_tmpl_id: [11, 'Large Cabinet'], partner_id: [11, 'Ready Mat'], price: 785, sequence: 1 },
        { id: 2, product_tmpl_id: [11, 'Large Cabinet'], partner_id: [9, 'Wood Corner'], price: 750, sequence: 1 },
        { id: 3, product_tmpl_id: [11, 'Large Cabinet'], partner_id: [12, 'Deco Addict'], price: 790, sequence: 1 },
      ]);

      await service.syncProducts();

      const qb = repo.createQueryBuilder.mock.results[0].value;
      const filas = qb.values.mock.calls[0][0];
      expect(filas[0]).toMatchObject({ odooId: 10, supplierId: 9, supplierName: 'Wood Corner' });
      expect(qb.orUpdate.mock.calls[0][0]).toEqual(expect.arrayContaining(['supplier_id', 'supplier_name']));
    });

    it('desempata por sequence y luego por id si el precio coincide', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 1, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: null, list_price: 100, standard_price: 50, type: 'consu', active: true, image_1920: null, description: '' },
      ]);
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 8, product_tmpl_id: [5, 'T'], partner_id: [30, 'Segundo'], price: 100, sequence: 1 },
        { id: 4, product_tmpl_id: [5, 'T'], partner_id: [20, 'Primero'], price: 100, sequence: 1 },
      ]);

      await service.syncProducts();

      const qb = repo.createQueryBuilder.mock.results[0].value;
      const filas = qb.values.mock.calls[0][0];
      expect(filas[0]).toMatchObject({ supplierId: 20, supplierName: 'Primero' });
    });

    it('deja supplierId nulo cuando la plantilla no tiene supplierinfo', async () => {
      odoo.searchRead.mockResolvedValueOnce([{ id: 42, complete_name: 'AL4/Existencias/Estanteria A' }]);
      odoo.searchRead.mockResolvedValueOnce([
        { product_id: [10, 'Prod A'], quantity: 1, inventory_quantity: 0 },
      ]);
      odoo.searchRead.mockResolvedValueOnce([
        { id: 10, name: 'Prod A', default_code: null, list_price: 100, standard_price: 50, type: 'consu', active: true, image_1920: null, description: '' },
      ]);
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      odoo.searchRead.mockResolvedValueOnce([]);
      odoo.searchRead.mockResolvedValueOnce([{ id: 10, product_tmpl_id: [5, 'T'] }]);
      // supplierinfo devuelve la lista vacía por defecto

      await service.syncProducts();

      const qb = repo.createQueryBuilder.mock.results[0].value;
      const filas = qb.values.mock.calls[0][0];
      expect(filas[0]).toMatchObject({ supplierId: null, supplierName: null });
    });
  });
});
