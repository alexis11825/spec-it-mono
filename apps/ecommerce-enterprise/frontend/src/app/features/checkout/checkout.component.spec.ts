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
import { IProducto, IItemCarrito, IOrden } from '../../core/interfaces';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { OdooHttpService } from '../../core/services/odoo-http.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { ExchangeRateService } from '../../core/services/exchange-rate.service';
import { TranslationService } from '../../core/i18n';

describe('CheckoutComponent', () => {
  let component: CheckoutComponent;
  let cartServiceMock: any;
  let orderServiceMock: any;
  let paymentServiceMock: any;
  let productServiceMock: any;
  let toastrMock: any;
  let qrServiceMock: any;
  let routerMock: { navigate: jest.Mock };
  let routeMock: { snapshot: { queryParamMap: { get: jest.Mock } } };
  let shippingServiceMock: any;

  const mockProducto: IProducto = {
    id: 1, nombre: 'Test', descripcion: 'Desc', precio: 100, stock: 10,
  };
  const mockItem: IItemCarrito = { producto: mockProducto, cantidad: 2 };

  beforeEach(() => {
    cartServiceMock = {
      items: signal([mockItem]),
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

    orderServiceMock = {
      crearOrden: jest.fn().mockResolvedValue({ id: 1, items: [], total: 200, status: 'draft', createdAt: new Date().toISOString() }),
      cargarOrdenes: jest.fn().mockResolvedValue(undefined),
      obtenerOrden: jest.fn(),
      cancelarOrden: jest.fn(),
      obtenerPuntosRecogida: jest.fn().mockResolvedValue([]),
      ordenes: signal<IOrden[]>([]),
      cargando: signal(false),
      error: signal<string | null>(null),
    };

    paymentServiceMock = {
      crearPago: jest.fn().mockResolvedValue({
        paymentId: 10, enzonaTransactionId: 'tx-1', redirectUrl: null, qrCode: null, status: 'pending',
      }),
      completarPagoMock: jest.fn().mockResolvedValue({ success: true, message: 'OK' }),
      obtenerStatus: jest.fn().mockResolvedValue({ message: 'Mock mode', mock: true }),
      obtenerPagoPorOrden: jest.fn(),
    };

    productServiceMock = {
      productos: signal([mockProducto]),
      cargarProductos: jest.fn(),
    };

    shippingServiceMock = {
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

    qrServiceMock = {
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

    TestBed.configureTestingModule({
      providers: [
        CheckoutComponent,
        { provide: CartService, useValue: cartServiceMock },
        { provide: OrderService, useValue: orderServiceMock },
        { provide: PaymentService, useValue: paymentServiceMock },
        { provide: ProductService, useValue: productServiceMock },
        { provide: ShippingService, useValue: shippingServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: SeoService, useValue: { set: jest.fn() } },
        { provide: CheckoutQrService, useValue: qrServiceMock },
        { provide: Router, useValue: routerMock },
        { provide: ActivatedRoute, useValue: routeMock },
        { provide: ExchangeRateService, useValue: { convertirSync: jest.fn((m: number) => m) } },
        { provide: OdooHttpService, useValue: { get: jest.fn(), post: jest.fn() } },
        { provide: AnalyticsService, useValue: { registrar: jest.fn() } },
        { provide: TranslationService, useValue: { translate: jest.fn((k: string) => {
          const map: Record<string, string> = {
            'checkout.success.enzonaWallet': 'EnZona Wallet',
            'checkout.success.bankTransfer': 'Transferencia bancaria',
            'checkout.success.qrPayment': 'Pago por QR',
            'checkout.success.transfermovil': 'Transfermovil',
          };
          return map[k] ?? k;
        }) } },
        FormBuilder,
      ],
    });

    component = TestBed.inject(CheckoutComponent);
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe iniciar en paso envio', () => {
    expect(component.pasoActual()).toBe('envio');
  });

  it('debe tener 3 pasos', () => {
    expect(component.pasos.length).toBe(3);
    expect(component.pasos.map(p => p.key)).toEqual(['envio', 'pago', 'confirmar']);
  });

  describe('siguientePaso', () => {
    it('no debe avanzar si pasoEnvio no es válido', () => {
      component.envioForm.reset();
      component.siguientePaso();

      expect(component.pasoActual()).toBe('envio');
    });
  });

  describe('pasoAnterior', () => {
    it('debe retroceder un paso', () => {
      component.pasoActual.set('pago');
      component.pasoAnterior();

      expect(component.pasoActual()).toBe('envio');
    });

    it('no debe retroceder más allá del primer paso', () => {
      component.pasoAnterior();
      expect(component.pasoActual()).toBe('envio');
    });
  });

  describe('irAPaso', () => {
    it('no debe permitir saltar a pasos no completados', () => {
      component.irAPaso('confirmar');
      expect(component.pasoActual()).toBe('envio');
    });
  });

  describe('pasoEnvioValido', () => {
    it('debe ser inválido si el formulario no está completo', () => {
      component.envioForm.reset();
      expect(component.pasoEnvioValido()).toBe(false);
    });

    it('debe ser válido si el formulario está completo y tipo domicilio', () => {
      component.envioForm.patchValue({
        nombreDestinatario: 'Juan Pérez',
        carnetIdentidad: '90010101234',
        telefono: '+53 5 555 1234',
        calle: 'Calle Test',
        numero: '123',
        municipio: 'Centro',
        provincia: 'La Habana',
      });
      component.tipoEnvio.set('domicilio');

      expect(component.pasoEnvioValido()).toBe(true);
    });

    it('debe requerir punto de recogida si tipo es recogida', () => {
      component.envioForm.patchValue({
        nombreDestinatario: 'Juan',
        carnetIdentidad: '90010101234',
        telefono: '+53 5 555 1234',
      });
      component.tipoEnvio.set('recogida');
      component.puntoRecogidaSeleccionadoId.set(null);

      expect(component.pasoEnvioValido()).toBe(false);

      component.puntoRecogidaSeleccionadoId.set(1);
      expect(component.pasoEnvioValido()).toBe(true);
    });
  });

  describe('seleccionarTipoEnvio', () => {
    it('debe cambiar a tipo recogida', () => {
      component.seleccionarTipoEnvio('recogida');
      expect(component.tipoEnvio()).toBe('recogida');
    });

    it('debe desactivar el cobro de envío en recogida y reactivarlo en domicilio', () => {
      component.seleccionarTipoEnvio('recogida');
      expect(cartServiceMock.setCobrarEnvio).toHaveBeenCalledWith(false);

      component.seleccionarTipoEnvio('domicilio');
      expect(cartServiceMock.setCobrarEnvio).toHaveBeenCalledWith(true);
    });

    it('debe restaurar validadores al cambiar a domicilio', () => {
      component.seleccionarTipoEnvio('recogida');
      component.seleccionarTipoEnvio('domicilio');
      expect(component.tipoEnvio()).toBe('domicilio');
    });
  });

  describe('metodoPagoLabel', () => {
    it('debe retornar label correcto para cada método', () => {
      component.metodoPago.set('enzona_wallet');
      expect(component.metodoPagoLabel()).toBe('EnZona Wallet');

      component.metodoPago.set('transfermovil');
      expect(component.metodoPagoLabel()).toBe('Transfermovil');
    });
  });

  describe('aplicarCupon', () => {
    it('debe llamar cartService.aplicarCupon', async () => {
      component.cuponInput.set('BIENVENIDO10');

      await component.aplicarCupon();

      expect(cartServiceMock.aplicarCupon).toHaveBeenCalledWith('BIENVENIDO10');
    });

    it('no debe hacer nada si el código está vacío', async () => {
      component.cuponInput.set('   ');
      await component.aplicarCupon();

      expect(cartServiceMock.aplicarCupon).not.toHaveBeenCalled();
    });
  });

  describe('errorCarnet', () => {
    it('debe retornar mensaje de carnet requerido', () => {
      component.envioForm.get('carnetIdentidad')?.setErrors({ required: true });
      const msg = component.errorCarnet();
      expect(msg).toContain('requerido');
    });
  });

  describe('cancelarQR', () => {
    it('debe cancelar el flujo QR y volver al paso de pago', async () => {
      component.pasoActual.set('confirmar');

      await component.cancelarQR();

      expect(qrServiceMock.verificarEstadoActual).toHaveBeenCalled();
      expect(qrServiceMock.cancelarFlujoQR).toHaveBeenCalled();
      expect(component.pasoActual()).toBe('pago');
    });

    it('no cancela si el pago ya fue confirmado', async () => {
      qrServiceMock.cancelarFlujoQR.mockClear();
      qrServiceMock.verificarEstadoActual.mockResolvedValueOnce(true);
      component.pasoActual.set('confirmar');

      await component.cancelarQR();

      expect(qrServiceMock.cancelarFlujoQR).not.toHaveBeenCalled();
      expect(component.pasoActual()).toBe('confirmar');
    });
  });

  describe('ngOnDestroy', () => {
    it('debe cancelar el flujo QR al salir del checkout', () => {
      component.ngOnDestroy();

      expect(qrServiceMock.cancelarFlujoQR).toHaveBeenCalled();
    });
  });

  it('debe limpiar el estado QR heredado al construirse', () => {
    expect(qrServiceMock.cancelarFlujoQR).toHaveBeenCalled();
  });

  describe('duplicar pedido', () => {
    const ordenDuplicada = {
      id: 77,
      status: 'cancelled',
      total: 200,
      currency: 'CUP',
      createdAt: new Date().toISOString(),
      items: [{ productId: 1, nombre: 'Café', quantity: 2, price: 100 }],
      direccionEnvio: {
        calle: 'Calle 1',
        numero: '10',
        entreCalles: '',
        municipio: 'Centro',
        ciudad: 'La Habana',
        provincia: 'La Habana',
        codigoPostal: '10100',
        pais: 'Cuba',
        nombreDestinatario: 'Ana Pérez',
        telefono: '+53 5 555 1234',
        carnetIdentidad: '90010101234',
      },
      tipoEnvio: 'domicilio',
      metodoPago: 'enzona_wallet',
      notas: 'Dejar en portería',
    };

    it('no hace nada si no viene el parámetro duplicar', async () => {
      await component.ngOnInit();

      expect(orderServiceMock.obtenerOrden).not.toHaveBeenCalled();
      expect(cartServiceMock.vaciar).not.toHaveBeenCalled();
    });

    it('debe precargar carrito, dirección, método de pago y notas', async () => {
      orderServiceMock.obtenerOrden.mockResolvedValue(ordenDuplicada);
      routeMock.snapshot.queryParamMap.get.mockReturnValue('77');

      await component.ngOnInit();

      expect(orderServiceMock.obtenerOrden).toHaveBeenCalledWith(77);
      expect(cartServiceMock.vaciar).toHaveBeenCalled();
      expect(cartServiceMock.agregar).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), 2);
      expect(component.envioForm.get('provincia')?.value).toBe('La Habana');
      expect(component.envioForm.get('notas')?.value).toBe('Dejar en portería');
      expect(component.metodoPago()).toBe('enzona_wallet');
      expect(component.pasoActual()).toBe('pago');
    });

    it('debe limpiar el parámetro duplicar del URL', async () => {
      orderServiceMock.obtenerOrden.mockResolvedValue(ordenDuplicada);
      routeMock.snapshot.queryParamMap.get.mockReturnValue('77');

      await component.ngOnInit();

      expect(routerMock.navigate).toHaveBeenCalledWith([], {
        queryParams: { duplicar: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });

    it('debe avisar si la orden no tiene artículos', async () => {
      orderServiceMock.obtenerOrden.mockResolvedValue({ ...ordenDuplicada, items: [] });
      routeMock.snapshot.queryParamMap.get.mockReturnValue('77');

      await component.ngOnInit();

      expect(toastrMock.error).toHaveBeenCalled();
      expect(cartServiceMock.vaciar).not.toHaveBeenCalled();
    });
  });
});
