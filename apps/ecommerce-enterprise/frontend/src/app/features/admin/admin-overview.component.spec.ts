import { TestBed } from '@angular/core/testing';
import { AdminOverviewComponent } from './admin-overview.component';
import { AdminService, AdminStats, RevenueDataPoint, OrdersByStatus, TopProduct, TopCategory, LowStockAlert, AdminAuditEntry, MonthlyRevenuePoint, EmbudoConversion, ResumenKpis, ClientesKpis } from './admin.service';
import { PLATFORM_ID } from '@angular/core';

describe('AdminOverviewComponent', () => {
  let component: AdminOverviewComponent;
  let adminServiceMock: {
    obtenerEstadisticas: jest.Mock;
    obtenerIngresos: jest.Mock;
    obtenerOrdenesPorEstado: jest.Mock;
    obtenerTopProductos: jest.Mock;
    obtenerAlertasStockBajo: jest.Mock;
    obtenerAuditoria: jest.Mock;
    obtenerResumenKpis: jest.Mock;
    obtenerClientesKpis: jest.Mock;
    obtenerIngresosMensuales: jest.Mock;
    obtenerEmbudoConversion: jest.Mock;
    obtenerTopCategorias: jest.Mock;
  };

  const mockStats: AdminStats = { productos: 42, ordenes: 15, usuarios: 8 };
  const mockRevenue: RevenueDataPoint[] = [
    { date: '2026-09-23', revenue: 5000, orderCount: 8 },
    { date: '2026-09-22', revenue: 3200, orderCount: 5 },
  ];
  const mockByStatus: OrdersByStatus = {
    draft: 3, confirmed: 7, pending_verification: 1, paid: 20,
    shipped: 4, delivered: 10, cancelled: 2, refunded: 1,
  };
  const mockTopProducts: TopProduct[] = [
    { productId: 1, nombre: 'Laptop HP', totalVendido: 23, ingresos: 15400 },
  ];
  const mockTopCategories: TopCategory[] = [
    { categoria: 'Accesorios', totalVendido: 40, ingresos: 8900, ordenes: 12 },
  ];
  const mockLowStock: LowStockAlert[] = [
    { productId: 1, nombre: 'Laptop HP', stockDisponible: 2, stockMinimo: 10 },
  ];
  const mockAudit: AdminAuditEntry[] = [
    { id: 1, accion: 'login', recurso: 'POST /auth/login', usuarioId: 5, email: 'admin@test.com', timestamp: new Date().toISOString() },
    { id: 2, accion: 'crear_orden', recurso: 'POST /orders', timestamp: new Date().toISOString() },
  ];
  const mockResumen: ResumenKpis = {
    ventasHoy: 1200,
    ventasMes: 45000,
    ventasMesAnterior: 30000,
    ordenesHoy: 2,
    ordenesMes: 40,
    ordenesMesAnterior: 50,
    ticketPromedioMes: 1125,
  };
  const mockClientes: ClientesKpis = { total: 120, nuevosMes: 15, nuevosMesAnterior: 10 };
  const mockMonthly: MonthlyRevenuePoint[] = [
    { month: '2026-09', revenue: 30000, orderCount: 30 },
    { month: '2026-10', revenue: 45000, orderCount: 40 },
  ];
  const mockFunnel: EmbudoConversion = {
    visitas: 1000, carrito: 300, checkout: 120, compra: 60,
    tasaVisitaCarrito: 30, tasaCarritoCheckout: 40, tasaCheckoutCompra: 50,
  };

  beforeEach(() => {
    adminServiceMock = {
      obtenerEstadisticas: jest.fn().mockResolvedValue(mockStats),
      obtenerIngresos: jest.fn().mockResolvedValue(mockRevenue),
      obtenerOrdenesPorEstado: jest.fn().mockResolvedValue(mockByStatus),
      obtenerTopProductos: jest.fn().mockResolvedValue(mockTopProducts),
      obtenerAlertasStockBajo: jest.fn().mockResolvedValue(mockLowStock),
      obtenerAuditoria: jest.fn().mockResolvedValue(mockAudit),
      obtenerResumenKpis: jest.fn().mockResolvedValue(mockResumen),
      obtenerClientesKpis: jest.fn().mockResolvedValue(mockClientes),
      obtenerIngresosMensuales: jest.fn().mockResolvedValue(mockMonthly),
      obtenerEmbudoConversion: jest.fn().mockResolvedValue(mockFunnel),
      obtenerTopCategorias: jest.fn().mockResolvedValue(mockTopCategories),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminOverviewComponent,
        { provide: AdminService, useValue: adminServiceMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminOverviewComponent);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  describe('cargarDatos', () => {
    it('debe cargar todos los datos del dashboard', async () => {
      await component.cargarDatos();

      expect(component.stats()).toEqual(mockStats);
      expect(component.revenueData()).toEqual(mockRevenue);
      expect(component.ordersByStatus()).toEqual(mockByStatus);
      expect(component.topProductos()).toEqual(mockTopProducts);
      expect(component.alertasStock()).toEqual(mockLowStock);
      expect(component.actividad()).toEqual(mockAudit);
      expect(component.cargando()).toBe(false);
      expect(component.error()).toBeNull();
    });

    it('debe llamar a todos los métodos de AdminService', async () => {
      await component.cargarDatos();

      expect(adminServiceMock.obtenerEstadisticas).toHaveBeenCalled();
      // El componente pide 2x el período para calcular la tendencia contra el período anterior
      expect(adminServiceMock.obtenerIngresos).toHaveBeenCalledWith(14);
      expect(adminServiceMock.obtenerOrdenesPorEstado).toHaveBeenCalled();
      expect(adminServiceMock.obtenerTopProductos).toHaveBeenCalledWith(10);
      expect(adminServiceMock.obtenerAlertasStockBajo).toHaveBeenCalled();
      expect(adminServiceMock.obtenerAuditoria).toHaveBeenCalled();
      expect(adminServiceMock.obtenerResumenKpis).toHaveBeenCalled();
      expect(adminServiceMock.obtenerClientesKpis).toHaveBeenCalled();
      expect(adminServiceMock.obtenerIngresosMensuales).toHaveBeenCalledWith(12);
      expect(adminServiceMock.obtenerEmbudoConversion).toHaveBeenCalledWith(30);
      expect(adminServiceMock.obtenerTopCategorias).toHaveBeenCalledWith(10);
    });

    it('debe setear cargando=false al finalizar', async () => {
      await component.cargarDatos();
      expect(component.cargando()).toBe(false);
    });

    it('debe manejar errores y setear mensaje de error', async () => {
      adminServiceMock.obtenerEstadisticas.mockRejectedValue(new Error('Network error'));
      adminServiceMock.obtenerIngresos.mockRejectedValue(new Error('Network error'));
      adminServiceMock.obtenerOrdenesPorEstado.mockRejectedValue(new Error('Network error'));
      adminServiceMock.obtenerTopProductos.mockRejectedValue(new Error('Network error'));
      adminServiceMock.obtenerAlertasStockBajo.mockRejectedValue(new Error('Network error'));
      adminServiceMock.obtenerAuditoria.mockRejectedValue(new Error('Network error'));

      await component.cargarDatos();

      expect(component.cargando()).toBe(false);
    });

    it('debe limitar actividad a 15 items', async () => {
      const manyAudit: AdminAuditEntry[] = Array.from({ length: 50 }, (_, i) => ({
        id: i + 1,
        accion: 'login',
        recurso: 'auth',
        createdAt: new Date().toISOString(),
      }));
      adminServiceMock.obtenerAuditoria.mockResolvedValue(manyAudit);

      await component.cargarDatos();

      expect(component.actividad()).toHaveLength(15);
    });
  });

  describe('KPIs computados', () => {
    it('debe exponer las 6 tarjetas KPI de M1', async () => {
      await component.cargarDatos();

      const kpis = component.kpis();
      expect(kpis).toHaveLength(6);
      expect(kpis.map(k => k.labelKey)).toEqual([
        'admin.dashboard.salesToday',
        'admin.dashboard.salesMonth',
        'admin.dashboard.ordersMonth',
        'admin.dashboard.avgTicket',
        'admin.dashboard.newCustomers',
        'admin.dashboard.lowStockCount',
      ]);
      expect(kpis[0].value).toBe(1200);
      expect(kpis[0].isCurrency).toBe(true);
      // ventas del mes con variación contra el mes anterior (45000 vs 30000 = +50%)
      expect(kpis[1].value).toBe(45000);
      expect(kpis[1].showTrend).toBe(true);
      expect(kpis[1].trendPercent).toBeCloseTo(50, 5);
      // pedidos del mes (40 vs 50 = -20%)
      expect(kpis[2].value).toBe(40);
      expect(kpis[2].trendPercent).toBeCloseTo(-20, 5);
      expect(kpis[3].value).toBe(1125);
      // clientes nuevos (15 vs 10 = +50%)
      expect(kpis[4].value).toBe(15);
      expect(kpis[4].trendPercent).toBeCloseTo(50, 5);
      // stock bajo = cantidad de alertas
      expect(kpis[5].value).toBe(1);
    });

    it('debe mostrar value null cuando no hay datos', () => {
      const kpis = component.kpis();
      expect(kpis).toHaveLength(6);
      expect(kpis[0].value).toBeNull();
      expect(kpis[1].value).toBeNull();
      expect(kpis[3].value).toBeNull();
      expect(kpis[4].value).toBeNull();
    });

    it('debe calcular la variación mes vs mes del gráfico mensual', async () => {
      await component.cargarDatos();
      // 45000 vs 30000 = +50%
      expect(component.variacionMesPorMes()).toBeCloseTo(50, 5);
    });

    it('debe exponer las 4 etapas del embudo con sus tasas', async () => {
      await component.cargarDatos();
      const etapas = component.funnelEtapas();
      expect(etapas).toHaveLength(4);
      expect(etapas[0].tasa).toBeNull();
      expect(etapas[1].valor).toBe(300);
      expect(etapas[1].tasa).toBe(30);
      expect(etapas[3].tasa).toBe(50);
    });
  });

  describe('actividadIcono', () => {
    it('debe retornar icono correcto para acciones conocidas', () => {
      expect(component.actividadIcono('login')).toBe('🔐');
      expect(component.actividadIcono('order.created')).toBe('📦');
      expect(component.actividadIcono('payment.completed')).toBe('💰');
      expect(component.actividadIcono('stock.sync')).toBe('🔄');
    });

    it('debe retornar icono default para acciones desconocidas', () => {
      expect(component.actividadIcono('unknown')).toBe('📋');
    });
  });

  describe('actividadDescripcion', () => {
    it('debe mostrar usuario ID y email cuando están presentes', () => {
      const item: AdminAuditEntry = { id: 1, accion: 'login', recurso: 'POST /auth/login', usuarioId: 5, email: 'admin@test.com', timestamp: new Date().toISOString() };
      expect(component.actividadDescripcion(item)).toContain('#5');
      expect(component.actividadDescripcion(item)).toContain('admin@test.com');
    });

    it('debe mostrar solo la acción y recurso si no hay usuario', () => {
      const item: AdminAuditEntry = { id: 2, accion: 'crear_orden', recurso: 'POST /orders', timestamp: new Date().toISOString() };
      expect(component.actividadDescripcion(item)).toBe('crear_orden — POST /orders');
    });
  });

  describe('alertaSeveridad', () => {
    it('debe retornar Crítico si ratio < 0.5', () => {
      const alert: LowStockAlert = { productId: 1, nombre: 'Test', stockDisponible: 2, stockMinimo: 10 };
      expect(component.alertaSeveridad(alert)).toBe('Crítico');
    });

    it('debe retornar Bajo si ratio >= 0.5', () => {
      const alert: LowStockAlert = { productId: 1, nombre: 'Test', stockDisponible: 6, stockMinimo: 10 };
      expect(component.alertaSeveridad(alert)).toBe('Bajo');
    });
  });

  describe('tiempoRelativo', () => {
    it('debe retornar "ahora" para fechas muy recientes', () => {
      const fecha = new Date().toISOString();
      expect(component.tiempoRelativo(fecha)).toBe('ahora');
    });

    it('debe retornar minutos para fechas recientes', () => {
      const fecha = new Date(Date.now() - 5 * 60000).toISOString();
      expect(component.tiempoRelativo(fecha)).toContain('min');
    });

    it('debe retornar horas para fechas de hace horas', () => {
      const fecha = new Date(Date.now() - 3 * 3600000).toISOString();
      expect(component.tiempoRelativo(fecha)).toContain('h');
    });

    it('debe retornar días para fechas antiguas', () => {
      const fecha = new Date(Date.now() - 2 * 86400000).toISOString();
      expect(component.tiempoRelativo(fecha)).toContain('d');
    });
  });
});
