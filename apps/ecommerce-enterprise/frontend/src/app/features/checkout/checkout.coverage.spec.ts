import { TestBed } from '@angular/core/testing';
import { CheckoutComponent } from './checkout.component';
import { CartService, ICupon } from '../../core/services/cart.service';
import { OrderService } from '../../core/services/order.service';
import { PaymentService } from '../../core/services/payment.service';
import { ProductService } from '../../core/services/product.service';
import { ShippingService } from '../../core/services/shipping.service';
import { ToastrService } from '../../core/services/toastr.service';
import { SeoService } from '../../core/services/seo.service';
import { CheckoutQrService } from './checkout-qr.service';
import { IItemCarrito, IProducto, IOrden } from '../../core/interfaces';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { OdooHttpService } from '../../core/services/odoo-http.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { ExchangeRateService } from '../../core/services/exchange-rate.service';
import { TranslationService } from '../../core/i18n';

describe('CheckoutComponent — cobertura de métodos', () => {
  let component: CheckoutComponent;
  let cartMock: any;
  let orderMock: any;
  let paymentMock: any;
  let productMock: any;
  let shippingMock: any;
  let toastrMock: any;
  let qrMock: any;
  let routerMock: any;
  let routeMock: any;
  let odooHttpMock: any;
  let exchangeMock: any;

  const producto: IProducto = {
    id: 1,
    nombre: 'Café',
    descripcion: 'Desc',
    precio: 100,
    stock: 10,
  } as IProducto;
  const item: IItemCarrito = { producto, cantidad: 2 };

  const completarFormulario = () => {
    component.envioForm.patchValue({
      nombreDestinatario: 'Juan Pérez',
      carnetIdentidad: '90010101234',
      telefono: '+53 5 555 1234',
      calle: 'Calle <b>Test</b>',
      numero: ' 12 ',
      entreCalles: 'A y B',
      municipio: 'Centro',
      provincia: 'La Habana',
      codigoPostal: '10100',
      notas: '<p>Nota</p>',
    });
  };

  beforeEach(() => {
    cartMock = {
      items: signal([item]),
      total: signal(200),
      ahorro: signal(0),
      totalConDescuento: signal(200),
      totalEnMoneda: signal(200),
      ahorroEnMoneda: signal(0),
      costoEnvio: signal(0),
      costoEnvioEnMoneda: signal(0),
      totalFinal: signal(200),
      totalFinalEnMoneda: signal(200),
      cantidadTotal: signal(2),
      vacio: signal(false),
      monedaSeleccionada: signal('CUP' as const),
      cuponAplicado: signal<ICupon | null>(null),
      errorCupon: signal<string | null>(null),
      wishlist: signal([]),
      procesando: signal(false),
      agregar: jest.fn(),
      eliminar: jest.fn(),
      cambiarCantidad: jest.fn(),
      vaciar: jest.fn(),
      aplicarCupon: jest.fn().mockResolvedValue(undefined),
      removerCupon: jest.fn(),
      cambiarMoneda: jest.fn(),
      precioEnMoneda: jest.fn((v: number) => v),
      setCobrarEnvio: jest.fn(),
      cotizarEnvio: jest.fn().mockResolvedValue(undefined),
      metodosEnvio: signal<string[]>([]),
      zonaEnvio: signal<string | null>(null),
      enWishlist: jest.fn().mockReturnValue(false),
      toggleWishlist: jest.fn(),
      stockBajo: jest.fn().mockReturnValue(false),
    };
    orderMock = {
      crearOrden: jest.fn().mockResolvedValue({
        id: 1,
        items: [],
        total: 200,
        status: 'draft',
        createdAt: new Date().toISOString(),
      }),
      cargarOrdenes: jest.fn().mockResolvedValue(undefined),
      obtenerOrden: jest.fn(),
      getOrdenes: jest.fn(),
      cancelarOrden: jest.fn(),
      obtenerPuntosRecogida: jest.fn().mockResolvedValue([]),
      ordenes: signal<IOrden[]>([]),
      cargando: signal(false),
      error: signal<string | null>(null),
    };
    paymentMock = {
      crearPago: jest.fn().mockResolvedValue({
        paymentId: 10,
        enzonaTransactionId: 'tx-1',
        redirectUrl: null,
        qrCode: null,
        status: 'pending',
      }),
      completarPagoMock: jest.fn().mockResolvedValue({ success: true, message: 'OK' }),
      obtenerStatus: jest.fn().mockResolvedValue({ message: 'Mock mode', mock: false }),
      obtenerPagoPorOrden: jest.fn(),
    };
    productMock = {
      productos: signal([producto]),
      cargarProductos: jest.fn(),
    };
    shippingMock = {
      cotizar: jest.fn().mockResolvedValue(null),
      obtenerLocalidades: jest.fn().mockResolvedValue([]),
    };
    toastrMock = {
      exito: jest.fn(),
      error: jest.fn(),
      advertencia: jest.fn(),
      info: jest.fn(),
      remover: jest.fn(),
      limpiar: jest.fn(),
    };
    qrMock = {
      mostrandoQR: signal(false),
      qrCompletado: signal(false),
      qrExpirado: signal(false),
      qrCodeData: signal<string | null>(null),
      qrSegundosRestantes: signal(300),
      qrTimeLeft: signal('5:00'),
      iniciarFlujoQR: jest.fn(),
      detenerTodoQR: jest.fn(),
      cancelarFlujoQR: jest.fn(),
      regenerarQR: jest.fn().mockResolvedValue(undefined),
      verificarEstadoActual: jest.fn().mockResolvedValue(false),
    };
    routerMock = { navigate: jest.fn() };
    routeMock = { snapshot: { queryParamMap: { get: jest.fn().mockReturnValue(null) } } };
    odooHttpMock = { get: jest.fn(), post: jest.fn().mockReturnValue(of(null)) };
    exchangeMock = { convertirSync: jest.fn((m: number) => m) };

    TestBed.configureTestingModule({
      providers: [
        CheckoutComponent,
        { provide: CartService, useValue: cartMock },
        { provide: OrderService, useValue: orderMock },
        { provide: PaymentService, useValue: paymentMock },
        { provide: ProductService, useValue: productMock },
        { provide: ShippingService, useValue: shippingMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: SeoService, useValue: { set: jest.fn() } },
        { provide: CheckoutQrService, useValue: qrMock },
        { provide: Router, useValue: routerMock },
        { provide: ActivatedRoute, useValue: routeMock },
        { provide: ExchangeRateService, useValue: exchangeMock },
        { provide: OdooHttpService, useValue: odooHttpMock },
        { provide: AnalyticsService, useValue: { registrar: jest.fn() } },
        {
          provide: TranslationService,
          useValue: {
            translate: jest.fn((k: string) => k),
          },
        },
        FormBuilder,
      ],
    });

    component = TestBed.inject(CheckoutComponent);
    window.sessionStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    window.sessionStorage.clear();
  });

  describe('constructor, ngOnInit y precarga por duplicado', () => {
    it('consume el estado mock del servicio de pagos', async () => {
      paymentMock.obtenerStatus.mockResolvedValueOnce({ mock: true });
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          CheckoutComponent,
          { provide: CartService, useValue: cartMock },
          { provide: OrderService, useValue: orderMock },
          { provide: PaymentService, useValue: paymentMock },
          { provide: ProductService, useValue: productMock },
          { provide: ShippingService, useValue: shippingMock },
          { provide: ToastrService, useValue: toastrMock },
          { provide: SeoService, useValue: { set: jest.fn() } },
          { provide: CheckoutQrService, useValue: qrMock },
          { provide: Router, useValue: routerMock },
          { provide: ActivatedRoute, useValue: routeMock },
          { provide: ExchangeRateService, useValue: exchangeMock },
          { provide: OdooHttpService, useValue: odooHttpMock },
          { provide: AnalyticsService, useValue: { registrar: jest.fn() } },
          { provide: TranslationService, useValue: { translate: jest.fn((k: string) => k) } },
          FormBuilder,
        ],
      });
      const nuevo = TestBed.inject(CheckoutComponent);
      await Promise.resolve();
      expect(nuevo.esMock()).toBe(true);
      expect(cartMock.setCobrarEnvio).toHaveBeenCalledWith(true);
    });

    it('ignora duplicar inválido y carga una orden con moneda válida y datos completos', async () => {
      routeMock.snapshot.queryParamMap.get.mockReturnValueOnce('abc');
      await component.ngOnInit();
      expect(orderMock.obtenerOrden).not.toHaveBeenCalled();

      routeMock.snapshot.queryParamMap.get.mockReturnValueOnce('0');
      await component.ngOnInit();
      expect(orderMock.obtenerOrden).not.toHaveBeenCalled();

      routeMock.snapshot.queryParamMap.get.mockReturnValueOnce('-5');
      await component.ngOnInit();
      expect(orderMock.obtenerOrden).not.toHaveBeenCalled();

      orderMock.obtenerOrden.mockResolvedValueOnce({
        id: 77,
        currency: 'MLC',
        items: [
          { productId: 1, nombre: 'Café', quantity: 2, price: 100 },
          { productId: 2, productName: 'Pan', quantity: 1, price: 50 },
          { productId: 3, quantity: 1, price: 10 },
        ],
        direccionEnvio: null,
        notas: undefined,
        tipoEnvio: 'domicilio',
        metodoPago: 'metodo-desconocido',
      });
      routeMock.snapshot.queryParamMap.get.mockReturnValueOnce('77');

      await component.ngOnInit();

      expect(exchangeMock.convertirSync).toHaveBeenCalledWith(100, 'MLC', 'CUP');
      expect(cartMock.agregar).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Café' }), 2);
      expect(cartMock.agregar).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Pan' }), 1);
      expect(cartMock.agregar).toHaveBeenCalledWith(
        expect.objectContaining({ nombre: 'Producto #3' }),
        1,
      );
      expect(cartMock.cambiarMoneda).toHaveBeenCalledWith('MLC');
      expect(component.metodoPago()).toBe('enzona_wallet');
      expect(component.pasoActual()).toBe('envio');
      expect(routerMock.navigate).toHaveBeenCalled();
    });

    it('usa CUP si la moneda guardada no es válida y precarga dirección, notas y pago', async () => {
      orderMock.obtenerOrden.mockResolvedValueOnce({
        id: 78,
        currency: 'EUR',
        items: [{ productId: 1, nombre: '', productName: '', quantity: 1, price: 100 }],
        direccionEnvio: {
          nombreDestinatario: 'Ana',
          carnetIdentidad: '90010101234',
          telefono: '+53 5 555 1234',
          calle: 'Calle',
          numero: '1',
          entreCalles: '',
          municipio: 'Centro',
          provincia: 'La Habana',
          codigoPostal: '',
        },
        notas: 'nota',
        tipoEnvio: 'recogida',
        metodoPago: 'transfermovil',
        puntoRecogidaId: 2,
      });
      orderMock.obtenerPuntosRecogida.mockResolvedValueOnce([{ id: 2, nombre: 'Punto' }]);
      routeMock.snapshot.queryParamMap.get.mockReturnValueOnce('78');

      await component.ngOnInit();

      expect(cartMock.cambiarMoneda).toHaveBeenCalledWith('CUP');
      expect(cartMock.agregar).toHaveBeenCalledWith(
        expect.objectContaining({ nombre: 'Producto #1' }),
        1,
      );
      expect(component.envioForm.get('notas')?.value).toBe('nota');
      expect(component.metodoPago()).toBe('transfermovil');
      expect(component.tipoEnvio()).toBe('recogida');
      expect(component.puntoRecogidaSeleccionadoId()).toBe(2);
      expect(component.pasoActual()).toBe('pago');
      expect(toastrMock.info).toHaveBeenCalledWith('checkout.duplicateLoaded');
    });

    it('no preselecciona punto inexistente, tolera error de puntos y de obtenerOrden', async () => {
      orderMock.obtenerOrden.mockResolvedValueOnce({
        id: 79,
        currency: 'CUP',
        items: [{ productId: 1, nombre: 'X', quantity: 1, price: 1 }],
        direccionEnvio: {
          calle: 'C',
          numero: '1',
          municipio: 'M',
          provincia: 'P',
        },
        tipoEnvio: 'recogida',
        metodoPago: 'enzona_wallet',
        puntoRecogidaId: 99,
      });
      orderMock.obtenerPuntosRecogida.mockResolvedValueOnce([{ id: 2, nombre: 'Punto' }]);
      routeMock.snapshot.queryParamMap.get.mockReturnValueOnce('79');

      await component.ngOnInit();
      expect(component.puntoRecogidaSeleccionadoId()).toBeNull();

      orderMock.obtenerOrden.mockRejectedValueOnce(new Error('falló'));
      routeMock.snapshot.queryParamMap.get.mockReturnValueOnce('80');
      await component.ngOnInit();
      expect(toastrMock.error).toHaveBeenCalledWith('checkout.duplicateError');
      expect(routerMock.navigate).toHaveBeenCalled();
    });
  });

  describe('cotización, localidades y puntos de recogida', () => {
    it('cotizarEnvio usa provincia y municipio del formulario', () => {
      completarFormulario();
      (component as any).cotizarEnvio();
      expect(cartMock.cotizarEnvio).toHaveBeenCalledWith('La Habana', 200, 'Centro');

      component.envioForm.patchValue({ provincia: null, municipio: null });
      (component as any).cotizarEnvio();
      expect(cartMock.cotizarEnvio).toHaveBeenLastCalledWith('', 200, '');
    });

    it('cargarLocalidades limpia provincia vacía, carga pueblos y corrige municipio inválido', async () => {
      const privado = component as any;
      component.envioForm.patchValue({ provincia: '   ', municipio: 'Centro' }, { emitEvent: false });
      await privado.cargarLocalidades();
      expect(shippingMock.obtenerLocalidades).not.toHaveBeenCalled();
      expect(component.localidadesProvincia()).toEqual([]);

      shippingMock.obtenerLocalidades.mockResolvedValueOnce([
        { nombre: 'Playa', tarifa: 10 },
        { nombre: 'Centro', tarifa: 5 },
      ]);
      component.envioForm.patchValue(
        { provincia: 'La Habana', municipio: 'Centro' },
        { emitEvent: false },
      );
      await privado.cargarLocalidades();
      expect(component.localidadesProvincia()).toHaveLength(2);
      expect(component.envioForm.get('municipio')?.value).toBe('Centro');
      expect(component.cargandoLocalidades()).toBe(false);

      shippingMock.obtenerLocalidades.mockResolvedValueOnce([{ nombre: 'Playa', tarifa: 10 }]);
      component.envioForm.patchValue(
        { provincia: 'La Habana', municipio: 'Otro' },
        { emitEvent: false },
      );
      await privado.cargarLocalidades();
      expect(component.envioForm.get('municipio')?.value).toBe('');

      shippingMock.obtenerLocalidades.mockResolvedValueOnce([]);
      component.envioForm.patchValue(
        { provincia: 'Isla', municipio: 'Libre' },
        { emitEvent: false },
      );
      await privado.cargarLocalidades();
      expect(component.envioForm.get('municipio')?.value).toBe('Libre');
    });

    it('cargarLocalidades descarta respuestas obsoletas de otra provincia', async () => {
      const privado = component as any;
      let resolverPrimera: (v: any) => void = () => undefined;
      shippingMock.obtenerLocalidades
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolverPrimera = resolve;
            }),
        )
        .mockResolvedValueOnce([{ nombre: 'Nueva', tarifa: 1 }]);
      component.envioForm.patchValue({ provincia: 'P1' }, { emitEvent: false });
      const primera = privado.cargarLocalidades();
      component.envioForm.patchValue({ provincia: 'P2', municipio: 'Nueva' }, { emitEvent: false });
      const segunda = privado.cargarLocalidades();
      resolverPrimera([{ nombre: 'Vieja', tarifa: 1 }]);
      await Promise.all([primera, segunda]);
      expect(component.localidadesProvincia().map((l: any) => l.nombre)).toEqual(['Nueva']);
      expect(component.cargandoLocalidades()).toBe(false);
    });

    it('cargarPuntosRecogida guarda puntos o [] en error', async () => {
      const privado = component as any;
      orderMock.obtenerPuntosRecogida.mockResolvedValueOnce([{ id: 1, nombre: 'P' }]);
      await privado.cargarPuntosRecogida();
      expect(component.puntosRecogida()).toEqual([{ id: 1, nombre: 'P' }]);
      expect(component.cargandoPuntosRecogida()).toBe(false);

      orderMock.obtenerPuntosRecogida.mockRejectedValueOnce(new Error('x'));
      await privado.cargarPuntosRecogida();
      expect(component.puntosRecogida()).toEqual([]);
    });

    it('seleccionarTipoEnvio carga puntos si no hay y no está cargando', () => {
      const cargar = jest.spyOn(component as any, 'cargarPuntosRecogida').mockResolvedValue(undefined);
      component.puntosRecogida.set([]);
      component.cargandoPuntosRecogida.set(false);
      component.seleccionarTipoEnvio('recogida');
      expect(cargar).toHaveBeenCalledTimes(1);
      expect(component.metodoEnvioSeleccionado()).toBe('');

      component.puntosRecogida.set([{ id: 1 } as any]);
      component.seleccionarTipoEnvio('recogida');
      expect(cargar).toHaveBeenCalledTimes(1);

      component.puntosRecogida.set([]);
      component.cargandoPuntosRecogida.set(true);
      component.seleccionarTipoEnvio('recogida');
      expect(cargar).toHaveBeenCalledTimes(1);
    });

    it('seleccionarMetodoEnvio y seleccionarPuntoRecogida actualizan señales', () => {
      component.seleccionarMetodoEnvio('domicilio');
      expect(component.metodoEnvioSeleccionado()).toBe('domicilio');
      component.seleccionarPuntoRecogida(5);
      expect(component.puntoRecogidaSeleccionadoId()).toBe(5);
      component.puntosRecogida.set([{ id: 5, nombre: 'P' } as any]);
      expect(component.puntoRecogidaSeleccionado()).toEqual({ id: 5, nombre: 'P' });
    });
  });

  describe('verificarStock', () => {
    it('vacía itemsSinStock si el carrito está vacío', async () => {
      component.itemsSinStock.set([item]);
      cartMock.items.set([]);
      await (component as any).verificarStock();
      expect(component.itemsSinStock()).toEqual([]);
      expect(odooHttpMock.post).not.toHaveBeenCalled();
    });

    it('marca items insuficientes desde la respuesta del backend', async () => {
      odooHttpMock.post.mockReturnValue(
        of({
          valid: false,
          items: [
            { productId: 1, requested: 2, available: 3, sufficient: false },
            { productId: 2, requested: 1, available: 5, sufficient: true },
            { productId: 99, requested: 1, available: 0, sufficient: false },
          ],
        }),
      );
      await (component as any).verificarStock();
      expect(odooHttpMock.post).toHaveBeenCalledWith('/inventory/validate-stock', {
        items: [{ productId: 1, quantity: 2 }],
      });
      expect(component.itemsSinStock()).toHaveLength(1);
      expect(component.itemsSinStock()[0].producto.stockDisponible).toBe(3);
    });

    it('usa verificación local si el backend devuelve null o falla', async () => {
      productMock.productos.set([{ ...producto, id: 1, stock: 10, stockDisponible: 1 }]);
      odooHttpMock.post.mockReturnValueOnce(of(null));
      await (component as any).verificarStock();
      expect(component.itemsSinStock()).toHaveLength(1);
      expect(component.itemsSinStock()[0].producto.stockDisponible).toBe(1);

      productMock.productos.set([{ ...producto, id: 1, stock: 1 }]);
      odooHttpMock.post.mockReturnValueOnce(throwError(() => new Error('red')));
      await (component as any).verificarStock();
      expect(component.itemsSinStock()).toHaveLength(1);

      productMock.productos.set([]);
      cartMock.items.set([{ producto: { ...producto, stockDisponible: undefined, stock: 0 }, cantidad: 1 }]);
      odooHttpMock.post.mockReturnValueOnce(throwError(() => new Error('red')));
      await (component as any).verificarStock();
      expect(component.itemsSinStock()).toHaveLength(1);

      productMock.productos.set([{ ...producto, id: 1, stock: 99 }]);
      cartMock.items.set([item]);
      odooHttpMock.post.mockReturnValueOnce(throwError(() => new Error('red')));
      await (component as any).verificarStock();
      expect(component.itemsSinStock()).toEqual([]);
    });
  });

  describe('cupón, pasos y validaciones', () => {
    it('aplicarCupon limpia el input solo si se aplicó', async () => {
      component.cuponInput.set('CODIGO');
      cartMock.cuponAplicado.set({ code: 'CODIGO' } as any);
      await component.aplicarCupon();
      expect(component.cuponInput()).toBe('');
      expect(component.aplicandoCupon()).toBe(false);

      component.cuponInput.set('OTRO');
      cartMock.cuponAplicado.set(null);
      await component.aplicarCupon();
      expect(component.cuponInput()).toBe('OTRO');
    });

    it('aplicarCupon desactiva el flag aunque falle', async () => {
      component.cuponInput.set('X');
      cartMock.aplicarCupon.mockRejectedValueOnce(new Error('cupón'));
      await expect(component.aplicarCupon()).rejects.toThrow('cupón');
      expect(component.aplicandoCupon()).toBe(false);
    });

    it('indicePaso y pasoCompletado', () => {
      expect(component.indicePaso('envio')).toBe(0);
      expect(component.indicePaso('pago')).toBe(1);
      expect(component.indicePaso('confirmar')).toBe(2);
      component.tipoEnvio.set('domicilio');
      expect(component.pasoCompletado('envio')).toBe(false);
      expect(component.pasoCompletado('pago')).toBe(false);
      component.aceptaTerminos.set(true);
      expect(component.pasoCompletado('pago')).toBe(true);
      expect(component.pasoCompletado('confirmar')).toBe(false);
    });

    it('irAPaso permite retroceder o ir a paso completado', () => {
      component.pasoActual.set('pago');
      component.irAPaso('envio');
      expect(component.pasoActual()).toBe('envio');
      component.pasoActual.set('confirmar');
      component.irAPaso('pago');
      expect(component.pasoActual()).toBe('pago');
      component.pasoActual.set('envio');
      component.aceptaTerminos.set(true);
      component.irAPaso('pago');
      expect(component.pasoActual()).toBe('pago');
    });

    it('pasoEnvioValido corta en cada campo inválido', () => {
      completarFormulario();
      component.tipoEnvio.set('domicilio');
      expect(component.pasoEnvioValido()).toBe(true);

      component.envioForm.get('nombreDestinatario')?.setErrors({ required: true });
      expect(component.pasoEnvioValido()).toBe(false);
      component.envioForm.get('nombreDestinatario')?.setValue('Juan');
      component.envioForm.get('carnetIdentidad')?.setErrors({ required: true });
      expect(component.pasoEnvioValido()).toBe(false);
      component.envioForm.get('carnetIdentidad')?.setValue('90010101234');
      component.envioForm.get('telefono')?.setErrors({ required: true });
      expect(component.pasoEnvioValido()).toBe(false);
    });

    it('siguientePaso avanza desde envio válido, desde pago y no desde confirmar', () => {
      completarFormulario();
      component.tipoEnvio.set('domicilio');
      component.siguientePaso();
      expect(component.pasoActual()).toBe('pago');
      component.siguientePaso();
      expect(component.pasoActual()).toBe('confirmar');
      component.siguientePaso();
      expect(component.pasoActual()).toBe('confirmar');
    });

    it('errorCarnet cubre todos los mensajes', () => {
      const ctrl = component.envioForm.get('carnetIdentidad')!;
      ctrl.setErrors({ required: true });
      expect(component.errorCarnet()).toBe('Carnet de identidad requerido');
      ctrl.setErrors({ carnetInvalido: { msg: 'Formato malo' } });
      expect(component.errorCarnet()).toBe('Formato malo');
      ctrl.setErrors({ carnetInvalido: {} });
      expect(component.errorCarnet()).toBe('Carnet de identidad inválido');
      ctrl.setErrors(null);
      ctrl.updateValueAndValidity({ onlySelf: true });
      ctrl.setErrors({ otro: true });
      expect(component.errorCarnet()).toBe('Carnet de identidad inválido');
      ctrl.setErrors(null);
      component.envioForm.get('carnetIdentidad')?.setValue('');
      component.envioForm.get('carnetIdentidad')?.markAsUntouched();
      // sin errores cargados → fallback
      const ctrl2 = component.envioForm.get('carnetIdentidad')!;
      Object.defineProperty(ctrl2, 'errors', { value: null, configurable: true });
      expect(component.errorCarnet()).toBe('Carnet inválido');
    });

    it('metodoPagoLabel traduce conocidos y devuelve el valor si es desconocido', () => {
      component.metodoPago.set('enzona_qr');
      expect(component.metodoPagoLabel()).toBe('checkout.success.qrPayment');
      component.metodoPago.set('transfermovil');
      expect(component.metodoPagoLabel()).toBe('checkout.success.transfermovil');
      component.metodoPago.set('otro');
      expect(component.metodoPagoLabel()).toBe('otro');
    });
  });

  describe('direcciones guardadas', () => {
    it('usarDireccionGuardada ignora alias vacío o inexistente y aplica encontrada', () => {
      component.usarDireccionGuardada('');
      component.usarDireccionGuardada('no-existe');
      component.direccionesGuardadas.set([
        {
          alias: 'Casa',
          direccion: {
            nombreDestinatario: '',
            carnetIdentidad: '',
            telefono: '',
            calle: 'Calle 1',
            numero: '2',
            entreCalles: 'A',
            municipio: 'Centro',
            provincia: 'La Habana',
            codigoPostal: '10100',
            ciudad: 'Centro',
            pais: 'Cuba',
          } as any,
        },
      ]);
      component.usarDireccionGuardada('Casa');
      expect(component.envioForm.get('calle')?.value).toBe('Calle 1');
      expect(component.envioForm.get('nombreDestinatario')?.value).toBe('');
    });

    it('guardarDireccionActual respeta el flag, evita duplicados y persiste en sessionStorage', () => {
      const privado = component as any;
      completarFormulario();
      component.guardarDireccion.set(false);
      privado.guardarDireccionActual();
      expect(component.direccionesGuardadas()).toEqual([]);

      component.guardarDireccion.set(true);
      component.metodoEnvioSeleccionado.set('domicilio');
      privado.guardarDireccionActual();
      expect(component.direccionesGuardadas()).toHaveLength(1);
      const guardado = JSON.parse(window.sessionStorage.getItem('direcciones_guardadas')!);
      expect(guardado[0].direccion).toMatchObject({
        calle: 'Calle Test',
        numero: '12',
        municipio: 'Centro',
        metodoEnvio: 'domicilio',
      });

      privado.guardarDireccionActual();
      expect(component.direccionesGuardadas()).toHaveLength(1);
    });

    it('construirDireccion sanea HTML y omite metodoEnvio si está vacío', () => {
      completarFormulario();
      component.metodoEnvioSeleccionado.set('');
      const dir = (component as any).construirDireccion();
      expect(dir.calle).toBe('Calle Test');
      expect(dir.notas).toBeUndefined();
      expect(dir).not.toHaveProperty('metodoEnvio');
      expect(dir.nombreDestinatario).toBe('Juan Pérez');
    });

    it('cargarDireccionesGuardadas devuelve [] si el JSON está corrupto', () => {
      window.sessionStorage.setItem('direcciones_guardadas', '{roto');
      const resultado = (component as any).cargarDireccionesGuardadas();
      expect(resultado).toEqual([]);
    });
  });

  describe('procesarOrden', () => {
    it('rechaza formulario incompleto, falta de términos o stock insuficiente', async () => {
      component.envioForm.reset();
      await component.procesarOrden();
      expect(toastrMock.error).toHaveBeenCalledWith(
        'Por favor completa todos los campos requeridos y acepta los términos',
      );

      completarFormulario();
      component.tipoEnvio.set('domicilio');
      component.aceptaTerminos.set(false);
      await component.procesarOrden();
      expect(orderMock.crearOrden).not.toHaveBeenCalled();

      component.aceptaTerminos.set(true);
      component.itemsSinStock.set([item]);
      await component.procesarOrden();
      expect(toastrMock.error).toHaveBeenCalledWith(
        'Algunos productos ya no tienen stock disponible. Modifica tu carrito.',
      );
      expect(orderMock.crearOrden).not.toHaveBeenCalled();
    });

    it('muestra error si crearOrden devuelve null', async () => {
      completarFormulario();
      component.aceptaTerminos.set(true);
      orderMock.crearOrden.mockResolvedValueOnce(null);
      await component.procesarOrden();
      expect(component.error()).toBe('No se pudo crear la orden');
      expect(component.procesando()).toBe(false);
    });

    it('crea orden y pago, y navega al éxito si no hay redirección ni QR', async () => {
      completarFormulario();
      component.tipoEnvio.set('domicilio');
      component.aceptaTerminos.set(true);
      component.metodoPago.set('enzona_wallet');
      component.puntoRecogidaSeleccionadoId.set(3);
      cartMock.cuponAplicado.set({ code: 'X', freeShipping: true } as any);
      cartMock.ahorroEnMoneda.set(20);
      cartMock.totalFinalEnMoneda.set(180);
      (component as any).duplicarOrdenId = 55;

      await component.procesarOrden();

      expect(orderMock.crearOrden).toHaveBeenCalledWith(
        [item],
        expect.objectContaining({
          direccionEnvio: expect.objectContaining({ calle: 'Calle Test' }),
          metodoPago: 'enzona_wallet',
          notas: 'Nota',
          tipoEnvio: 'domicilio',
          puntoRecogidaId: 3,
          duplicarId: 55,
        }),
      );
      expect(paymentMock.crearPago).toHaveBeenCalledWith(
        expect.objectContaining({
          order_id: 1,
          amount: 180,
          currency: 'CUP',
          method: 'enzona_wallet',
          description: 'Orden No1',
          merchant_op_id: 'order_1',
          idempotencyKey: 'pay_order_1_18000',
          discountAmount: 20,
          freeShipping: true,
        }),
      );
      expect(orderMock.cargarOrdenes).toHaveBeenCalled();
      expect(cartMock.vaciar).toHaveBeenCalled();
      expect(routerMock.navigate).toHaveBeenCalledWith(['/checkout/success'], {
        queryParams: { orden: 1 },
      });
      expect(component.procesando()).toBe(false);
    });

    it('usa fallbacks de nombre/descripción, notas vacías y sin punto ni duplicado', async () => {
      completarFormulario();
      component.tipoEnvio.set('domicilio');
      component.aceptaTerminos.set(true);
      cartMock.items.set([
        { producto: { ...producto, nombre: '', descripcion: '' }, cantidad: 1 },
        { producto: { ...producto, id: 2, nombre: undefined as any, descripcion: undefined as any }, cantidad: 1 },
      ]);
      component.envioForm.patchValue({ notas: '   ' });
      component.puntoRecogidaSeleccionadoId.set(null);

      await component.procesarOrden();

      const dto = paymentMock.crearPago.mock.calls[0][0];
      expect(dto.items[0]).toMatchObject({
        productId: 1,
        name: 'Producto 1',
        description: 'Producto 1',
      });
      expect(dto.items[1]).toMatchObject({ name: 'Producto 2', description: 'Producto 2' });
      expect(orderMock.crearOrden.mock.calls[0][1].notas).toBeUndefined();
      expect(orderMock.crearOrden.mock.calls[0][1].puntoRecogidaId).toBeUndefined();
      expect(orderMock.crearOrden.mock.calls[0][1].duplicarId).toBeUndefined();
      expect(dto.freeShipping).toBe(false);
    });

    it('error del pago con y sin mensaje', async () => {
      completarFormulario();
      component.aceptaTerminos.set(true);
      paymentMock.crearPago.mockResolvedValueOnce({ error: true, message: 'rechazado' });
      await component.procesarOrden();
      expect(component.error()).toBe('rechazado');

      paymentMock.crearPago.mockResolvedValueOnce({ error: true });
      await component.procesarOrden();
      expect(component.error()).toBe('Error al crear el pago');
    });

    it('pago ya completado navega al éxito sin pedir segundo cobro', async () => {
      completarFormulario();
      component.aceptaTerminos.set(true);
      paymentMock.crearPago.mockResolvedValueOnce({ status: 'completed' });
      await component.procesarOrden();
      expect(orderMock.cargarOrdenes).toHaveBeenCalled();
      expect(cartMock.vaciar).toHaveBeenCalled();
      expect(routerMock.navigate).toHaveBeenCalledWith(['/checkout/success'], {
        queryParams: { orden: 1 },
      });
    });

    it('modo mock completa el pago simulado y navega', async () => {
      completarFormulario();
      component.aceptaTerminos.set(true);
      component.esMock.set(true);
      await component.procesarOrden();
      expect(paymentMock.completarPagoMock).toHaveBeenCalledWith('tx-1', 1, 200);

      paymentMock.crearPago.mockResolvedValueOnce({
        paymentId: 10,
        enzonaTransactionId: null,
        status: 'pending',
      });
      await component.procesarOrden();
      expect(paymentMock.completarPagoMock).toHaveBeenLastCalledWith('', 1, 200);
      expect(routerMock.navigate).toHaveBeenCalled();
    });

    it('redirige a la pasarela si hay redirectUrl', async () => {
      completarFormulario();
      component.aceptaTerminos.set(true);
      paymentMock.crearPago.mockResolvedValueOnce({
        paymentId: 10,
        enzonaTransactionId: 'tx',
        redirectUrl: 'https://enzona.test/pay',
        status: 'pending',
      });
      const originalLocation = window.location;
      delete (window as any).location;
      (window as any).location = { origin: 'http://localhost', href: '' };

      await component.procesarOrden();

      expect((window as any).location.href).toBe('https://enzona.test/pay');
      expect(window.localStorage.getItem('pending_order_id')).toBe('1');
      expect(window.localStorage.getItem('pending_order_currency')).toBe('CUP');
      expect(component.procesando()).toBe(true);
      (window as any).location = originalLocation;
      window.localStorage.clear();
    });

    it('inicia el flujo QR con y sin imagen estática', async () => {
      completarFormulario();
      component.aceptaTerminos.set(true);
      paymentMock.crearPago.mockResolvedValueOnce({
        paymentId: 10,
        enzonaTransactionId: 'tx',
        qrCode: 'qr-data',
        status: 'pending',
      });
      component.metodoPago.set('enzona_qr_statico');
      await component.procesarOrden();
      expect(qrMock.iniciarFlujoQR).toHaveBeenCalledWith(1, 10, 'qr-data', {
        estatico: true,
        qrImageUrl: null,
      });
      expect(component.procesando()).toBe(false);

      paymentMock.crearPago.mockResolvedValueOnce({
        paymentId: 11,
        qrCode: 'qr-data-2',
        qrImageUrl: 'https://img',
        status: 'pending',
      });
      component.metodoPago.set('enzona_qr');
      await component.procesarOrden();
      expect(qrMock.iniciarFlujoQR).toHaveBeenCalledWith(1, 11, 'qr-data-2', {
        estatico: false,
        qrImageUrl: 'https://img',
      });
    });

    it('captura errores con error.message, message y fallback', async () => {
      completarFormulario();
      component.aceptaTerminos.set(true);

      paymentMock.crearPago.mockRejectedValueOnce({ error: { message: '409 backend' } });
      await component.procesarOrden();
      expect(component.error()).toBe('409 backend');

      paymentMock.crearPago.mockRejectedValueOnce(new Error('fallo red'));
      await component.procesarOrden();
      expect(component.error()).toBe('fallo red');

      paymentMock.crearPago.mockRejectedValueOnce({});
      await component.procesarOrden();
      expect(component.error()).toBe('Error al procesar el pago');
      expect(component.procesando()).toBe(false);
    });
  });

  describe('regenerarQR', () => {
    it('regenera el QR y pasa al paso confirmar', async () => {
      await component.regenerarQR();
      expect(qrMock.regenerarQR).toHaveBeenCalled();
      expect(component.pasoActual()).toBe('confirmar');
    });

    it('no regenera si el pago ya fue confirmado', async () => {
      qrMock.verificarEstadoActual.mockResolvedValueOnce(true);
      await component.regenerarQR();
      expect(qrMock.regenerarQR).not.toHaveBeenCalled();
    });
  });
});
