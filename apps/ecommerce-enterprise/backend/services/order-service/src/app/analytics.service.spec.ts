import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { AnalyticsSnapshot } from './analytics-snapshot.entity';

describe('AnalyticsService', () => {
  let service: AnalyticsService;

  const mockManager = { query: jest.fn() };
  const mockItemRepo = { manager: mockManager };
  const mockOrderRepo = {};
  const mockSnapshotRepo = {
    save: jest.fn(),
    create: jest.fn((x: unknown) => x),
    find: jest.fn(),
    findOneBy: jest.fn(),
    delete: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockManager.query.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: getRepositoryToken(Order), useValue: mockOrderRepo },
        { provide: getRepositoryToken(OrderItem), useValue: mockItemRepo },
        { provide: getRepositoryToken(AnalyticsSnapshot), useValue: mockSnapshotRepo },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  it('debería estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('obtenerComparativas', () => {
    it('debería devolver los 8 KPIs y el período acotado', async () => {
      const resultado = await service.obtenerComparativas(30);

      expect(resultado.kpis).toHaveLength(8);
      expect(resultado.periodo.dias).toBe(30);
      expect(resultado.periodo.actual.desde).toBeDefined();
      expect(resultado.periodo.anterior.desde).toBeDefined();
      expect(resultado.periodo.interanual.desde).toBeDefined();
      expect(Array.isArray(resultado.serieDiaria)).toBe(true);
      expect(resultado.porLocalidad).toEqual([]);
    });

    it('debería acotar los días al rango 1..365', async () => {
      const resultado = await service.obtenerComparativas(100000);
      expect(resultado.periodo.dias).toBe(365);
    });
  });

  describe('obtenerClientes', () => {
    it('debería devolver la estructura de retención', async () => {
      const resultado = await service.obtenerClientes(90);
      expect(resultado).toHaveProperty('tasaRecompra');
      expect(resultado).toHaveProperty('cohortes');
      expect(resultado).toHaveProperty('topClientes');
      expect(resultado).toHaveProperty('enRiesgo');
    });
  });

  describe('obtenerCupones', () => {
    it('debería devolver resumen y lista de cupones', async () => {
      const resultado = await service.obtenerCupones(90);
      expect(resultado).toHaveProperty('pedidosConCupon');
      expect(Array.isArray(resultado.cupones)).toBe(true);
    });
  });

  describe('obtenerPagos', () => {
    it('debería devolver resumen de pagos y desglose por método', async () => {
      const resultado = await service.obtenerPagos(30);
      expect(resultado).toHaveProperty('tasaExito');
      expect(resultado).toHaveProperty('qrEstatico');
      expect(Array.isArray(resultado.porMetodo)).toBe(true);
    });
  });

  describe('obtenerStock', () => {
    it('debería devolver productos y rotación por categoría', async () => {
      const resultado = await service.obtenerStock(30);
      expect(Array.isArray(resultado.productos)).toBe(true);
      expect(Array.isArray(resultado.rotacionPorCategoria)).toBe(true);
    });
  });

  describe('obtenerProveedores', () => {
    it('debería agrupar por proveedor y excluir del margen el coste sin datos', async () => {
      mockManager.query.mockResolvedValueOnce([
        { proveedor: 'Wood Corner', productos: 2, pedidos: 3, unidades: 5, ingresos: 500, costo: 300, unidades_con_coste: 4 },
        { proveedor: 'Sin proveedor', productos: 1, pedidos: 1, unidades: 2, ingresos: 100, costo: 0, unidades_con_coste: 0 },
      ]);

      const resultado = await service.obtenerProveedores(30);

      expect(resultado.proveedores).toHaveLength(2);
      expect(resultado.proveedores[0]).toMatchObject({
        proveedor: 'Wood Corner',
        productos: 2,
        pedidos: 3,
        unidades: 5,
        ingresos: 500,
        costo: 300,
        margen: 200,
        margenPct: 40,
        coberturaCoste: 80,
      });
      expect(resultado.proveedores[1].margenPct).toBeNull();
      expect(resultado.totales).toEqual({
        proveedores: 1,
        ingresos: 600,
        costo: 300,
        margen: 300,
        ingresosSinProveedor: 100,
        unidadesSinProveedor: 2,
      });
    });
  });

  describe('obtenerComprasProveedores', () => {
    it('debería agrupar compras por proveedor y moneda sin mezclar divisas', async () => {
      mockManager.query.mockResolvedValueOnce([
        {
          proveedor: 'Wood Corner',
          supplierId: 9,
          moneda: 'USD',
          compras: '2250.00',
          lineas: '2',
          unidades: '5',
          productos: '2',
          ultimaCompra: '2026-11-20T10:00:00.000Z',
          unidadesVendidas: '3',
        },
        {
          proveedor: 'Ready Mat',
          supplierId: 11,
          moneda: 'USD',
          compras: '1000.00',
          lineas: '1',
          unidades: '1',
          productos: '1',
          ultimaCompra: null,
          unidadesVendidas: 0,
        },
      ]);

      const resultado = await service.obtenerComprasProveedores(90);

      expect(resultado.compras[0]).toMatchObject({
        proveedor: 'Wood Corner',
        moneda: 'USD',
        compras: 2250,
        unidadesCompradas: 5,
        unidadesVendidas: 3,
        coberturaVenta: 60,
      });
      expect(resultado.compras[1].coberturaVenta).toBe(0);
      expect(resultado.totales).toEqual({
        monedas: [{ moneda: 'USD', total: 3250 }],
        lineas: 3,
        proveedores: 2,
        ultimaCompra: '2026-11-20T10:00:00.000Z',
      });
    });

    it('debería devolver una estructura vacía si no hay compras sincronizadas', async () => {
      const resultado = await service.obtenerComprasProveedores(90);

      expect(resultado.compras).toEqual([]);
      expect(resultado.totales.monedas).toEqual([]);
      expect(resultado.totales.ultimaCompra).toBeNull();
    });
  });

  describe('obtenerInsights', () => {
    it('debería devolver un arreglo de insights', async () => {
      const resultado = await service.obtenerInsights(30);
      expect(Array.isArray(resultado)).toBe(true);
    });
  });

  describe('snapshots', () => {
    it('debería guardar y devolver el resumen del snapshot', async () => {
      mockSnapshotRepo.save.mockResolvedValue({
        id: 1,
        etiqueta: 'cierre',
        dias: 30,
        desde: '2026-11-01',
        hasta: '2026-11-30',
        kpis: {},
        creadoPor: null,
        createdAt: new Date(),
      });

      const resultado = await service.crearSnapshot('cierre', 30);

      expect(mockSnapshotRepo.save).toHaveBeenCalled();
      expect(resultado.id).toBe(1);
      expect(resultado.desde).toBe('2026-11-01');
    });

    it('debería lanzar NotFound al eliminar un snapshot inexistente', async () => {
      mockSnapshotRepo.delete.mockResolvedValue({ affected: 0 });
      await expect(service.eliminarSnapshot(999)).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
