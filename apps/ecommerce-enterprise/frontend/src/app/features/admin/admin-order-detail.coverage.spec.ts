import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { AdminOrderDetailComponent } from './admin-order-detail.component';
import { AdminService } from './admin.service';
import { TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';

describe('AdminOrderDetailComponent — cobertura de métodos', () => {
  let component: AdminOrderDetailComponent;
  let adminMock: Record<string, jest.Mock>;
  let toastr: ToastrService;
  let translate: jest.Mock;
  let route: any;

  const ordenBase = (overrides: Record<string, unknown> = {}) => ({
    id: 1,
    userId: 7,
    status: 'paid',
    subtotal: 100,
    discountAmount: 0,
    tax: 10,
    shippingCost: 5,
    total: 115,
    metodoPago: 'enzona_wallet',
    tipoEnvio: 'domicilio',
    items: [{ id: 1, productId: 10, nombre: 'Laptop', price: 50, quantity: 2 }],
    createdAt: '2026-11-01T10:00:00.000Z',
    ...overrides,
  });

  beforeEach(() => {
    adminMock = {
      obtenerOrdenPorId: jest.fn().mockResolvedValue(ordenBase()),
      obtenerProductosMapa: jest.fn().mockResolvedValue(new Map()),
      obtenerUsuariosMapa: jest.fn().mockResolvedValue(new Map()),
      obtenerPagoOrden: jest.fn().mockResolvedValue(null),
      obtenerHistorialOrden: jest.fn().mockResolvedValue([]),
      obtenerPuntosRecogidaTodos: jest.fn().mockResolvedValue([]),
      listarDocumentosOrden: jest.fn().mockResolvedValue([]),
      listarComprobantesOrden: jest.fn().mockResolvedValue([]),
      reintentarComprobante: jest.fn().mockResolvedValue({}),
      actualizarEstadoOrden: jest.fn().mockResolvedValue(undefined),
      descargarOrdenPdf: jest.fn().mockResolvedValue('<html></html>'),
      cancelarOrden: jest.fn().mockResolvedValue(undefined),
      reactivarOrden: jest.fn().mockResolvedValue({ status: 'paid' }),
      enviarOrden: jest.fn().mockResolvedValue(undefined),
      entregarOrden: jest.fn().mockResolvedValue(undefined),
      subirDocumentoOrden: jest.fn().mockResolvedValue(undefined),
      generarDocumentoOrden: jest.fn().mockResolvedValue(undefined),
      eliminarDocumentoOrden: jest.fn().mockResolvedValue(undefined),
      urlDescargaDocumento: jest.fn().mockReturnValue('https://docs/1/2'),
      reembolsarPago: jest.fn(),
      reembolsarPagoManual: jest.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminOrderDetailComponent,
        { provide: AdminService, useValue: adminMock },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => '1' } } },
        },
        {
          provide: TranslationService,
          useValue: { translate: jest.fn((clave: string) => clave) },
        },
      ],
    });

    component = TestBed.inject(AdminOrderDetailComponent);
    toastr = TestBed.inject(ToastrService);
    translate = TestBed.inject(TranslationService).translate as jest.Mock;
    route = TestBed.inject(ActivatedRoute);
    jest.spyOn(toastr, 'exito').mockImplementation(() => undefined);
    jest.spyOn(toastr, 'error').mockImplementation(() => undefined);
    jest.spyOn(AdminService, 'nombreUsuario').mockImplementation((u: any, id: number) => u?.nombre ?? `Usuario #${id}`);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('ngOnInit y cargarOrden', () => {
    it('carga la orden si el id de la ruta es numérico y no si es inválido', () => {
      const cargar = jest.spyOn(component, 'cargarOrden').mockResolvedValue(undefined);
      component.ngOnInit();
      expect(cargar).toHaveBeenCalledWith(1);

      route.snapshot = { paramMap: { get: () => 'abc' } };
      component.ngOnInit();
      expect(cargar).toHaveBeenCalledTimes(1);
    });

    it('carga orden, mapas, pago, historial, puntos, documentos e hidrata el envío', async () => {
      const dir = {
        nombreDestinatario: 'Ana Pérez',
        calle: 'Calle 1',
        numero: '12',
        entreCalles: '2 y 3',
        municipio: 'La Habana',
        provincia: 'La Habana',
        codigoPostal: '10400',
        pais: 'Cuba',
        telefono: '5555',
        carnetIdentidad: '99010112345',
      };
      adminMock.obtenerOrdenPorId.mockResolvedValueOnce(
        ordenBase({
          direccionEnvio: dir,
          notas: '  Entregar tras las 5  ',
          trackingNumber: 'GR-1',
          carrier: 'DHL',
          trackingUrl: 'https://track/1',
          shippingCost: 12.5,
        }),
      );
      adminMock.obtenerPagoOrden.mockResolvedValueOnce({ paymentId: 10, status: 'completed' });
      adminMock.obtenerHistorialOrden.mockResolvedValueOnce([{ id: 1 }]);
      adminMock.obtenerPuntosRecogidaTodos.mockResolvedValueOnce([{ id: 2 }]);
      adminMock.listarDocumentosOrden.mockResolvedValueOnce([{ id: 3 }]);

      await component.cargarOrden(1);

      expect(component.orden()?.id).toBe(1);
      expect(component.pago()).toEqual({ paymentId: 10, status: 'completed' });
      expect(component.historial()).toEqual([{ id: 1 }]);
      expect(component.puntosRecogida()).toEqual([{ id: 2 }]);
      expect(component.documentos()).toEqual([{ id: 3 }]);
      expect(component.direccionEnvio).toEqual({
        nombre: 'Ana Pérez',
        calle: 'Calle 1',
        numero: '12',
        entreCalles: '2 y 3',
        municipio: 'La Habana',
        ciudad: undefined,
        provincia: 'La Habana',
        codigoPostal: '10400',
        pais: 'Cuba',
        telefono: '5555',
        carnetIdentidad: '99010112345',
      });
      expect(component.notasEntrega).toBe('Entregar tras las 5');
      expect(component.tracking()).toBe('GR-1');
      expect(component.mensajeria()).toBe('DHL');
      expect(component.trackingUrl()).toBe('https://track/1');
      expect(component.costoEnvio()).toBe('12.5');
      expect(component.cargando()).toBe(false);
    });

    it('acepta alias en inglés, shippingAddress y notasEntrega', async () => {
      const rawOrden: any = ordenBase({
        direccionEnvio: undefined,
        shippingAddress: {
          recipientName: 'Bob',
          street: 'Main',
          streetNumber: '5',
          betweenStreets: 'A y B',
          municipality: 'M',
          city: 'C',
          province: 'P',
          postalCode: '100',
          country: 'CU',
          phone: '123',
          identityCard: 'ID',
        },
        notasEntrega: '  Nota  ',
        trackingNumber: null,
        carrier: null,
        trackingUrl: null,
        shippingCost: null,
      });
      adminMock.obtenerOrdenPorId.mockResolvedValueOnce(rawOrden);

      await component.cargarOrden(1);

      expect(component.direccionEnvio).toEqual({
        nombre: 'Bob',
        calle: 'Main',
        numero: '5',
        entreCalles: 'A y B',
        municipio: 'M',
        ciudad: 'C',
        provincia: 'P',
        codigoPostal: '100',
        pais: 'CU',
        telefono: '123',
        carnetIdentidad: 'ID',
      });
      expect(component.notasEntrega).toBe('Nota');
      expect(component.tracking()).toBe('');
      expect(component.costoEnvio()).toBe('');
    });

    it('usa deliveryNotes, alias español y deja null la dirección si no es objeto', async () => {
      adminMock.obtenerOrdenPorId.mockResolvedValueOnce(
        ordenBase({
          direccionEnvio: { nombre: 'N', calle: 'C', city: 'Ciu' },
          deliveryNotes: 'Nota EN',
        }),
      );
      await component.cargarOrden(1);
      expect(component.direccionEnvio).toMatchObject({ nombre: 'N', calle: 'C', ciudad: 'Ciu' });
      expect(component.notasEntrega).toBe('Nota EN');

      adminMock.obtenerOrdenPorId.mockResolvedValueOnce(
        ordenBase({ direccionEnvio: null, notas: 123 }),
      );
      await component.cargarOrden(1);
      expect(component.direccionEnvio).toBeNull();
      expect(component.notasEntrega).toBe('');
    });

    it('tolera fallos de los datos auxiliares y del fallback de error', async () => {
      adminMock.obtenerProductosMapa.mockRejectedValueOnce(new Error('p'));
      adminMock.obtenerUsuariosMapa.mockRejectedValueOnce(new Error('u'));
      adminMock.obtenerPagoOrden.mockRejectedValueOnce(new Error('pay'));
      adminMock.obtenerHistorialOrden.mockRejectedValueOnce(new Error('h'));
      adminMock.obtenerPuntosRecogidaTodos.mockRejectedValueOnce(new Error('pt'));
      adminMock.listarDocumentosOrden.mockRejectedValueOnce(new Error('doc'));
      adminMock.listarComprobantesOrden.mockRejectedValueOnce(new Error('comp'));

      await component.cargarOrden(1);

      expect(component.productos().size).toBe(0);
      expect(component.pago()).toBeNull();
      expect(component.historial()).toEqual([]);
      expect(component.puntosRecogida()).toEqual([]);
      expect(component.documentos()).toEqual([]);
      expect(component.comprobantes()).toEqual([]);

      adminMock.obtenerOrdenPorId.mockRejectedValueOnce(new Error('orden falló'));
      await component.cargarOrden(1);
      expect(component.error()).toBe('orden falló');
      expect(component.cargando()).toBe(false);

      adminMock.obtenerOrdenPorId.mockRejectedValueOnce({});
      await component.cargarOrden(1);
      expect(component.error()).toBe('admin.order.loadError');
    });
  });

  describe('helpers de presentación', () => {
    it('esRecogida y puntoRecogida', () => {
      component.orden.set(ordenBase({ tipoEnvio: 'domicilio' }) as any);
      expect(component.esRecogida()).toBe(false);
      expect(component.puntoRecogida()).toBeUndefined();

      component.orden.set(ordenBase({ tipoEnvio: 'recogida', puntoRecogidaId: 2 }) as any);
      component.puntosRecogida.set([{ id: 1 }, { id: 2 }] as any);
      expect(component.esRecogida()).toBe(true);
      expect(component.puntoRecogida()).toEqual({ id: 2 });

      component.orden.set(ordenBase({ tipoEnvio: 'recogida', puntoRecogidaId: 99 }) as any);
      expect(component.puntoRecogida()).toBeUndefined();
    });

    it('nombreCliente y emailCliente usan el mapa de clientes', () => {
      component.orden.set(null);
      expect(component.nombreCliente()).toBe('—');
      expect(component.emailCliente()).toBeNull();

      component.orden.set(ordenBase({ userId: 0 }) as any);
      expect(component.nombreCliente()).toBe('—');
      expect(component.emailCliente()).toBeNull();

      component.orden.set(ordenBase({ userId: 7 }) as any);
      expect(component.nombreCliente()).toBe('Usuario #7');
      expect(component.emailCliente()).toBeNull();

      component.clientes.set(new Map([[7, { id: 7, nombre: 'Ana', email: 'ana@test.cu' }]]));
      expect(component.nombreCliente()).toBe('Ana');
      expect(component.emailCliente()).toBe('ana@test.cu');
    });

    it('formatCiudadProvincia combina o devuelve guion', () => {
      expect(component.formatCiudadProvincia(undefined)).toBe('—');
      expect(component.formatCiudadProvincia({})).toBe('—');
      expect(component.formatCiudadProvincia({ municipio: 'Habana' })).toBe('Habana');
      expect(component.formatCiudadProvincia({ municipio: 'Habana', provincia: 'Mayabeque' })).toBe(
        'Habana, Mayabeque',
      );
    });

    it('items resuelve nombre directo, del mapa o fallback', () => {
      component.orden.set(null);
      expect(component.items()).toEqual([]);

      component.orden.set(
        ordenBase({
          items: [
            { id: 1, productId: 10, nombre: 'Directo', price: 5, quantity: 1 },
            { id: 2, productId: 11, nombre: '', price: 6, quantity: 2 },
            { id: 3, productId: 12, nombre: '', price: 7, quantity: 3 },
          ],
        }) as any,
      );
      component.productos.set(new Map([[11, { id: 11, nombre: 'Desde mapa' }]] as any));

      expect(component.items()).toEqual([
        { id: 1, nombre: 'Directo', price: 5, quantity: 1 },
        { id: 2, nombre: 'Desde mapa', price: 6, quantity: 2 },
        { id: 3, nombre: 'Producto #12', price: 7, quantity: 3 },
      ]);
    });

    it('statusColor, statusKey, responsableNombre y formatDate', () => {
      expect(component.statusColor('paid')).toBe('bg-green-100 text-green-700');
      expect(component.statusColor('raro')).toBe('bg-gray-100 text-gray-700');
      expect(component.statusKey('paid')).toBe('admin.order.status.paid');
      expect(component.statusKey('raro')).toBe('raro');

      expect(component.responsableNombre({ userName: 'Admin' } as any)).toBe('Admin');
      component.clientes.set(new Map([[5, { id: 5, nombre: 'Cliente 5' }]] as any));
      expect(component.responsableNombre({ userId: 5 } as any)).toBe('Cliente 5');
      expect(component.responsableNombre({} as any)).toBe('admin.order.systemActor');

      expect(component.formatDate(undefined)).toBe('—');
      expect(component.formatDate('2026-11-01T10:00:00.000Z')).not.toBe('—');
    });

    it('etiquetaTipoDocumento y formatearTamanio', () => {
      expect(component.etiquetaTipoDocumento('factura')).toBe('admin.order.documentType.factura');
      expect(component.formatearTamanio(Number.NaN)).toBe('0 B');
      expect(component.formatearTamanio(0)).toBe('0 B');
      expect(component.formatearTamanio(512)).toBe('512 B');
      expect(component.formatearTamanio(2048)).toBe('2 KB');
      expect(component.formatearTamanio(2 * 1024 * 1024)).toBe('2.0 MB');
    });
  });

  describe('transiciones de estado', () => {
    it('transicionesDisponibles filtra cancel/refund/shipped y estados desconocidos', () => {
      component.orden.set(null);
      expect(component.transicionesDisponibles()).toEqual([]);

      component.orden.set(ordenBase({ status: 'paid' }) as any);
      expect(component.transicionesDisponibles()).toEqual([]);

      component.orden.set(ordenBase({ status: 'confirmed' }) as any);
      expect(component.transicionesDisponibles()).toEqual(['paid']);

      component.orden.set(ordenBase({ status: 'desconocido' }) as any);
      expect(component.transicionesDisponibles()).toEqual([]);
    });

    it('estadoTerminal y puedeCancelar', () => {
      component.orden.set(ordenBase({ status: 'delivered' }) as any);
      expect(component.estadoTerminal()).toBe(false);
      expect(component.puedeCancelar()).toBe(false);

      component.orden.set(ordenBase({ status: 'cancelled' }) as any);
      expect(component.estadoTerminal()).toBe(true);
      component.orden.set(ordenBase({ status: 'paid' }) as any);
      expect(component.puedeCancelar()).toBe(true);
    });

    it('transicionesTexto traduce y une las transiciones', () => {
      component.orden.set(ordenBase({ status: 'confirmed' }) as any);
      expect(component.transicionesTexto()).toBe('admin.order.status.paid');
      component.orden.set(null);
      expect(component.transicionesTexto()).toBe('');
    });

    it('onEstadoSeleccionado ignora sin estado o igual, rechaza inválido y aplica válido', () => {
      const cambiar = jest.spyOn(component, 'cambiarEstado').mockResolvedValue(undefined);
      component.onEstadoSeleccionado('paid');
      expect(cambiar).not.toHaveBeenCalled();

      component.orden.set(ordenBase({ status: 'paid' }) as any);
      component.onEstadoSeleccionado('paid');
      expect(cambiar).not.toHaveBeenCalled();

      component.onEstadoSeleccionado('delivered');
      expect(toastr.error).toHaveBeenCalledWith('admin.order.transitionInvalid');

      component.onEstadoSeleccionado('shipped');
      expect(cambiar).toHaveBeenCalledWith(1, 'shipped');
    });

    it('cambiarEstado actualiza, recarga y gestiona errores', async () => {
      component.orden.set(ordenBase() as any);
      const cargar = jest.spyOn(component, 'cargarOrden').mockResolvedValue(undefined);

      await component.cambiarEstado(1, 'shipped');
      expect(adminMock.actualizarEstadoOrden).toHaveBeenCalledWith(1, 'shipped');
      expect(cargar).toHaveBeenCalledWith(1);
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.statusUpdated');
      expect(component.guardando()).toBe(false);

      adminMock.actualizarEstadoOrden.mockRejectedValueOnce(new Error('boom'));
      await component.cambiarEstado(1, 'shipped');
      expect(component.error()).toBe('boom');
      expect(toastr.error).toHaveBeenCalledWith('boom');

      adminMock.actualizarEstadoOrden.mockRejectedValueOnce({});
      await component.cambiarEstado(1, 'shipped');
      expect(component.error()).toBe('admin.order.statusError');
    });

    it('descargarRecibo genera el enlace de descarga y captura errores', async () => {
      component.orden.set(ordenBase() as any);
      const createObjectURL = jest.fn(() => 'blob:url');
      const revokeObjectURL = jest.fn();
      Object.assign(URL, { createObjectURL, revokeObjectURL });
      const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

      await component.descargarRecibo();
      expect(adminMock.descargarOrdenPdf).toHaveBeenCalledWith(1);
      expect(createObjectURL).toHaveBeenCalled();
      expect(click).toHaveBeenCalled();
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:url');
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.receiptDownloaded');
      expect(component.descargando()).toBe(false);

      adminMock.descargarOrdenPdf.mockRejectedValueOnce(new Error('pdf'));
      await component.descargarRecibo();
      expect(component.error()).toBe('pdf');

      adminMock.descargarOrdenPdf.mockRejectedValueOnce({});
      await component.descargarRecibo();
      expect(component.error()).toBe('admin.order.receiptError');
    });
  });

  describe('cancelación y reactivación', () => {
    it('abre/cierra la confirmación de cancelación y ejecuta la cancelación', async () => {
      component.cancelar();
      expect(component.confirmarCancelacion()).toBe(true);
      component.cerrarConfirmacion();
      expect(component.confirmarCancelacion()).toBe(false);

      component.orden.set(ordenBase() as any);
      component.confirmarCancelacion.set(true);
      const cargar = jest.spyOn(component, 'cargarOrden').mockResolvedValue(undefined);

      await component.confirmarCancelacionOrden();
      expect(adminMock.cancelarOrden).toHaveBeenCalledWith(1);
      expect(component.confirmarCancelacion()).toBe(false);
      expect(cargar).toHaveBeenCalledWith(1);
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.cancelSuccess');

      adminMock.cancelarOrden.mockRejectedValueOnce(new Error('no'));
      component.confirmarCancelacion.set(true);
      await component.confirmarCancelacionOrden();
      expect(component.error()).toBe('no');

      adminMock.cancelarOrden.mockRejectedValueOnce({});
      component.confirmarCancelacion.set(true);
      await component.confirmarCancelacionOrden();
      expect(component.error()).toBe('admin.order.cancelError');
    });

    it('puedeReactivar y apertura/cierre del modal de reactivación', () => {
      component.orden.set(ordenBase({ status: 'cancelled' }) as any);
      expect(component.puedeReactivar()).toBe(true);
      component.orden.set(ordenBase({ status: 'paid' }) as any);
      expect(component.puedeReactivar()).toBe(false);

      component.abrirConfirmacionReactivacion();
      expect(component.confirmarReactivacion()).toBe(true);
      expect(component.mostrarOverride()).toBe(false);

      component.reactivando.set(true);
      component.cerrarConfirmacionReactivacion();
      expect(component.confirmarReactivacion()).toBe(true);

      component.reactivando.set(false);
      component.cerrarConfirmacionReactivacion();
      expect(component.confirmarReactivacion()).toBe(false);
    });

    it('confirmarReactivacionOrden: éxito, 409 con/sin mensaje y error general', async () => {
      component.orden.set(ordenBase({ status: 'cancelled' }) as any);
      const cargar = jest.spyOn(component, 'cargarOrden').mockResolvedValue(undefined);

      component.reactivando.set(true);
      await component.confirmarReactivacionOrden();
      expect(adminMock.reactivarOrden).not.toHaveBeenCalled();
      component.reactivando.set(false);

      await component.confirmarReactivacionOrden();
      expect(adminMock.reactivarOrden).toHaveBeenCalledWith(1);
      expect(component.confirmarReactivacion()).toBe(false);
      expect(cargar).toHaveBeenCalledWith(1);
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.reactivateSuccess');

      adminMock.reactivarOrden.mockRejectedValueOnce({ status: 409, error: { message: 'verifica' } });
      await component.confirmarReactivacionOrden();
      expect(component.mostrarOverride()).toBe(true);
      expect(component.overrideError()).toBe('verifica');

      adminMock.reactivarOrden.mockRejectedValueOnce({ status: 409, message: 'msg' });
      await component.confirmarReactivacionOrden();
      expect(component.overrideError()).toBe('msg');

      adminMock.reactivarOrden.mockRejectedValueOnce({ status: 409 });
      await component.confirmarReactivacionOrden();
      expect(component.overrideError()).toBe('');

      adminMock.reactivarOrden.mockRejectedValueOnce({ error: { message: 'otro' } });
      await component.confirmarReactivacionOrden();
      expect(component.error()).toBe('otro');

      adminMock.reactivarOrden.mockRejectedValueOnce(new Error('err'));
      await component.confirmarReactivacionOrden();
      expect(component.error()).toBe('err');

      adminMock.reactivarOrden.mockRejectedValueOnce({});
      await component.confirmarReactivacionOrden();
      expect(component.error()).toBe('admin.order.reactivateError');
    });

    it('confirmarOverrideReactivacion: early return, éxito con y sin motivo y errores', async () => {
      component.orden.set(ordenBase({ status: 'cancelled' }) as any);
      const cargar = jest.spyOn(component, 'cargarOrden').mockResolvedValue(undefined);

      component.reactivando.set(true);
      await component.confirmarOverrideReactivacion();
      expect(adminMock.reactivarOrden).not.toHaveBeenCalled();
      component.reactivando.set(false);

      component.motivoOverride.set('  ');
      await component.confirmarOverrideReactivacion();
      expect(adminMock.reactivarOrden).toHaveBeenLastCalledWith(1, { force: true, reason: undefined });
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.reactivateSuccessOverride');

      component.motivoOverride.set('soporte confirmó');
      await component.confirmarOverrideReactivacion();
      expect(adminMock.reactivarOrden).toHaveBeenLastCalledWith(1, {
        force: true,
        reason: 'soporte confirmó',
      });

      adminMock.reactivarOrden.mockRejectedValueOnce({ error: { message: 'm1' } });
      await component.confirmarOverrideReactivacion();
      expect(component.error()).toBe('m1');

      adminMock.reactivarOrden.mockRejectedValueOnce(new Error('m2'));
      await component.confirmarOverrideReactivacion();
      expect(component.error()).toBe('m2');

      adminMock.reactivarOrden.mockRejectedValueOnce({});
      await component.confirmarOverrideReactivacion();
      expect(component.error()).toBe('admin.order.reactivateError');
      expect(cargar).toHaveBeenCalled();
    });
  });

  describe('logística y envío', () => {
    it('puedeEnviar, puedeEntregar y tieneLogistica', () => {
      component.orden.set(null);
      expect(component.puedeEnviar()).toBe(false);
      expect(component.puedeEntregar()).toBe(false);
      expect(component.tieneLogistica()).toBe(false);

      component.orden.set(ordenBase({ status: 'confirmed' }) as any);
      expect(component.puedeEnviar()).toBe(true);
      expect(component.puedeEntregar()).toBe(false);

      component.orden.set(ordenBase({ status: 'shipped', trackingNumber: 'X' }) as any);
      expect(component.puedeEnviar()).toBe(false);
      expect(component.puedeEntregar()).toBe(true);
      expect(component.tieneLogistica()).toBe(true);

      component.orden.set(ordenBase({ status: 'paid', carrier: 'DHL' }) as any);
      expect(component.tieneLogistica()).toBe(true);
      component.orden.set(ordenBase({ status: 'paid', shippedAt: '2026-01-01' }) as any);
      expect(component.tieneLogistica()).toBe(true);
      component.orden.set(ordenBase({ status: 'paid', deliveredAt: '2026-01-01' }) as any);
      expect(component.tieneLogistica()).toBe(true);
      component.orden.set(ordenBase({ status: 'paid' }) as any);
      expect(component.tieneLogistica()).toBe(false);
    });

    it('enviar manda campos recortados y costo válido, limpia el formulario y recarga', async () => {
      component.orden.set(ordenBase() as any);
      const cargar = jest.spyOn(component, 'cargarOrden').mockResolvedValue(undefined);
      component.tracking.set('  GR-1  ');
      component.mensajeria.set('  DHL ');
      component.trackingUrl.set(' https://t/1 ');
      component.costoEnvio.set(' 25 ');

      await component.enviar();

      expect(adminMock.enviarOrden).toHaveBeenCalledWith(1, {
        trackingNumber: 'GR-1',
        carrier: 'DHL',
        trackingUrl: 'https://t/1',
        shippingCost: 25,
      });
      expect(component.tracking()).toBe('');
      expect(component.costoEnvio()).toBe('');
      expect(cargar).toHaveBeenCalledWith(1);
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.shipSuccess');
      expect(component.enviando()).toBe(false);
    });

    it('enviar normaliza costo vacío, no numérico o negativo a undefined y captura errores', async () => {
      component.orden.set(ordenBase() as any);
      jest.spyOn(component, 'cargarOrden').mockResolvedValue(undefined);

      for (const costo of ['', 'abc', '-1']) {
        component.costoEnvio.set(costo);
        component.tracking.set('');
        component.mensajeria.set(' ');
        component.trackingUrl.set('');
        await component.enviar();
        expect(adminMock.enviarOrden).toHaveBeenLastCalledWith(1, {
          trackingNumber: undefined,
          carrier: undefined,
          trackingUrl: undefined,
          shippingCost: undefined,
        });
      }

      adminMock.enviarOrden.mockRejectedValueOnce(new Error('envío'));
      await component.enviar();
      expect(component.error()).toBe('envío');
      expect(toastr.error).toHaveBeenCalledWith('envío');

      adminMock.enviarOrden.mockRejectedValueOnce({});
      await component.enviar();
      expect(component.error()).toBe('admin.order.shipError');
      expect(component.enviando()).toBe(false);
    });

    it('entregar marca la orden y captura errores', async () => {
      component.orden.set(ordenBase() as any);
      const cargar = jest.spyOn(component, 'cargarOrden').mockResolvedValue(undefined);

      await component.entregar();
      expect(adminMock.entregarOrden).toHaveBeenCalledWith(1);
      expect(cargar).toHaveBeenCalledWith(1);
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.deliverSuccess');

      adminMock.entregarOrden.mockRejectedValueOnce(new Error('e'));
      await component.entregar();
      expect(component.error()).toBe('e');

      adminMock.entregarOrden.mockRejectedValueOnce({});
      await component.entregar();
      expect(component.error()).toBe('admin.order.deliverError');
      expect(component.entregando()).toBe(false);
    });
  });

  describe('documentos', () => {
    it('onArchivoSeleccionado lee el archivo o null', () => {
      const archivo = { name: 'f.pdf', size: 100 } as any;
      component.onArchivoSeleccionado({ target: { files: [archivo] } } as any);
      expect(component.archivoSeleccionado()).toBe(archivo);

      component.onArchivoSeleccionado({ target: { files: [] } } as any);
      expect(component.archivoSeleccionado()).toBeNull();
    });

    it('subirDocumento valida archivo/orden/tamaño y sube correctamente', async () => {
      const archivo = { name: 'f.pdf', size: 1000 } as any;
      component.archivoSeleccionado.set(archivo);
      component.orden.set(null);
      await component.subirDocumento();
      expect(adminMock.subirDocumentoOrden).not.toHaveBeenCalled();

      component.orden.set(ordenBase() as any);
      component.archivoSeleccionado.set(null);
      await component.subirDocumento();
      expect(adminMock.subirDocumentoOrden).not.toHaveBeenCalled();

      component.archivoSeleccionado.set({ size: 6 * 1024 * 1024 } as any);
      await component.subirDocumento();
      expect(toastr.error).toHaveBeenCalledWith('admin.order.documentTooLarge');

      const cargarDocs = jest.spyOn(component, 'cargarDocumentos').mockResolvedValue(undefined);
      component.archivoSeleccionado.set(archivo);
      component.tipoDocumento.set('factura');
      await component.subirDocumento();
      expect(adminMock.subirDocumentoOrden).toHaveBeenCalledWith(1, 'factura', archivo);
      expect(cargarDocs).toHaveBeenCalledWith(1);
      expect(component.archivoSeleccionado()).toBeNull();
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.documentUploaded');

      component.archivoSeleccionado.set(archivo);
      adminMock.subirDocumentoOrden.mockRejectedValueOnce({ error: { message: 'sub' } });
      await component.subirDocumento();
      expect(toastr.error).toHaveBeenCalledWith('sub');

      component.archivoSeleccionado.set(archivo);
      adminMock.subirDocumentoOrden.mockRejectedValueOnce(new Error('m'));
      await component.subirDocumento();
      expect(toastr.error).toHaveBeenCalledWith('m');

      component.archivoSeleccionado.set(archivo);
      adminMock.subirDocumentoOrden.mockRejectedValueOnce({});
      await component.subirDocumento();
      expect(toastr.error).toHaveBeenCalledWith('admin.order.documentUploadError');
      expect(component.subiendoDocumento()).toBe(false);
    });

    it('generarDocumento valida orden/tipo y gestiona éxito y errores', async () => {
      component.tipoDocumento.set('factura');
      component.orden.set(null);
      await component.generarDocumento();
      expect(adminMock.generarDocumentoOrden).not.toHaveBeenCalled();

      component.orden.set(ordenBase() as any);
      component.tipoDocumento.set('otro');
      await component.generarDocumento();
      expect(adminMock.generarDocumentoOrden).not.toHaveBeenCalled();

      const cargarDocs = jest.spyOn(component, 'cargarDocumentos').mockResolvedValue(undefined);
      component.tipoDocumento.set('factura');
      await component.generarDocumento();
      expect(adminMock.generarDocumentoOrden).toHaveBeenCalledWith(1, 'factura');
      expect(cargarDocs).toHaveBeenCalledWith(1);

      adminMock.generarDocumentoOrden.mockRejectedValueOnce({ error: { message: 'g1' } });
      await component.generarDocumento();
      expect(toastr.error).toHaveBeenCalledWith('g1');

      adminMock.generarDocumentoOrden.mockRejectedValueOnce(new Error('g2'));
      await component.generarDocumento();
      expect(toastr.error).toHaveBeenCalledWith('g2');

      adminMock.generarDocumentoOrden.mockRejectedValueOnce({});
      await component.generarDocumento();
      expect(toastr.error).toHaveBeenCalledWith('admin.order.documentGenerateError');
      expect(component.generandoDocumento()).toBe(false);
    });

    it('eliminarDocumento, cargarDocumentos y urlDescarga', async () => {
      const doc: any = { id: 'd1', orderId: 1 };
      component.orden.set(null);
      await component.eliminarDocumento(doc);
      expect(adminMock.eliminarDocumentoOrden).not.toHaveBeenCalled();

      component.orden.set(ordenBase() as any);
      const cargarDocs = jest.spyOn(component, 'cargarDocumentos').mockResolvedValue(undefined);
      await component.eliminarDocumento(doc);
      expect(adminMock.eliminarDocumentoOrden).toHaveBeenCalledWith(1, 'd1');
      expect(cargarDocs).toHaveBeenCalledWith(1);
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.documentDeleted');

      adminMock.eliminarDocumentoOrden.mockRejectedValueOnce({ error: { message: 'd1' } });
      await component.eliminarDocumento(doc);
      expect(toastr.error).toHaveBeenCalledWith('d1');

      adminMock.eliminarDocumentoOrden.mockRejectedValueOnce(new Error('d2'));
      await component.eliminarDocumento(doc);
      expect(toastr.error).toHaveBeenCalledWith('d2');

      adminMock.eliminarDocumentoOrden.mockRejectedValueOnce({});
      await component.eliminarDocumento(doc);
      expect(toastr.error).toHaveBeenCalledWith('admin.order.documentDeleteError');
      expect(component.eliminandoDocumento()).toBeNull();

      cargarDocs.mockRestore();
      adminMock.listarDocumentosOrden.mockResolvedValueOnce([{ id: 'x' }]);
      await component.cargarDocumentos(1);
      expect(component.documentos()).toEqual([{ id: 'x' }]);

      adminMock.listarDocumentosOrden.mockRejectedValueOnce(new Error('no'));
      await component.cargarDocumentos(1);
      expect(component.documentos()).toEqual([]);

      expect(component.urlDescarga(doc)).toBe('https://docs/1/2');
      expect(adminMock.urlDescargaDocumento).toHaveBeenCalledWith(1, 'd1');
    });
  });

  describe('reembolsos — UI y llamadas', () => {
    it('reembolsoNoDisponible y apertura/cierre de modales', () => {
      component.pago.set(null);
      expect(component.reembolsoNoDisponible()).toBe(false);

      component.pago.set({ status: 'failed', method: 'transfermovil' } as any);
      expect(component.reembolsoNoDisponible()).toBe(false);

      component.pago.set({ status: 'completed', method: '' } as any);
      expect(component.reembolsoNoDisponible()).toBe(false);

      component.pago.set({ status: 'completed', method: 'enzona_qr' } as any);
      expect(component.reembolsoNoDisponible()).toBe(false);

      component.pago.set({ status: 'completed', method: 'Transfermovil' } as any);
      expect(component.reembolsoNoDisponible()).toBe(true);

      component.pedirReembolso();
      expect(component.confirmarReembolso()).toBe(true);
      component.cerrarConfirmacionReembolso();
      expect(component.confirmarReembolso()).toBe(false);

      component.referenciaManual.set('x');
      component.motivoManual.set('y');
      component.abrirReembolsoManual();
      expect(component.confirmarReembolsoManual()).toBe(true);
      expect(component.referenciaManual()).toBe('');
      expect(component.motivoManual()).toBe('');
      component.cerrarReembolsoManual();
      expect(component.confirmarReembolsoManual()).toBe(false);
    });

    it('confirmarReembolsoManualPago gestiona éxito, error de refunded y excepciones', async () => {
      component.pago.set(null);
      component.confirmarReembolsoManual.set(true);
      await component.confirmarReembolsoManualPago();
      expect(component.confirmarReembolsoManual()).toBe(false);
      expect(toastr.error).toHaveBeenCalledWith('admin.order.refundNoPayment');

      component.pago.set({ paymentId: 10, orderId: 1, amount: 250, currency: 'CUP', method: 'transfermovil' } as any);
      component.referenciaManual.set('   ');
      await component.confirmarReembolsoManualPago();
      expect(toastr.error).toHaveBeenCalledWith('admin.order.refundManualReferenceRequired');

      const cargar = jest.spyOn(component, 'cargarOrden').mockResolvedValue(undefined);
      component.referenciaManual.set('REF-1');
      component.motivoManual.set('   ');
      adminMock.reembolsarPagoManual.mockResolvedValueOnce({ refunded: true });
      await component.confirmarReembolsoManualPago();
      expect(adminMock.reembolsarPagoManual).toHaveBeenCalledWith(10, 'REF-1', undefined);
      expect(cargar).toHaveBeenCalledWith(1);
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.refundManualSuccessDetail');

      component.motivoManual.set(' motivo ');
      adminMock.reembolsarPagoManual.mockResolvedValueOnce({ refunded: false });
      await component.confirmarReembolsoManualPago();
      expect(adminMock.reembolsarPagoManual).toHaveBeenLastCalledWith(10, 'REF-1', 'motivo');
      expect(component.error()).toBe('admin.order.refundError');

      adminMock.reembolsarPagoManual.mockRejectedValueOnce(new Error('manual fail'));
      await component.confirmarReembolsoManualPago();
      expect(component.error()).toBe('manual fail');

      adminMock.reembolsarPagoManual.mockRejectedValueOnce({});
      await component.confirmarReembolsoManualPago();
      expect(component.error()).toBe('admin.order.refundError');
      expect(component.reembolsandoManual()).toBe(false);
    });

    it('confirmarReembolsoPago gestiona éxito y excepciones sin mensaje', async () => {
      component.pago.set({ paymentId: 10, orderId: 1, amount: 250, currency: 'CUP', method: 'enzona_qr' } as any);
      const cargar = jest.spyOn(component, 'cargarOrden').mockResolvedValue(undefined);
      adminMock.reembolsarPago.mockResolvedValueOnce({ refunded: true });

      await component.confirmarReembolsoPago();
      expect(adminMock.reembolsarPago).toHaveBeenCalledWith(10);
      expect(cargar).toHaveBeenCalledWith(1);
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.refundSuccessDetail');

      adminMock.reembolsarPago.mockRejectedValueOnce({});
      await component.confirmarReembolsoPago();
      expect(component.error()).toBe('admin.order.refundError');
      expect(component.reembolsando()).toBe(false);
    });
  });

  describe('comprobantes contables', () => {
    const base = {
      id: 7, orderId: 1, paymentId: 10, tipo: 'cobro', estado: 'error',
      monto: 100, moneda: 'CUP', odooModel: null, odooId: null, odooRef: null,
      intentos: 2, ultimoError: 'Odoo caído', createdAt: '', updatedAt: '',
    };

    it('mapea la clase CSS de cada estado', () => {
      expect(component.estadoContableClase('sincronizado')).toContain('emerald');
      expect(component.estadoContableClase('pendiente')).toContain('amber');
      expect(component.estadoContableClase('error')).toContain('orange');
      expect(component.estadoContableClase('fallido')).toContain('red');
    });

    it('cargarComprobantes tolera fallos', async () => {
      adminMock.listarComprobantesOrden.mockRejectedValueOnce(new Error('x'));
      await component.cargarComprobantes(1);
      expect(component.comprobantes()).toEqual([]);
    });

    it('reintentarComprobante avisa en éxito y en error', async () => {
      adminMock.listarComprobantesOrden.mockResolvedValueOnce([{ ...base, estado: 'sincronizado' }]);
      await component.reintentarComprobante(base as any);
      expect(toastr.exito).toHaveBeenCalledWith('admin.order.accountingRetried');
      expect(component.comprobantes()[0].estado).toBe('sincronizado');
      expect(component.reintentandoComprobante()).toBeNull();

      adminMock.reintentarComprobante.mockRejectedValueOnce(new Error('Odoo caído'));
      await component.reintentarComprobante(base as any);
      expect(toastr.error).toHaveBeenCalledWith('Odoo caído');
      expect(component.reintentandoComprobante()).toBeNull();
    });
  });
});
