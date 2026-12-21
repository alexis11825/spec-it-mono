import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminStatsDashboardComponent } from './admin-stats.component';
import {
  AdminStatsService,
  OrdersByStatus,
  RevenueDataPoint,
  TicketPromedioDataPoint,
  TopProduct,
  VentasPorMetodoPago,
  VentasPorLocalidad,
  MetricasEnvio,
} from './admin-stats.service';

describe('AdminStatsDashboardComponent', () => {
  const mockRevenue: RevenueDataPoint[] = [
    { date: '2026-10-30', revenue: 1200, orderCount: 4 },
    { date: '2026-10-29', revenue: 800, orderCount: 3 },
  ];
  const mockByStatus: OrdersByStatus = { draft: 1, confirmed: 2, paid: 3, cancelled: 4 };
  const mockTop: TopProduct[] = [
    { productId: 7, nombre: 'Laptop HP', totalVendido: 12, ingresos: 15400 },
  ];
  const mockTicket: TicketPromedioDataPoint[] = [
    { date: '2026-10-30', ticketPromedio: 300 },
    { date: '2026-10-29', ticketPromedio: 100 },
  ];
  const mockLocalidades: VentasPorLocalidad[] = [{ localidad: 'Nueva Gerona', ordenes: 3, ingresos: 1500 }];
  const mockMetodos: VentasPorMetodoPago[] = [{ metodoPago: 'enzona', ordenes: 2, ingresos: 900 }];
  const mockEnvios: MetricasEnvio = {
    pedidos: 10,
    enTransito: 2,
    entregados: 5,
    pendientesEnvio: 1,
    pendientesEnvio48h: 1,
    tasaEntrega: 62.5,
    medianaEntregaDias: 2.5,
    ingresoEnvio: 500,
    pedidosEnvioGratis: 2,
    porTipo: [
      { tipo: 'domicilio', pedidos: 8 },
      { tipo: 'recogida', pedidos: 2 },
    ],
    porLocalidad: [
      { localidad: 'Nueva Gerona', pedidos: 8, enviados: 6, entregados: 5, tasaEntrega: 83.3, diasEntrega: 2.5 },
    ],
  };

  describe('con servicio mockeado', () => {
    let component: AdminStatsDashboardComponent;
    let statsMock: {
      obtenerIngresos: jest.Mock;
      obtenerOrdenesPorEstado: jest.Mock;
      obtenerTopProductos: jest.Mock;
      obtenerTicketPromedio: jest.Mock;
      obtenerVentasPorLocalidad: jest.Mock;
      obtenerVentasPorMetodoPago: jest.Mock;
      obtenerMetricasEnvio: jest.Mock;
    };

    beforeEach(() => {
      statsMock = {
        obtenerIngresos: jest.fn().mockResolvedValue(mockRevenue),
        obtenerOrdenesPorEstado: jest.fn().mockResolvedValue(mockByStatus),
        obtenerTopProductos: jest.fn().mockResolvedValue(mockTop),
        obtenerTicketPromedio: jest.fn().mockResolvedValue(mockTicket),
        obtenerVentasPorLocalidad: jest.fn().mockResolvedValue(mockLocalidades),
        obtenerVentasPorMetodoPago: jest.fn().mockResolvedValue(mockMetodos),
        obtenerMetricasEnvio: jest.fn().mockResolvedValue(mockEnvios),
      };

      TestBed.configureTestingModule({
        providers: [AdminStatsDashboardComponent, { provide: AdminStatsService, useValue: statsMock }],
      });

      component = TestBed.inject(AdminStatsDashboardComponent);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('debe crearse', () => {
      expect(component).toBeTruthy();
    });

    it('debe cargar los datos al inicializar (7 días)', async () => {
      await component.cargarDatos(7);

      expect(statsMock.obtenerIngresos).toHaveBeenCalledWith(7);
      expect(statsMock.obtenerTopProductos).toHaveBeenCalledWith(5);
      expect(statsMock.obtenerMetricasEnvio).toHaveBeenCalledWith(7);
      expect(component.envios()).toEqual(mockEnvios);
      expect(component.revenueRows()).toEqual(mockRevenue);
      expect(component.ordenesPeriodo()).toBe(7);
      expect(component.ingresosTotales()).toBe(2000);
      expect(component.cargando()).toBe(false);
      expect(component.error()).toBe('');
    });

    it('debe normalizar órdenes por estado y top producto', async () => {
      await component.cargarDatos(7);

      expect(component.ordenesPorEstado()).toEqual(mockByStatus);
      expect(component.topProducto()).toEqual(mockTop[0]);
    });

    it('debe calcular la mezcla por tipo de envío con porcentajes', async () => {
      await component.cargarDatos(7);

      expect(component.tiposEnvio()).toEqual([
        { tipo: 'domicilio', pedidos: 8, porcentaje: 80 },
        { tipo: 'recogida', pedidos: 2, porcentaje: 20 },
      ]);
      expect(component.localidadesEnvio()).toEqual(mockEnvios.porLocalidad);
      expect(component.fmtDias(2.5)).toBe('2.5 d');
      expect(component.fmtDias(null)).toBe('—');
    });

    it('debe calcular el ticket promedio solo con valores positivos', async () => {
      statsMock.obtenerTicketPromedio.mockResolvedValue([
        { date: '2026-10-30', ticketPromedio: 300 },
        { date: '2026-10-29', ticketPromedio: 0 },
        { date: '2026-10-28', ticketPromedio: 100 },
      ]);

      await component.cargarDatos(7);

      expect(component.ticketPromedio()).toBe(200);
    });

    it('debe descartar respuestas que no son arrays', async () => {
      statsMock.obtenerVentasPorLocalidad.mockResolvedValue('no-es-un-array');
      statsMock.obtenerVentasPorMetodoPago.mockResolvedValue(null);
      statsMock.obtenerTopProductos.mockResolvedValue({});

      await component.cargarDatos(7);

      expect(component.localidadRows()).toEqual([]);
      expect(component.metodoRows()).toEqual([]);
      expect(component.topProducto()).toBeNull();
    });

    it('debe usar valores por defecto en filas incompletas', async () => {
      statsMock.obtenerVentasPorLocalidad.mockResolvedValue([{ ingresos: '250' }]);
      statsMock.obtenerVentasPorMetodoPago.mockResolvedValue([{ metodoPago: 'transfermovil' }]);

      await component.cargarDatos(7);

      expect(component.localidadRows()).toEqual([
        { localidad: 'Sin localidad', ordenes: 0, ingresos: 250 },
      ]);
      expect(component.metodoRows()).toEqual([
        { metodoPago: 'transfermovil', ordenes: 0, ingresos: 0 },
      ]);
    });

    it('debe exponer el mensaje de error del backend', async () => {
      statsMock.obtenerIngresos.mockRejectedValue({ error: { message: 'Sin autorización' } });

      await component.cargarDatos(7);

      expect(component.error()).toBe('Sin autorización');
      expect(component.cargando()).toBe(false);
    });

    it('debe cambiar el período al ejecutar las acciones', async () => {
      component.acciones[1].action();
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(statsMock.obtenerIngresos).toHaveBeenCalledWith(30);
      expect(component.dias()).toBe(30);
    });

    it('debe formatear importes con dos decimales', () => {
      expect(component.fmt(1234.5)).toMatch(/^1[.,]234[.,]50$/);
      expect(component.fmt(0)).toMatch(/^0[.,]00$/);
    });
  });

  describe('resolución de dependencias', () => {
    it('debe renderizar el panel resolviendo AdminStatsService sin provider explícito', async () => {
      TestBed.configureTestingModule({
        providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
      });

      const fixture = TestBed.createComponent(AdminStatsDashboardComponent);
      fixture.detectChanges();

      const httpMock = TestBed.inject(HttpTestingController);
      httpMock.expectOne((r) => r.url.endsWith('/stats/revenue')).flush(mockRevenue);
      httpMock.expectOne((r) => r.url.endsWith('/stats/orders-by-status')).flush(mockByStatus);
      httpMock.expectOne((r) => r.url.endsWith('/stats/top-products')).flush(mockTop);
      httpMock.expectOne((r) => r.url.endsWith('/stats/ticket-average')).flush(mockTicket);
      httpMock.expectOne((r) => r.url.endsWith('/stats/sales-by-locality')).flush(mockLocalidades);
      httpMock.expectOne((r) => r.url.endsWith('/stats/sales-by-payment-method')).flush(mockMetodos);
      httpMock.expectOne((r) => r.url.endsWith('/stats/shipping')).flush(mockEnvios);

      await fixture.whenStable();
      fixture.detectChanges();

      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('Panel de Estadísticas');
      expect(texto).toContain('Laptop HP');
      expect(texto).toContain('Nueva Gerona');
      httpMock.verify();
    });
  });
});
