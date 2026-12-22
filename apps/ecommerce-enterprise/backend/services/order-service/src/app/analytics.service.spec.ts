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

  describe('obtenerComparativas — datos completos y ramas de cálculo', () => {
    it('calcula KPIs, series, desgloses y margen con datos de las tres ventanas', async () => {
      const ahora = new Date();
      const mesActual = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
      const mesYoy = `${ahora.getFullYear() - 1}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
      const diaAnterior = new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10);

      const respuestas: unknown[] = [
        // metricasVentana: fila act, fila ant, fila yoy
        [{ ingresos: '1000', pedidos: '10', ticket: '100', descuentos: '50', envio: '20', cancelados: '1', total: '11' }],
        [{ ingresos: '800', pedidos: '8', ticket: '100', descuentos: '10', envio: '10', cancelados: '0', total: '8' }],
        [{ ingresos: '500', pedidos: '5', ticket: '100', descuentos: '0', envio: '0', cancelados: '0', total: '5' }],
        // metricasVentana: unidades act, ant, yoy
        [{ unidades: '25' }],
        [{ unidades: '20' }],
        [{ unidades: '10' }],
        // serieDias actual (Date) y anterior (string)
        [{ dia: new Date(), ingresos: '100' }],
        [{ dia: diaAnterior, ingresos: '50' }],
        // localidad act / ant
        [
          { etiqueta: 'Habana', ingresos: '300', pedidos: '3', unidades: '0' },
          { etiqueta: null, ingresos: '50', pedidos: '1', unidades: '0' },
        ],
        [{ etiqueta: 'Habana', ingresos: '200', pedidos: '2', unidades: '0' }],
        // metodo act / ant
        [{ etiqueta: 'enzona', ingresos: '500', pedidos: '5', unidades: '0' }],
        [],
        // categoria act / ant
        [{ etiqueta: 'Cat', ingresos: '400', pedidos: '4', unidades: '10' }],
        [{ etiqueta: 'Cat', ingresos: '500', pedidos: '5', unidades: '8' }],
        // producto act / ant
        [{ clave: '1', etiqueta: 'Prod', ingresos: '300', pedidos: '2', unidades: '3' }],
        [{ clave: '1', etiqueta: 'Prod', ingresos: '100', pedidos: '1', unidades: '1' }],
        // margen por categoría
        [
          { categoria: 'T', ingresos: '200', costo: '50', unidades: '4', unidades_con_coste: '2' },
          { categoria: null, ingresos: '100', costo: '0', unidades: '2', unidades_con_coste: '0' },
          { categoria: 'Z', ingresos: '0', costo: '10', unidades: '0', unidades_con_coste: '0' },
        ],
        // serie mensual
        [
          { mes: mesActual, ingresos: '200' },
          { mes: mesYoy, ingresos: '50' },
        ],
      ];
      for (const r of respuestas) {
        mockManager.query.mockResolvedValueOnce(r);
      }

      const resultado = await service.obtenerComparativas(30);

      const ingresos = resultado.kpis.find((k) => k.clave === 'ingresos')!;
      expect(ingresos).toMatchObject({
        actual: 1000,
        anterior: 800,
        interanual: 500,
        variacionPct: 25,
        variacionYoYPct: 100,
      });
      const cancelacion = resultado.kpis.find((k) => k.clave === 'tasaCancelacion')!;
      expect(cancelacion.actual).toBe(9.1);
      expect(cancelacion.variacionPct).toBeNull();
      expect(cancelacion.variacionYoYPct).toBeNull();

      expect(resultado.serieDiaria).toHaveLength(30);
      expect(resultado.serieDiaria.some((p) => p.actual === 100)).toBe(true);
      expect(resultado.serieDiaria.some((p) => p.anterior === 50)).toBe(true);
      expect(resultado.serieMensual).toHaveLength(12);
      expect(resultado.serieMensual[11]).toEqual({ mes: mesActual, actual: 200, interanual: 50 });

      expect(resultado.porLocalidad[0]).toMatchObject({
        etiqueta: 'Habana',
        actual: 300,
        anterior: 200,
        variacionPct: 50,
        unidadesActual: 0,
      });
      expect(resultado.porLocalidad[1]).toMatchObject({ clave: '—', anterior: 0, variacionPct: null });
      expect(resultado.porMetodoPago[0]).toMatchObject({ etiqueta: 'enzona', anterior: 0 });
      expect(resultado.porCategoria[0]).toMatchObject({ etiqueta: 'Cat', actual: 400, anterior: 500, variacionPct: -20 });
      expect(resultado.porProducto[0]).toMatchObject({ clave: '1', etiqueta: 'Prod', actual: 300 });

      expect(resultado.margenPorCategoria).toEqual([
        expect.objectContaining({ categoria: 'T', margen: 150, margenPct: 75, coberturaCoste: 50 }),
        expect.objectContaining({ categoria: 'Sin categoría', margen: 100, margenPct: null, coberturaCoste: 0 }),
        expect.objectContaining({ categoria: 'Z', margen: -10, margenPct: null, coberturaCoste: 0 }),
      ]);
    });

    it('normaliza días inválidos o negativos en el rango 1..365', async () => {
      const conCero = await service.obtenerComparativas(0);
      expect(conCero.periodo.dias).toBe(30);

      const negativo = await service.obtenerComparativas(-5);
      expect(negativo.periodo.dias).toBe(1);

      const nan = await service.obtenerComparativas(Number.NaN);
      expect(nan.periodo.dias).toBe(30);
    });
  });

  describe('obtenerClientes — datos completos', () => {
    it('calcula retención, cohortes, top clientes y clientes en riesgo', async () => {
      mockManager.query
        .mockResolvedValueOnce([
          {
            total_clientes: '100',
            clientes_periodo: '10',
            pedidos_periodo: '25',
            nuevos: '3',
            recurrentes: '7',
            recompra: '4',
          },
        ])
        .mockResolvedValueOnce([{ nuevos: '2' }])
        .mockResolvedValueOnce([{ mediana: '5.55' }])
        .mockResolvedValueOnce([
          { cohorte: '2026-10', clientes: '5', retencion: [5, 3, '2', null] },
          { cohorte: '2026-09', clientes: '2', retencion: 'no-array' },
        ])
        .mockResolvedValueOnce([
          {
            userId: '7',
            nombre: 'Ana',
            email: 'ana@test.cu',
            pedidos: '3',
            totalGastado: '300.5',
            ticketPromedio: '100.166',
            ultimaCompra: new Date('2026-11-01T00:00:00.000Z'),
          },
          {
            userId: '8',
            nombre: null,
            email: null,
            pedidos: '1',
            totalGastado: '10',
            ticketPromedio: '10',
            ultimaCompra: '2026-10-01T00:00:00.000Z',
          },
        ])
        .mockResolvedValueOnce([
          {
            userId: '9',
            nombre: 'Luis',
            email: 'luis@test.cu',
            pedidos: '2',
            totalGastado: '200',
            ultimaCompra: new Date('2026-09-01T00:00:00.000Z'),
            diasSinComprar: '70',
          },
          {
            userId: '10',
            nombre: null,
            email: null,
            pedidos: '1',
            totalGastado: '50',
            ultimaCompra: '2026-01-01T00:00:00.000Z',
            diasSinComprar: '150',
          },
        ]);

      const resultado = await service.obtenerClientes(90);

      expect(resultado).toMatchObject({
        totalClientes: 100,
        nuevos: 3,
        recurrentes: 7,
        tasaRecompra: 40,
        pedidosPorCliente: 2.5,
        medianaDiasEntreCompras: 5.6,
        nuevosPeriodo: 3,
        nuevosPeriodoAnterior: 2,
      });
      expect(resultado.cohortes[0].retencion).toEqual([5, 3, 2, 0, 0, 0]);
      expect(resultado.cohortes[1].retencion).toEqual([0, 0, 0, 0, 0, 0]);
      expect(resultado.topClientes[0]).toMatchObject({
        userId: 7,
        nombre: 'Ana',
        pedidos: 3,
        totalGastado: 300.5,
        ticketPromedio: 100.17,
        ultimaCompra: '2026-11-01T00:00:00.000Z',
      });
      expect(resultado.topClientes[1]).toMatchObject({
        nombre: null,
        email: null,
        ultimaCompra: '2026-10-01T00:00:00.000Z',
      });
      expect(resultado.enRiesgo[0]).toMatchObject({
        userId: 9,
        diasSinComprar: 70,
        ultimaCompra: '2026-09-01T00:00:00.000Z',
      });
      expect(resultado.enRiesgo[1]).toMatchObject({
        nombre: null,
        ultimaCompra: '2026-01-01T00:00:00.000Z',
      });
    });

    it('devuelve mediana nula y 0 pedidos por cliente cuando no hay datos', async () => {
      mockManager.query
        .mockResolvedValueOnce([{ total_clientes: '5', clientes_periodo: '0', pedidos_periodo: '0' }])
        .mockResolvedValueOnce([{ nuevos: '0' }])
        .mockResolvedValueOnce([{ mediana: null }]);

      const resultado = await service.obtenerClientes(90);

      expect(resultado.medianaDiasEntreCompras).toBeNull();
      expect(resultado.pedidosPorCliente).toBe(0);
      expect(resultado.cohortes).toEqual([]);
    });
  });

  describe('obtenerCupones y obtenerPagos — datos completos', () => {
    it('redondea y calcula tasas de cupones', async () => {
      mockManager.query
        .mockResolvedValueOnce([
          {
            pedidosConCupon: '4',
            pedidosTotales: '20',
            descuentoTotal: '80.555',
            descuentoPromedio: '20.126',
            ticketConCupon: '150.556',
            ticketSinCupon: '200.333',
            pedidosEnvioGratis: '2',
            ingresoEnvioGratis: '30',
          },
        ])
        .mockResolvedValueOnce([
          {
            code: 'VERANO',
            usos: '4',
            ingresos: '600.456',
            descuento: '80',
            descuentoMedioPct: '15.26',
            ticketPromedio: '150.12',
            cancelados: '1',
            total: '5',
          },
          {
            code: 'TOTAL',
            usos: '0',
            ingresos: '0',
            descuento: '0',
            descuentoMedioPct: '0',
            ticketPromedio: '0',
            cancelados: '0',
            total: '0',
          },
        ]);

      const resultado = await service.obtenerCupones(90);

      expect(resultado).toMatchObject({
        pedidosConCupon: 4,
        tasaUso: 20,
        descuentoTotal: 80.56,
        descuentoPromedio: 20.13,
        ticketConCupon: 150.56,
        ticketSinCupon: 200.33,
        pedidosEnvioGratis: 2,
        ingresoEnvioGratis: 30,
      });
      expect(resultado.cupones[0]).toEqual({
        code: 'VERANO',
        usos: 4,
        ingresos: 600.46,
        descuento: 80,
        descuentoMedioPct: 15.3,
        ticketPromedio: 150.12,
        tasaCancelacion: 20,
      });
      expect(resultado.cupones[1].tasaCancelacion).toBe(0);
    });

    it('resume pagos por estado, método y QR estático', async () => {
      mockManager.query
        .mockResolvedValueOnce([
          {
            pagos: '20',
            completados: '15',
            fallidos: '1',
            pendientes: '3',
            reembolsados: '1',
            montoCompletado: '1500.555',
            montoReembolsado: '100.444',
            tiempoConfirmacion: '12.36',
          },
        ])
        .mockResolvedValueOnce([{ pendientes: '2' }])
        .mockResolvedValueOnce([
          {
            metodo: 'enzona',
            pagos: '10',
            completados: '8',
            fallidos: '2',
            pendientes: '0',
            reembolsados: '0',
            montoCompletado: '800',
            montoReembolsado: '0',
          },
          {
            metodo: 'otro',
            pagos: '1',
            completados: '0',
            fallidos: '0',
            pendientes: '1',
            reembolsados: '0',
            montoCompletado: '0',
            montoReembolsado: '0',
          },
        ])
        .mockResolvedValueOnce([{ pendientes: '1', asignados: '2', ignorados: '1', montoPendiente: '50.556' }]);

      const resultado = await service.obtenerPagos(30);

      expect(resultado).toMatchObject({
        pagos: 20,
        completados: 15,
        fallidos: 1,
        pendientes: 3,
        reembolsados: 1,
        tasaExito: 93.8,
        montoCompletado: 1500.56,
        montoReembolsado: 100.44,
        tiempoMedioConfirmacionMin: 12.4,
        pendientesVerificacion: 2,
        qrEstatico: { pendientes: 1, asignados: 2, ignorados: 1, montoPendiente: 50.56 },
      });
      expect(resultado.porMetodo[0]).toMatchObject({ metodo: 'enzona', tasaExito: 80 });
      expect(resultado.porMetodo[1]).toMatchObject({ metodo: 'otro', tasaExito: 0 });
    });

    it('deja tiempoMedioConfirmacionMin en null cuando no hay dato', async () => {
      mockManager.query.mockResolvedValueOnce([{ pagos: '1', tiempoConfirmacion: null }]);

      const resultado = await service.obtenerPagos(30);

      expect(resultado.tiempoMedioConfirmacionMin).toBeNull();
    });
  });

  describe('obtenerStock — estados, márgenes y rotación', () => {
    it('clasifica productos, calcula coberturas y agrupa rotación por categoría', async () => {
      mockManager.query
        .mockResolvedValueOnce([
          {
            productId: '1',
            nombre: 'Agotado',
            categoria: 'Cat1',
            precio: '100',
            costo: '50',
            disponible: '0',
            reservado: '1',
            minimo: '2',
            vendidos30d: '10',
          },
          {
            productId: '2',
            nombre: 'Bajo',
            categoria: null,
            precio: '100',
            costo: '0',
            disponible: '5',
            reservado: '0',
            minimo: '10',
            vendidos30d: '0',
          },
          {
            productId: '3',
            nombre: 'Ok',
            categoria: 'Cat1',
            precio: '100',
            costo: '60',
            disponible: '20',
            reservado: '2',
            minimo: '2',
            vendidos30d: '5',
          },
          {
            productId: '4',
            nombre: 'Sin precio',
            categoria: 'Cat2',
            precio: '0',
            costo: '0',
            disponible: '10',
            reservado: '0',
            minimo: '0',
            vendidos30d: '5',
          },
        ])
        .mockResolvedValueOnce([{ total: '3' }])
        .mockResolvedValueOnce([{ total: null }])
        .mockResolvedValueOnce([]);

      const resultado = await service.obtenerStock(30);

      expect(resultado).toMatchObject({
        skus: 4,
        activos: 4,
        agotados: 1,
        stockBajo: 1,
        unidadesDisponibles: 35,
        unidadesReservadas: 3,
        valorPrecio: 2500,
        valorCosto: 1200,
        coberturaCoste: 50,
        sinVentas30d: 3,
        sinVentas60d: 0,
        sinVentas90d: 0,
        coberturaDiasGlobal: 52.5,
      });
      expect(resultado.productos[0]).toMatchObject({
        estado: 'agotado',
        coberturaDias: 0,
        margenPct: 50,
        sinCoste: false,
      });
      expect(resultado.productos[1]).toMatchObject({
        estado: 'bajo',
        coberturaDias: null,
        margenPct: null,
        sinCoste: true,
        categoria: null,
      });
      expect(resultado.productos[2]).toMatchObject({ estado: 'ok', margenPct: 40, coberturaDias: 120 });
      expect(resultado.productos[3]).toMatchObject({ estado: 'ok', margenPct: null, sinCoste: true });

      expect(resultado.rotacionPorCategoria).toEqual([
        { categoria: 'Cat1', unidadesVendidas: 15, stock: 20, rotacion: 0.75, coberturaDias: 40 },
        { categoria: 'Cat2', unidadesVendidas: 5, stock: 10, rotacion: 0.5, coberturaDias: 60 },
        { categoria: 'Sin categoría', unidadesVendidas: 0, stock: 5, rotacion: 0, coberturaDias: null },
      ]);
    });
  });

  describe('obtenerProveedores y obtenerComprasProveedores — ramas de agregación', () => {
    it('devuelve totales en cero si no hay proveedores con ventas', async () => {
      mockManager.query.mockResolvedValueOnce([]);

      const resultado = await service.obtenerProveedores(30);

      expect(resultado.proveedores).toEqual([]);
      expect(resultado.totales).toEqual({
        proveedores: 0,
        ingresos: 0,
        costo: 0,
        margen: 0,
        ingresosSinProveedor: 0,
        unidadesSinProveedor: 0,
      });
    });

    it('acumula monedas, ordena fechas y usa valores por defecto', async () => {
      mockManager.query.mockResolvedValueOnce([
        {
          proveedor: 'P1',
          supplierId: null,
          moneda: null,
          compras: '100.126',
          lineas: '1',
          unidades: '0',
          productos: '1',
          ultimaCompra: '2026-11-20T10:00:00.000Z',
          unidadesVendidas: 0,
        },
        {
          proveedor: 'P2',
          supplierId: 5,
          moneda: 'USD',
          compras: '50',
          lineas: '2',
          unidades: '10',
          productos: '3',
          ultimaCompra: '2026-11-10T10:00:00.000Z',
          unidadesVendidas: 5,
        },
        {
          proveedor: null,
          supplierId: 0,
          moneda: 'USD',
          compras: '25',
          lineas: '1',
          unidades: '2',
          productos: '1',
          ultimaCompra: null,
          unidadesVendidas: 1,
        },
      ]);

      const resultado = await service.obtenerComprasProveedores(90);

      expect(resultado.compras[0]).toMatchObject({
        proveedor: 'P1',
        supplierId: null,
        moneda: 'CUP',
        compras: 100.13,
        coberturaVenta: null,
        ultimaCompra: '2026-11-20T10:00:00.000Z',
      });
      expect(resultado.compras[1].coberturaVenta).toBe(50);
      expect(resultado.compras[2]).toMatchObject({
        proveedor: 'Sin proveedor',
        supplierId: null,
        ultimaCompra: null,
        coberturaVenta: 50,
      });
      expect(resultado.totales.monedas).toEqual([
        { moneda: 'CUP', total: 100.13 },
        { moneda: 'USD', total: 75 },
      ]);
      expect(resultado.totales.ultimaCompra).toBe('2026-11-20T10:00:00.000Z');
      expect(resultado.totales.proveedores).toBe(3);
      expect(resultado.totales.lineas).toBe(4);
    });
  });

  describe('obtenerInsights — disparadores de reglas', () => {
    const comparativas = (overrides: any = {}): any => ({
      kpis: [
        { clave: 'ingresos', actual: 100, anterior: 100, interanual: 50, variacionPct: -30, variacionYoYPct: -50 },
      ],
      porCategoria: [
        { clave: 'ropa', etiqueta: 'Ropa', actual: 50, anterior: 100, variacionPct: -25, pedidosActual: 1, pedidosAnterior: 1 },
      ],
      porProducto: [],
      margenPorCategoria: [],
      ...overrides,
    });

    const preparar = (comparativasMock: any, pagosMock: any, clientesMock: any, stockMock: any) => {
      jest.spyOn(service, 'obtenerComparativas').mockResolvedValue(comparativasMock);
      jest.spyOn(service, 'obtenerPagos').mockResolvedValue(pagosMock);
      jest.spyOn(service, 'obtenerClientes').mockResolvedValue(clientesMock);
      jest.spyOn(service, 'obtenerStock').mockResolvedValue(stockMock);
    };

    it('genera todos los insights en el escenario crítico', async () => {
      preparar(
        comparativas(),
        { completados: 8, fallidos: 2 },
        { enRiesgo: [{ userId: 1 }] },
        {
          productos: [
            { estado: 'agotado', vendidos30d: 5 },
            { estado: 'agotado', vendidos30d: 0 },
            { estado: 'ok', vendidos30d: 10 },
          ],
        },
      );

      const insights = await service.obtenerInsights(30);

      expect(insights.map((i) => i.id)).toEqual([
        'ventas-caida',
        'categoria-caida',
        'ruptura-stock',
        'fallo-pagos',
        'clientes-riesgo',
      ]);
      expect(insights.find((i) => i.id === 'ventas-caida')?.severidad).toBe('critical');
      expect(insights.find((i) => i.id === 'fallo-pagos')?.severidad).toBe('critical');
      expect(insights.find((i) => i.id === 'categoria-caida')?.detalle).toContain('Ropa');
      expect(insights.find((i) => i.id === 'ruptura-stock')?.valor).toBe(1);
    });

    it('marca warning la caída moderada y la tasa de fallo entre 10 y 20%', async () => {
      preparar(
        comparativas({
          kpis: [
            { clave: 'ingresos', actual: 100, anterior: 100, interanual: 50, variacionPct: -15, variacionYoYPct: -20 },
          ],
          porCategoria: [
            { clave: 'x', etiqueta: 'X', actual: 10, anterior: 100, variacionPct: -10, pedidosActual: 1, pedidosAnterior: 1 },
          ],
        }),
        { completados: 9, fallidos: 1 },
        { enRiesgo: [] },
        { productos: [{ estado: 'agotado', vendidos30d: 0 }] },
      );

      const insights = await service.obtenerInsights(30);

      expect(insights.map((i) => i.id)).toEqual(['ventas-caida', 'fallo-pagos']);
      expect(insights[0].severidad).toBe('warning');
      expect(insights[1].severidad).toBe('warning');
      expect(insights[1].detalle).toContain('10%');
    });

    it('genera aviso de subida de ventas', async () => {
      preparar(
        comparativas({
          kpis: [
            { clave: 'ingresos', actual: 150, anterior: 100, interanual: 100, variacionPct: 50, variacionYoYPct: 50 },
          ],
          porCategoria: [],
        }),
        { completados: 0, fallidos: 0 },
        { enRiesgo: [] },
        { productos: [] },
      );

      const insights = await service.obtenerInsights(30);

      expect(insights).toHaveLength(1);
      expect(insights[0]).toMatchObject({ id: 'ventas-subida', severidad: 'info' });
    });

    it('no genera insights si no se cumple ninguna regla', async () => {
      preparar(
        comparativas({
          kpis: [
            { clave: 'ingresos', actual: 100, anterior: 100, interanual: null, variacionPct: null, variacionYoYPct: null },
          ],
          porCategoria: [
            { clave: 'y', etiqueta: 'Y', actual: 0, anterior: 0, variacionPct: -50, pedidosActual: 0, pedidosAnterior: 0 },
          ],
        }),
        { completados: 5, fallidos: 0 },
        { enRiesgo: [] },
        { productos: [] },
      );

      await expect(service.obtenerInsights(30)).resolves.toEqual([]);
    });
  });

  describe('snapshots — listado, consulta y creación sin etiqueta', () => {
    it('lista snapshots mapeando entidades y valores nulos', async () => {
      mockSnapshotRepo.find.mockResolvedValueOnce([
        { id: 1, etiqueta: 'cierre', dias: 30, desde: '2026-11-01', hasta: '2026-11-30', createdAt: new Date(), kpis: { a: 1 } },
        { id: 2, etiqueta: null, dias: 7, desde: '2026-11-01', hasta: '2026-11-07', createdAt: new Date(), kpis: null },
      ]);

      const resultado = await service.listarSnapshots();

      expect(mockSnapshotRepo.find).toHaveBeenCalledWith({ order: { createdAt: 'DESC' }, take: 50 });
      expect(resultado[0].kpis).toEqual({ a: 1 });
      expect(resultado[1]).toMatchObject({ id: 2, etiqueta: null, kpis: {} });
    });

    it('obtiene un snapshot existente y lanza 404 si no existe', async () => {
      mockSnapshotRepo.findOneBy.mockResolvedValueOnce({
        id: 3,
        etiqueta: 'x',
        dias: 30,
        desde: '2026-11-01',
        hasta: '2026-11-30',
        createdAt: new Date(),
        kpis: {},
      });
      await expect(service.obtenerSnapshot(3)).resolves.toMatchObject({ id: 3 });

      mockSnapshotRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.obtenerSnapshot(99)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('elimina un snapshot existente', async () => {
      mockSnapshotRepo.delete.mockResolvedValueOnce({ affected: 1 });
      await expect(service.eliminarSnapshot(5)).resolves.toEqual({ id: 5, eliminado: true });
      expect(mockSnapshotRepo.delete).toHaveBeenCalledWith({ id: 5 });
    });

    it('crea un snapshot sin etiqueta o con etiqueta vacía y normaliza kpis nulos', async () => {
      mockSnapshotRepo.save
        .mockResolvedValueOnce({
          id: 4,
          etiqueta: null,
          dias: 30,
          desde: '2026-11-01',
          hasta: '2026-11-30',
          createdAt: new Date(),
          kpis: null,
        })
        .mockResolvedValueOnce({
          id: 5,
          etiqueta: null,
          dias: 30,
          desde: '2026-11-01',
          hasta: '2026-11-30',
          createdAt: new Date(),
          kpis: {},
        });

      const primero = await service.crearSnapshot(undefined, 30);
      expect(primero.kpis).toEqual({});
      expect(mockSnapshotRepo.create).toHaveBeenLastCalledWith(
        expect.objectContaining({ etiqueta: null, dias: 30 }),
      );

      await service.crearSnapshot('   ', 30);
      expect(mockSnapshotRepo.create).toHaveBeenLastCalledWith(
        expect.objectContaining({ etiqueta: null }),
      );
    });
  });
});
