import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { AdminService, AdminProduct, AdminOrder, AdminCoupon, AdminInventoryItem, ExchangeRateItem, AdminReview, AdminPickupLocation, RevenueDataPoint, OrdersByStatus, TopProduct, LowStockAlert } from './admin.service';

describe('AdminService', () => {
  let service: AdminService;
  let httpMock: { get: jest.Mock; post: jest.Mock; patch: jest.Mock; delete: jest.Mock };

  beforeEach(() => {
    httpMock = { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        AdminService,
        { provide: HttpClient, useValue: httpMock },
      ],
    });

    service = TestBed.inject(AdminService);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('debe crearse', () => expect(service).toBeTruthy());

  describe('obtenerEstadisticas', () => {
    it('debe retornar conteos de products, orders, users', async () => {
      httpMock.get.mockImplementation((url: string) => {
        if (url.includes('/products/count')) return of(10);
        if (url.includes('/orders/count')) return of(5);
        if (url.includes('/admin/users/count')) return of(3);
        return of(0);
      });

      const stats = await service.obtenerEstadisticas();
      expect(stats).toEqual({ productos: 10, ordenes: 5, usuarios: 3 });
    });

    it('debe retornar null si algún endpoint falla', async () => {
      httpMock.get.mockImplementation((url: string) => {
        if (url.includes('/products/count')) return of(10);
        if (url.includes('/orders/count')) return throwError(() => new Error('fail'));
        if (url.includes('/admin/users/count')) return of(3);
        return of(0);
      });

      const stats = await service.obtenerEstadisticas();
      expect(stats.productos).toBe(10);
      expect(stats.ordenes).toBeNull();
      expect(stats.usuarios).toBe(3);
    });
  });

  describe('obtenerProductos', () => {
    it('debe llamar GET /products', async () => {
      const mockProducts: AdminProduct[] = [{ id: 1, nombre: 'P1', precio: 10, currency: 'CUP', stock: 5, activo: true, createdAt: '', updatedAt: '' }];
      httpMock.get.mockReturnValue(of(mockProducts));

      const result = await service.obtenerProductos();
      expect(result).toEqual(mockProducts);
      expect(httpMock.get).toHaveBeenCalledWith(expect.stringContaining('/products/admin'), expect.anything());
    });
  });

  describe('obtenerOrdenes', () => {
    const mockOrders: AdminOrder[] = [{ id: 1, userId: 1, total: 100, subtotal: 100, currency: 'CUP', status: 'paid', discountPercent: 0, discountAmount: 0, createdAt: '', updatedAt: '' }];

    it('debe normalizar una respuesta sin paginar', async () => {
      httpMock.get.mockReturnValue(of(mockOrders));

      const result = await service.obtenerOrdenes();
      expect(result).toEqual({ data: mockOrders, total: 1, page: 1, limit: 1 });
    });

    it('debe devolver la página tal como la envía el servidor', async () => {
      httpMock.get.mockReturnValue(of({ data: mockOrders, total: 42, page: 3, limit: 20 }));

      const result = await service.obtenerOrdenes();
      expect(result).toEqual({ data: mockOrders, total: 42, page: 3, limit: 20 });
    });

    it('debe enviar los filtros como query params y omitir los vacíos', async () => {
      httpMock.get.mockReturnValue(of({ data: [], total: 0, page: 1, limit: 20 }));

      await service.obtenerOrdenes({ page: 2, limit: 20, status: 'paid', from: '2026-01-01', q: 'ana' });

      const params = httpMock.get.mock.calls[0][1].params;
      expect(params.get('page')).toBe('2');
      expect(params.get('status')).toBe('paid');
      expect(params.get('q')).toBe('ana');
      expect(params.has('to')).toBe(false);

      await service.obtenerOrdenes({ status: undefined, q: '' });
      expect(httpMock.get.mock.calls[1][1].params.keys()).toEqual([]);
    });
  });

  describe('actualizarEstadoOrden', () => {
    it('debe llamar PATCH /orders/:id/status', async () => {
      httpMock.patch.mockReturnValue(of({}));

      await service.actualizarEstadoOrden(5, 'shipped');

      expect(httpMock.patch).toHaveBeenCalledWith(
        expect.stringContaining('/orders/5/status'),
        { status: 'shipped' },
        { withCredentials: true },
      );
    });
  });

  describe('obtenerUsuarios', () => {
    it('debe llamar GET /admin/users', async () => {
      httpMock.get.mockReturnValue(of([]));

      await service.obtenerUsuarios();
      expect(httpMock.get).toHaveBeenCalledWith(expect.stringContaining('/admin/users'));
    });
  });

  describe('cambiarRolUsuario', () => {
    it('debe llamar PATCH /admin/users/:id/rol', async () => {
      httpMock.patch.mockReturnValue(of({}));

      await service.cambiarRolUsuario(3, 'admin');

      expect(httpMock.patch).toHaveBeenCalledWith(
        expect.stringContaining('/admin/users/3/rol'),
        { rol: 'admin' },
        { withCredentials: true },
      );
    });
  });

  describe('obtenerCupones', () => {
    it('debe llamar GET /coupons', async () => {
      httpMock.get.mockReturnValue(of([]));

      await service.obtenerCupones();
      expect(httpMock.get).toHaveBeenCalledWith(expect.stringContaining('/coupons'), { withCredentials: true });
    });
  });

  describe('crearCupon', () => {
    it('debe llamar POST /coupons', async () => {
      const cupon = { code: 'TEST', discountPercent: 10 };
      httpMock.post.mockReturnValue(of(cupon));

      await service.crearCupon(cupon);

      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/coupons'),
        cupon,
        { withCredentials: true },
      );
    });
  });

  describe('eliminarCupon', () => {
    it('debe llamar DELETE /coupons/:id', async () => {
      httpMock.delete.mockReturnValue(of(undefined));

      await service.eliminarCupon(7);

      expect(httpMock.delete).toHaveBeenCalledWith(
        expect.stringContaining('/coupons/7'),
        { withCredentials: true },
      );
    });
  });

  describe('obtenerInventario', () => {
    it('debe llamar GET /inventory', async () => {
      httpMock.get.mockReturnValue(of([]));

      await service.obtenerInventario();
      expect(httpMock.get).toHaveBeenCalledWith(expect.stringContaining('/inventory'), { withCredentials: true });
    });
  });

  describe('sincronizarInventario', () => {
    it('debe llamar POST /inventory/sync', async () => {
      const resp = { message: 'synced', timestamp: new Date().toISOString() };
      httpMock.post.mockReturnValue(of(resp));

      const result = await service.sincronizarInventario();
      expect(result).toEqual(resp);
      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/inventory/sync'),
        {},
        { withCredentials: true },
      );
    });
  });

  describe('reintentarSyncOdoo', () => {
    it('debe llamar POST /inventory/retry-odoo', async () => {
      const resp = { message: 'retried', timestamp: new Date().toISOString() };
      httpMock.post.mockReturnValue(of(resp));

      const result = await service.reintentarSyncOdoo();
      expect(result).toEqual(resp);
      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/inventory/retry-odoo'),
        {},
        { withCredentials: true },
      );
    });
  });

  describe('obtenerAuditoria', () => {
    it('debe llamar GET /admin/audit', async () => {
      httpMock.get.mockReturnValue(of([]));

      await service.obtenerAuditoria();
      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/admin/audit'),
        { params: {}, withCredentials: true },
      );
    });

    it('debe enviar los filtros como query params', async () => {
      httpMock.get.mockReturnValue(of([]));

      await service.obtenerAuditoria({ accion: 'login', usuarioId: 5, limit: 100 });

      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/admin/audit'),
        {
          params: { accion: 'login', usuarioId: '5', limit: '100' },
          withCredentials: true,
        },
      );
    });
  });

  describe('obtenerTasas', () => {
    it('debe llamar GET /exchange-rates', async () => {
      httpMock.get.mockReturnValue(of([]));

      await service.obtenerTasas();
      expect(httpMock.get).toHaveBeenCalledWith(expect.stringContaining('/exchange-rates'));
    });
  });

  describe('crearTasa', () => {
    it('debe llamar POST /exchange-rates', async () => {
      const tasa = { fromCurrency: 'CUP', toCurrency: 'MLC', rate: 0.0042 };
      httpMock.post.mockReturnValue(of(tasa));

      await service.crearTasa(tasa);
      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/exchange-rates'),
        tasa,
        { withCredentials: true },
      );
    });
  });

  describe('obtenerResenasProducto', () => {
    it('debe llamar GET /reviews/product/:id', async () => {
      httpMock.get.mockReturnValue(of([]));

      await service.obtenerResenasProducto(3);
      expect(httpMock.get).toHaveBeenCalledWith(expect.stringContaining('/reviews/product/3'));
    });
  });

  describe('eliminarResena', () => {
    it('debe llamar DELETE /reviews/:id', async () => {
      httpMock.delete.mockReturnValue(of(undefined));

      await service.eliminarResena(10);
      expect(httpMock.delete).toHaveBeenCalledWith(
        expect.stringContaining('/reviews/10'),
        { withCredentials: true },
      );
    });
  });

  describe('obtenerPuntosRecogidaTodos', () => {
    it('debe llamar GET /pickup-locations/all', async () => {
      httpMock.get.mockReturnValue(of([]));

      await service.obtenerPuntosRecogidaTodos();
      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/pickup-locations/all'),
        { withCredentials: true },
      );
    });
  });

  describe('crearPuntoRecogida', () => {
    it('debe llamar POST /pickup-locations', async () => {
      const punto = { nombre: 'Tienda', direccion: 'Calle 1', municipio: 'Plaza', provincia: 'Habana', activo: true };
      httpMock.post.mockReturnValue(of(punto));

      await service.crearPuntoRecogida(punto);
      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/pickup-locations'),
        punto,
        { withCredentials: true },
      );
    });
  });

  describe('actualizarPuntoRecogida', () => {
    it('debe llamar PATCH /pickup-locations/:id', async () => {
      httpMock.patch.mockReturnValue(of({}));

      await service.actualizarPuntoRecogida(4, { activo: false });

      expect(httpMock.patch).toHaveBeenCalledWith(
        expect.stringContaining('/pickup-locations/4'),
        { activo: false },
        { withCredentials: true },
      );
    });
  });

  describe('obtenerIngresos', () => {
    it('debe llamar GET /stats/revenue con días por defecto', async () => {
      const mockData: RevenueDataPoint[] = [
        { date: '2026-09-23', revenue: 5000, orderCount: 8 },
      ];
      httpMock.get.mockReturnValue(of(mockData));

      const result = await service.obtenerIngresos();
      expect(result).toEqual(mockData);
      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/stats/revenue?days=7'),
        { withCredentials: true },
      );
    });

    it('debe pasar días personalizados', async () => {
      httpMock.get.mockReturnValue(of([]));

      await service.obtenerIngresos(30);
      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/stats/revenue?days=30'),
        { withCredentials: true },
      );
    });
  });

  describe('obtenerOrdenesPorEstado', () => {
    it('debe llamar GET /stats/orders-by-status', async () => {
      const mockData: OrdersByStatus = { draft: 1, confirmed: 2, paid: 3, cancelled: 0 };
      httpMock.get.mockReturnValue(of(mockData));

      const result = await service.obtenerOrdenesPorEstado();
      expect(result).toEqual(mockData);
      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/stats/orders-by-status'),
        { withCredentials: true },
      );
    });
  });

  describe('obtenerTopProductos', () => {
    it('debe llamar GET /stats/top-products con límite por defecto', async () => {
      const mockData: TopProduct[] = [
        { productId: 1, nombre: 'Laptop', totalVendido: 23, ingresos: 15400 },
      ];
      httpMock.get.mockReturnValue(of(mockData));

      const result = await service.obtenerTopProductos();
      expect(result).toEqual(mockData);
      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/stats/top-products?limit=5'),
        { withCredentials: true },
      );
    });

    it('debe pasar límite personalizado', async () => {
      httpMock.get.mockReturnValue(of([]));

      await service.obtenerTopProductos(10);
      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/stats/top-products?limit=10'),
        { withCredentials: true },
      );
    });
  });

  describe('obtenerAlertasStockBajo', () => {
    it('debe llamar GET /inventory/low-stock', async () => {
      const mockData: LowStockAlert[] = [
        { productId: 1, nombre: 'Laptop HP', stockDisponible: 2, stockMinimo: 10 },
      ];
      httpMock.get.mockReturnValue(of(mockData));

      const result = await service.obtenerAlertasStockBajo();
      expect(result).toEqual(mockData);
      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/inventory/low-stock'),
        { withCredentials: true },
      );
    });

    it('debe retornar array vacío si no hay alertas', async () => {
      httpMock.get.mockReturnValue(of([]));

      const result = await service.obtenerAlertasStockBajo();
      expect(result).toEqual([]);
    });
  });

  describe('contabilidad', () => {
    it('obtenerResumenContabilidad llama GET /contabilidad/resumen', async () => {
      const resumen = { ordenesPagadas: 2 };
      httpMock.get.mockReturnValue(of(resumen));

      const result = await service.obtenerResumenContabilidad();
      expect(result).toEqual(resumen);
      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/contabilidad/resumen'),
        { withCredentials: true },
      );
    });

    it('listarComprobantesOrden llama GET /orders/:id/comprobantes', async () => {
      const comprobantes = [{ id: 1, tipo: 'factura_venta' }];
      httpMock.get.mockReturnValue(of(comprobantes));

      const result = await service.listarComprobantesOrden(42);
      expect(result).toEqual(comprobantes);
      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/orders/42/comprobantes'),
        { withCredentials: true },
      );
    });

    it('reintentarComprobante llama POST /contabilidad/comprobantes/:orderId/:id/reintentar', async () => {
      const comprobante = { id: 7, estado: 'sincronizado' };
      httpMock.post.mockReturnValue(of(comprobante));

      const result = await service.reintentarComprobante(42, 7);
      expect(result).toEqual(comprobante);
      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/contabilidad/comprobantes/42/7/reintentar'),
        {},
        { withCredentials: true },
      );
    });
  });
});
