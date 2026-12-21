import { TestBed } from '@angular/core/testing';
import { AdminOrdersComponent } from './admin-orders.component';
import { AdminService, AdminOrder } from './admin.service';
import { PLATFORM_ID } from '@angular/core';

describe('AdminOrdersComponent', () => {
  let component: AdminOrdersComponent;
  let adminMock: { obtenerOrdenes: jest.Mock; actualizarEstadoOrden: jest.Mock; obtenerUsuariosMapa: jest.Mock; reactivarOrden: jest.Mock };

  const mockOrders: AdminOrder[] = [
    { id: 1, userId: 2, total: 100, subtotal: 100, currency: 'CUP', status: 'paid', discountPercent: 0, discountAmount: 0, createdAt: '2026-01-01T00:00:00Z', updatedAt: '' },
  ];

  beforeEach(() => {
    adminMock = {
      obtenerOrdenes: jest.fn().mockResolvedValue({ data: mockOrders, total: mockOrders.length, page: 1, limit: 20 }),
      actualizarEstadoOrden: jest.fn().mockResolvedValue({}),
      obtenerUsuariosMapa: jest.fn().mockResolvedValue(new Map()),
      reactivarOrden: jest.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminOrdersComponent,
        { provide: AdminService, useValue: adminMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminOrdersComponent);
  });

  afterEach(() => jest.restoreAllMocks());

  it('debe crearse', () => expect(component).toBeTruthy());

  it('debe cargar órdenes al inicializar', async () => {
    await component.cargarOrdenes();
    expect(adminMock.obtenerOrdenes).toHaveBeenCalled();
    expect(component.ordenes()).toEqual(mockOrders);
    expect(component.total()).toBe(mockOrders.length);
  });

  it('debe pedir al servidor los filtros de estado y fechas', async () => {
    adminMock.obtenerOrdenes.mockClear();

    component.onEstadoFiltro('paid');
    component.onFechaDesde('2026-01-01');
    component.onFechaHasta('2026-12-31');

    expect(adminMock.obtenerOrdenes).toHaveBeenLastCalledWith({
      page: 1,
      limit: 20,
      status: 'paid',
      from: '2026-01-01',
      to: '2026-12-31',
      q: undefined,
    });
  });

  it('debe pedir la página indicada y reiniciar a la 1 al cambiar tamaño', async () => {
    adminMock.obtenerOrdenes.mockClear();

    component.cambiarPagina(3);
    expect(adminMock.obtenerOrdenes).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3 }));

    component.cambiarTamanoPagina(50);
    expect(adminMock.obtenerOrdenes).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, limit: 50 }));
  });

  it('debe esperar antes de buscar para no pedir por cada tecla', () => {
    jest.useFakeTimers();
    try {
      adminMock.obtenerOrdenes.mockClear();

      component.onBusqueda('ana');
      expect(adminMock.obtenerOrdenes).not.toHaveBeenCalled();

      jest.advanceTimersByTime(400);
      expect(adminMock.obtenerOrdenes).toHaveBeenCalledWith(expect.objectContaining({ q: 'ana', page: 1 }));
    } finally {
      jest.useRealTimers();
    }
  });

  it('debe descartar una respuesta que llega tarde', async () => {
    let resolverVieja: (v: any) => void = () => undefined;
    adminMock.obtenerOrdenes
      .mockImplementationOnce(() => new Promise(res => { resolverVieja = res; }))
      .mockResolvedValueOnce({ data: [], total: 0, page: 1, limit: 20 });

    const primera = component.cargarOrdenes();
    await component.cargarOrdenes();

    resolverVieja({ data: mockOrders, total: mockOrders.length, page: 1, limit: 20 });
    await primera;

    expect(component.ordenes()).toEqual([]);
    expect(component.total()).toBe(0);
  });

  it('debe cambiar estado de orden', async () => {
    await component.cambiarEstado(1, 'shipped');
    expect(adminMock.actualizarEstadoOrden).toHaveBeenCalledWith(1, 'shipped');
    expect(adminMock.obtenerOrdenes).toHaveBeenCalled();
  });

  it('debe setear error si falla cambiar estado', async () => {
    adminMock.actualizarEstadoOrden.mockRejectedValueOnce(new Error('fail'));
    await component.cambiarEstado(1, 'cancelled');
    expect(component.error()).toBe('fail');
  });

  it('statusColor debe retornar clase para estados conocidos', () => {
    expect(component.statusColor('paid')).toContain('green');
    expect(component.statusColor('cancelled')).toContain('red');
    expect(component.statusColor('unknown')).toContain('gray');
  });

  it('statusLabel debe retornar clave i18n legible', () => {
    expect(component.statusKey('paid')).toBe('admin.order.status.paid');
    expect(component.statusKey('unknown')).toBe('unknown');
  });

  it('transicionesDe debe excluir cancelar y reembolsar (se ofrecen desde el detalle)', () => {
    expect(component.transicionesDe('paid')).toEqual(['shipped']);
    expect(component.transicionesDe('draft')).toEqual(['confirmed']);
    expect(component.transicionesDe('delivered')).toEqual([]);
  });

  it('onEstadoSeleccionado debe rechazar transiciones inválidas', () => {
    const orden = mockOrders[0];
    component.onEstadoSeleccionado(orden, 'draft');
    expect(adminMock.actualizarEstadoOrden).not.toHaveBeenCalled();
  });

  it('onEstadoSeleccionado debe aplicar transiciones válidas', async () => {
    const orden = mockOrders[0];
    component.onEstadoSeleccionado(orden, 'shipped');
    await Promise.resolve();
    expect(adminMock.actualizarEstadoOrden).toHaveBeenCalledWith(1, 'shipped');
  });

  it('nombreCliente debe resolver contra el mapa y caer al ID', async () => {
    await component.cargarOrdenes();
    expect(component.nombreCliente(2)).toBe('Usuario #2');
    expect(component.nombreCliente(99)).toBe('Usuario #99');
  });

  it('abrir/cerrarConfirmacionReactivacion debe gestionar el modal de reactivación', () => {
    const ordenCancelada: AdminOrder = { ...mockOrders[0], id: 9, status: 'cancelled' };
    component.abrirConfirmacionReactivacion(ordenCancelada);
    expect(component.confirmarReactivacion()?.id).toBe(9);

    component.cerrarConfirmacionReactivacion();
    expect(component.confirmarReactivacion()).toBeNull();
  });

  it('confirmarReactivacionOrden debe llamar a reactivarOrden y cerrar el modal', async () => {
    adminMock.reactivarOrden.mockResolvedValue({ orderId: 9, status: 'paid', paymentStatus: 'completed' });
    const ordenCancelada: AdminOrder = { ...mockOrders[0], id: 9, status: 'cancelled' };
    component.abrirConfirmacionReactivacion(ordenCancelada);

    await component.confirmarReactivacionOrden();

    expect(adminMock.reactivarOrden).toHaveBeenCalledWith(9);
    expect(component.confirmarReactivacion()).toBeNull();
    expect(component.reactivando()).toBe(false);
  });

  it('confirmarReactivacionOrden debe mantener el modal si EnZona no confirma el pago', async () => {
    adminMock.reactivarOrden.mockRejectedValue(new Error('EnZona reporta el pago como "pending".'));
    const ordenCancelada: AdminOrder = { ...mockOrders[0], id: 9, status: 'cancelled' };
    component.abrirConfirmacionReactivacion(ordenCancelada);

    await component.confirmarReactivacionOrden();

    expect(component.reactivando()).toBe(false);
    expect(component.confirmarReactivacion()?.id).toBe(9);
  });

  it('confirmarReactivacionOrden debe abrir el override si el backend responde 409', async () => {
    const err: any = new Error('EnZona no confirma');
    err.status = 409;
    err.error = { message: 'QR sin status_code' };
    adminMock.reactivarOrden.mockRejectedValue(err);
    const ordenPending: AdminOrder = { ...mockOrders[0], id: 206, status: 'pending' };
    component.abrirConfirmacionReactivacion(ordenPending);

    await component.confirmarReactivacionOrden();

    expect(component.mostrarOverride()).toBe(true);
    expect(component.overrideError()).toBe('QR sin status_code');
    expect(component.confirmarReactivacion()?.id).toBe(206);
  });

  it('confirmarOverrideReactivacion debe forzar el pago y cerrar el modal', async () => {
    adminMock.reactivarOrden.mockResolvedValue({ orderId: 206, status: 'paid', paymentStatus: 'completed', overridden: true });
    const ordenPending: AdminOrder = { ...mockOrders[0], id: 206, status: 'pending' };
    component.abrirConfirmacionReactivacion(ordenPending);
    component.motivoOverride.set('Soporte EnZona');

    await component.confirmarOverrideReactivacion();

    expect(adminMock.reactivarOrden).toHaveBeenCalledWith(206, { force: true, reason: 'Soporte EnZona' });
    expect(component.confirmarReactivacion()).toBeNull();
    expect(component.mostrarOverride()).toBe(false);
  });
});
