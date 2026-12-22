import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { AdminService } from './admin.service';

describe('AdminService — cobertura de endpoints y utilidades', () => {
  let service: AdminService;
  let http: { get: jest.Mock; post: jest.Mock; patch: jest.Mock; delete: jest.Mock };

  beforeEach(() => {
    http = {
      get: jest.fn().mockReturnValue(of([])),
      post: jest.fn().mockReturnValue(of({})),
      patch: jest.fn().mockReturnValue(of({})),
      delete: jest.fn().mockReturnValue(of({})),
    };
    TestBed.configureTestingModule({
      providers: [AdminService, { provide: HttpClient, useValue: http }],
    });
    service = TestBed.inject(AdminService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('obtenerEstadisticas devuelve null en los tres conteos si todos fallan', async () => {
    http.get.mockReturnValue(throwError(() => new Error('down')));
    await expect(service.obtenerEstadisticas()).resolves.toEqual({
      productos: null,
      ordenes: null,
      usuarios: null,
    });
  });

  it('cubre productos, órdenes, pagos y documentos', async () => {
    await service.cambiarActivoProducto(1, true);
    expect(http.patch).toHaveBeenCalledWith(
      expect.stringContaining('/products/1'),
      { activo: true },
      { withCredentials: true },
    );

    http.get.mockReturnValueOnce(of([]));
    await service.obtenerOrdenPorId(5);
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('/orders/5'));

    await service.obtenerHistorialOrden(5);
    expect(http.get).toHaveBeenLastCalledWith(
      expect.stringContaining('/orders/5/history'),
      { withCredentials: true },
    );

    http.get.mockReturnValueOnce(of('<html></html>'));
    await expect(service.descargarOrdenPdf(5)).resolves.toBe('<html></html>');

    await service.cancelarOrden(5);
    expect(http.post).toHaveBeenCalledWith(
      expect.stringContaining('/orders/5/cancel'),
      {},
      { withCredentials: true },
    );

    await service.reactivarOrden(5);
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/orders/5/reactivate'),
      { force: false, reason: undefined },
      { withCredentials: true },
    );
    await service.reactivarOrden(5, { force: true, reason: 'ok' });
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/orders/5/reactivate'),
      { force: true, reason: 'ok' },
      { withCredentials: true },
    );

    await service.enviarOrden(5, { carrier: 'DHL' });
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/orders/5/ship'),
      { carrier: 'DHL' },
      { withCredentials: true },
    );

    await service.entregarOrden(5);
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/orders/5/deliver'),
      {},
      { withCredentials: true },
    );

    await service.listarDocumentosOrden(5);
    await service.subirDocumentoOrden(5, 'factura', { name: 'f.pdf' } as File);
    expect(http.post).toHaveBeenCalledWith(
      expect.stringContaining('/orders/5/documents'),
      expect.any(FormData),
      { withCredentials: true },
    );
    await service.generarDocumentoOrden(5, 'factura');
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/orders/5/documents/generar'),
      { tipo: 'factura' },
      { withCredentials: true },
    );
    await service.eliminarDocumentoOrden(5, 'd1');
    expect(http.delete).toHaveBeenCalledWith(
      expect.stringContaining('/orders/5/documents/d1'),
      { withCredentials: true },
    );
    expect(service.urlDescargaDocumento(5, 'd1')).toContain('/orders/5/documents/d1/download');
  });

  it('obtenerPagoOrden, reembolsos y usuarios', async () => {
    http.get.mockReturnValueOnce(of({ found: false }));
    await expect(service.obtenerPagoOrden(1)).resolves.toBeNull();
    http.get.mockReturnValueOnce(of({ found: true, paymentId: 10, orderId: 1, amount: 5 }));
    await expect(service.obtenerPagoOrden(1)).resolves.toMatchObject({ paymentId: 10 });

    await service.reembolsarPago(10);
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/payments/10/refund'),
      {},
      { withCredentials: true },
    );
    await service.reembolsarPago(10, 'motivo');
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/payments/10/refund'),
      { reason: 'motivo' },
      { withCredentials: true },
    );
    await service.reembolsarPagoManual(10, 'REF', 'motivo');
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/payments/10/refund/manual'),
      { reference: 'REF', reason: 'motivo' },
      { withCredentials: true },
    );

    await service.cambiarRolUsuario(2, 'admin');
    expect(http.patch).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/users/2/rol'),
      { rol: 'admin' },
      { withCredentials: true },
    );
    await service.cambiarActivoUsuario(2, false);
    expect(http.patch).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/users/2/activo'),
      { activo: false },
      { withCredentials: true },
    );
    await service.obtenerRoles();
    expect(http.get).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/roles'),
      { withCredentials: true },
    );
    await service.invitarUsuario({ nombre: 'A', email: 'a@b.cu', rol: 'admin' });
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/users/invitar'),
      { nombre: 'A', email: 'a@b.cu', rol: 'admin' },
      { withCredentials: true },
    );
    await service.reinvitarUsuario(2);
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/users/2/reinvitar'),
      {},
      { withCredentials: true },
    );
  });

  it('CRM: clientes paginados con filtros, segmentos y exportación', async () => {
    await service.obtenerClientesPaginados({});
    expect(http.get).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/users/clientes'),
      { params: { page: '1', limit: '20' }, withCredentials: true },
    );
    await service.obtenerClientesPaginados({
      page: 2,
      limit: 10,
      segmento: 'vip',
      busqueda: 'ana',
      sortBy: 'nombre',
      sortOrder: 'DESC',
    });
    expect(http.get).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/users/clientes'),
      {
        params: {
          page: '2',
          limit: '10',
          segmento: 'vip',
          busqueda: 'ana',
          sortBy: 'nombre',
          sortOrder: 'DESC',
        },
        withCredentials: true,
      },
    );

    await service.actualizarSegmentoCliente(2, 'vip');
    expect(http.patch).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/users/2/segmento'),
      { segmento: 'vip' },
      { withCredentials: true },
    );
    await service.recalcularSegmentos();
    await service.recalcularSegmentos(30);
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/users/recalcular-segmento'),
      { fechaInactividadDays: 30 },
      { withCredentials: true },
    );

    const createObjectURL = jest.fn(() => 'blob:url');
    const revoke = jest.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL: revoke });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    http.get.mockReturnValueOnce(of(new Blob(['csv'])));
    await service.exportarClientesCrmCsv();
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:url');
  });

  it('cupones, inventario, auditoría, tasas, reseñas y ubicaciones', async () => {
    await service.obtenerCupones();
    await service.crearCupon({ code: 'X' });
    await service.actualizarCupon(1, { code: 'Y' });
    await service.eliminarCupon(1);
    expect(http.delete).toHaveBeenLastCalledWith(
      expect.stringContaining('/coupons/1'),
      { withCredentials: true },
    );

    await service.obtenerInventario();
    await service.sincronizarInventario();
    await service.reintentarSyncOdoo();
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/inventory/retry-odoo'),
      {},
      { withCredentials: true },
    );

    await service.obtenerAuditoria();
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('/admin/audit'), {
      params: {},
      withCredentials: true,
    });
    await service.obtenerAuditoria({
      accion: 'login',
      resultado: 'ok',
      usuarioId: 2,
      desde: '2026-01-01',
      hasta: '2026-02-01',
      limit: 10,
    });
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('/admin/audit'), {
      params: {
        accion: 'login',
        resultado: 'ok',
        usuarioId: '2',
        desde: '2026-01-01',
        hasta: '2026-02-01',
        limit: '10',
      },
      withCredentials: true,
    });

    await service.obtenerTasas();
    await service.crearTasa({ fromCurrency: 'USD', toCurrency: 'CUP', rate: 24 });
    await service.eliminarTasa(1);
    await service.obtenerTodasResenas();
    await service.obtenerResenasProducto(3);
    await service.eliminarResena(1);
    await service.obtenerPuntosRecogidaTodos();
    await service.crearPuntoRecogida({ nombre: 'P' });
    await service.actualizarPuntoRecogida(1, { nombre: 'P2' });
    expect(http.patch).toHaveBeenLastCalledWith(
      expect.stringContaining('/pickup-locations/1'),
      { nombre: 'P2' },
      { withCredentials: true },
    );
  });

  it('zonas y localidades de envío con incluirInactivas por defecto y explícito', async () => {
    await service.obtenerZonasEnvio();
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('/envios/zonas'), {
      params: { incluirInactivas: 'true' },
      withCredentials: true,
    });
    await service.obtenerZonasEnvio(false);
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('/envios/zonas'), {
      params: { incluirInactivas: 'false' },
      withCredentials: true,
    });
    await service.crearZonaEnvio({ nombre: 'Z' });
    await service.actualizarZonaEnvio(1, { nombre: 'Z2' });
    await service.eliminarZonaEnvio(1);

    await service.obtenerLocalidadesEnvio();
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('/envios/localidades'), {
      params: { incluirInactivas: 'true' },
      withCredentials: true,
    });
    await service.obtenerLocalidadesEnvio(false);
    await service.crearLocalidadEnvio({ nombre: 'L' });
    await service.actualizarLocalidadEnvio(1, { nombre: 'L2' });
    await service.eliminarLocalidadEnvio(1);
    expect(http.delete).toHaveBeenLastCalledWith(
      expect.stringContaining('/envios/localidades/1'),
      { withCredentials: true },
    );
  });

  it('exportaciones CSV, resumen y estadísticas con parámetros por defecto y personalizados', async () => {
    http.get.mockReturnValue(of('csv'));
    await expect(service.exportarOrdenesCsv()).resolves.toBe('csv');
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('tipo=ventas'), expect.anything());
    await service.exportarOrdenesCsv('facturas');
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('tipo=facturas'), expect.anything());
    await service.exportarInventarioCsv();
    await service.exportarClientesCsv();
    await service.obtenerResumenKpis();
    await service.obtenerClientesKpis();
    await service.obtenerIngresosMensuales();
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('months=12'), expect.anything());
    await service.obtenerIngresosMensuales(6);
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('months=6'), expect.anything());
    await service.obtenerEmbudoConversion();
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('days=30'), expect.anything());
    await service.obtenerEmbudoConversion(7);
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('days=7'), expect.anything());
    await service.obtenerTopCategorias();
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('limit=10'), expect.anything());
    await service.obtenerTopCategorias(3);
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('limit=3'), expect.anything());
    await service.obtenerIngresos();
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('days=7'), expect.anything());
    await service.obtenerIngresos(14);
    await service.obtenerOrdenesPorEstado();
    await service.obtenerTopProductos();
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining('limit=5'), expect.anything());
    await service.obtenerTopProductos(9);
    await service.obtenerAlertasStockBajo();
  });

  it('descargarCsv genera blob y dispara la descarga', () => {
    const createObjectURL = jest.fn(() => 'blob:csv');
    const revoke = jest.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL: revoke });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    AdminService.descargarCsv('a,b', 'datos.csv');

    expect(createObjectURL).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:csv');
  });

  it('conciliación: subir Excel, historial, detalle y exportación', async () => {
    const archivo = new File(['contenido'], 'conc.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    await service.subirExcelConciliacion(archivo);
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/conciliacion/subir'),
      expect.any(FormData),
      { withCredentials: true },
    );
    await service.obtenerHistorialConciliacion();
    await service.obtenerDetalleConciliacion(3);
    expect(http.get).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/conciliacion/historial/3'),
      { withCredentials: true },
    );

    const createObjectURL = jest.fn(() => 'blob:xlsx');
    const revoke = jest.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL: revoke });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    http.get.mockReturnValueOnce(of(new Blob(['xlsx'])));
    await service.exportarConciliacion(3);
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:xlsx');
  });

  it('mapas de nombres cacheados, reintento tras error e invalidación', async () => {
    http.get.mockReturnValueOnce(of([{ id: 1, nombre: 'Ana', email: 'a@x' }]));
    const mapa = await service.obtenerUsuariosMapa();
    expect(mapa.get(1)?.nombre).toBe('Ana');
    await service.obtenerUsuariosMapa();
    expect(http.get).toHaveBeenCalledTimes(1);

    http.get.mockReturnValueOnce(throwError(() => new Error('fail')));
    service.invalidarCacheNombres();
    await expect(service.obtenerUsuariosMapa()).rejects.toThrow('fail');
    http.get.mockReturnValueOnce(of([{ id: 2, nombre: 'Luis' }]));
    await expect(service.obtenerUsuariosMapa()).resolves.toHaveProperty('size', 1);

    http.get.mockReturnValueOnce(of([{ id: 1, nombre: 'Prod' }]));
    const prod = await service.obtenerProductosMapa();
    expect(prod.get(1)?.nombre).toBe('Prod');
    http.get.mockReturnValueOnce(throwError(() => new Error('prod fail')));
    service.invalidarCacheNombres();
    await expect(service.obtenerProductosMapa()).rejects.toThrow('prod fail');
  });

  it('QR estático: config, pendientes/recientes con data o ausente y asignación', async () => {
    await service.obtenerConfigQRStatico();
    expect(http.get).toHaveBeenLastCalledWith(
      expect.stringContaining('/payments/qr/statico/config'),
      { withCredentials: true },
    );

    http.get.mockReturnValueOnce(of({ data: [{ id: 1 }] }));
    await expect(service.obtenerPendientesQRStatico()).resolves.toEqual([{ id: 1 }]);
    http.get.mockReturnValueOnce(of({}));
    await expect(service.obtenerPendientesQRStatico()).resolves.toEqual([]);

    http.get.mockReturnValueOnce(of({ data: [{ id: 2 }] }));
    await expect(service.obtenerRecientesQRStatico()).resolves.toEqual([{ id: 2 }]);
    http.get.mockReturnValueOnce(of({}));
    await expect(service.obtenerRecientesQRStatico()).resolves.toEqual([]);

    await service.asignarPagoQRStatico(1, 2);
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/payments/qr/statico/1/asignar'),
      { orderId: 2, force: false },
      { withCredentials: true },
    );
    await service.asignarPagoQRStatico(1, 2, true);
    await service.ignorarPagoQRStatico(1);
    expect(http.post).toHaveBeenLastCalledWith(
      expect.stringContaining('/payments/qr/statico/1/ignorar'),
      { reason: undefined },
      { withCredentials: true },
    );
    await service.ignorarPagoQRStatico(1, 'dup');
  });

  it('nombreUsuario combina nombre/apellido, email o fallback', () => {
    expect(AdminService.nombreUsuario(undefined, 7)).toBe('Usuario #7');
    expect(AdminService.nombreUsuario({ id: 1, nombre: 'Ana', apellido: 'Pérez' } as any, 1)).toBe(
      'Ana Pérez',
    );
    expect(AdminService.nombreUsuario({ id: 1, nombre: '  ', apellido: '' } as any, 1)).toBe(
      'Usuario #1',
    );
    expect(
      AdminService.nombreUsuario({ id: 1, nombre: '', apellido: '', email: 'a@b.cu' } as any, 1),
    ).toBe('a@b.cu');
  });
});
