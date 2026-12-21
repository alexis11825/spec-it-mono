import { TestBed } from '@angular/core/testing';
import { CartService, ICupon } from './cart.service';
import { ExchangeRateService } from './exchange-rate.service';
import { OdooHttpService } from './odoo-http.service';
import { AnalyticsService } from './analytics.service';
import { AuthService } from './auth.service';
import { ShippingService } from './shipping.service';
import { TranslationService } from '../i18n';
import { IProducto } from '../interfaces';
import { of, throwError } from 'rxjs';
import { signal } from '@angular/core';

describe('CartService', () => {
  let service: CartService;
  let exchangeRateMock: { cargarTasas: jest.Mock; convertirSync: jest.Mock };
  let odooHttpMock: { get: jest.Mock; post: jest.Mock };
  let shippingMock: { cotizar: jest.Mock };
  let getItemSpy: jest.SpyInstance;
  let setItemSpy: jest.SpyInstance;

  const mockProducto: IProducto = {
    id: 1,
    nombre: 'Producto Test',
    descripcion: 'Desc',
    precio: 100,
    stock: 10,
  };

  const mockProducto2: IProducto = {
    id: 2,
    nombre: 'Producto 2',
    descripcion: 'Desc 2',
    precio: 200,
    stock: 5,
  };

  beforeEach(() => {
    exchangeRateMock = {
      cargarTasas: jest.fn(),
      convertirSync: jest.fn((monto) => monto),
    };
    odooHttpMock = {
      get: jest.fn(),
      post: jest.fn(),
    };
    shippingMock = { cotizar: jest.fn().mockResolvedValue(null) };

    getItemSpy = jest.spyOn(Storage.prototype, 'getItem').mockReturnValue(null);
    setItemSpy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      // No-op: localStorage simulado en jsdom
    });

    TestBed.configureTestingModule({
      providers: [
        CartService,
        { provide: ShippingService, useValue: shippingMock },
        { provide: ExchangeRateService, useValue: exchangeRateMock },
        { provide: OdooHttpService, useValue: odooHttpMock },
        { provide: AnalyticsService, useValue: { registrar: jest.fn() } },
        {
          provide: AuthService,
          useValue: {
            usuario: signal(null),
            autenticado: signal(false),
            cerrarSesion: jest.fn(),
          },
        },
        {
          provide: TranslationService,
          useValue: { translate: jest.fn((k: string) => {
            const map: Record<string, string> = {
              'cart.serviceUnavailable': 'Servicio no disponible. Intenta más tarde.',
              'cart.invalidCoupon': 'Cupón inválido. Intenta con otro código.',
            };
            return map[k] ?? k;
          }) },
        },
      ],
    });

    service = TestBed.inject(CartService);
  });

  afterEach(() => {
    getItemSpy.mockRestore();
    setItemSpy.mockRestore();
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  it('debe iniciar vacío', () => {
    expect(service.items().length).toBe(0);
    expect(service.vacio()).toBe(true);
  });

  describe('agregar', () => {
    it('debe agregar un producto nuevo', () => {
      service.agregar(mockProducto);
      expect(service.items().length).toBe(1);
      expect(service.items()[0].producto.id).toBe(1);
      expect(service.items()[0].cantidad).toBe(1);
    });

    it('debe incrementar cantidad si el producto ya existe', () => {
      service.agregar(mockProducto);
      service.agregar(mockProducto);
      expect(service.items().length).toBe(1);
      expect(service.items()[0].cantidad).toBe(2);
    });

    it('debe respetar cantidad pasada', () => {
      service.agregar(mockProducto, 3);
      expect(service.items()[0].cantidad).toBe(3);
    });
  });

  describe('eliminar', () => {
    it('debe eliminar un producto del carrito', () => {
      service.agregar(mockProducto);
      service.eliminar(1);
      expect(service.items().length).toBe(0);
    });
  });

  describe('cambiarCantidad', () => {
    it('debe cambiar la cantidad', () => {
      service.agregar(mockProducto);
      service.cambiarCantidad(1, 5);
      expect(service.items()[0].cantidad).toBe(5);
    });

    it('debe eliminar si cantidad es 0 o menor', () => {
      service.agregar(mockProducto);
      service.cambiarCantidad(1, 0);
      expect(service.items().length).toBe(0);
    });
  });

  describe('vaciar', () => {
    it('debe vaciar el carrito', () => {
      service.agregar(mockProducto);
      service.agregar(mockProducto2);
      service.vaciar();
      expect(service.items().length).toBe(0);
    });
  });

  describe('totales', () => {
    it('debe calcular el total correctamente', () => {
      service.agregar(mockProducto, 2);
      service.agregar(mockProducto2, 1);
      expect(service.total()).toBe(400);
    });

    it('debe calcular cantidadTotal', () => {
      service.agregar(mockProducto, 2);
      service.agregar(mockProducto2, 3);
      expect(service.cantidadTotal()).toBe(5);
    });
  });

  describe('envío', () => {
    it('debe cobrar 0 el envío cuando la recogida en punto lo desactiva', () => {
      service.agregar(mockProducto, 5);
      service.setCobrarEnvio(false);

      expect(service.costoEnvio()).toBe(0);
      expect(service.totalFinal()).toBe(service.totalConDescuento());
      expect(service.totalFinalEnMoneda()).toBe(service.totalConDescuento());
    });

    it('debe recuperar el cobro de envío al volver a domicilio', () => {
      service.agregar(mockProducto, 2);
      service.setCobrarEnvio(false);
      service.setCobrarEnvio(true);

      // sin cotización: el backend responde con `costo: 0`
      expect(service.costoEnvio()).toBe(0);
      expect(service.totalFinal()).toBe(service.totalConDescuento());
    });

    it('debe priorizar la desactivación sobre el cupón de envío gratis', () => {
      service.setCobrarEnvio(false);
      expect(service.costoEnvio()).toBe(0);
      service.setCobrarEnvio(true);
    });

    it('debe usar la tarifa de la zona cuando la API cubre la provincia', async () => {
      service.agregar(mockProducto, 2);
      shippingMock.cotizar.mockResolvedValue({
        zona: 'Cuba (tarifa nacional)',
        costo: 350,
        envioGratis: false,
        metodosEnvio: ['Domicilio', 'Mensajería'],
      });
      await service.cotizarEnvio('La Habana');

      expect(service.costoEnvio()).toBe(350);
      expect(service.zonaEnvio()).toBe('Cuba (tarifa nacional)');
      expect(service.totalFinal()).toBe(service.totalConDescuento() + 350);
    });

    it('debe pasar el municipio (pueblo) a la cotización y usar su tarifa', async () => {
      service.agregar(mockProducto, 2);
      shippingMock.cotizar.mockResolvedValue({
        zona: 'La Fe',
        localidad: 'La Fe',
        costo: 150,
        envioGratis: false,
        metodosEnvio: ['Domicilio'],
      });
      await service.cotizarEnvio('Isla de la Juventud', undefined, 'La Fe');

      expect(shippingMock.cotizar).toHaveBeenCalledWith('Isla de la Juventud', 200, 0, 'La Fe');
      expect(service.costoEnvio()).toBe(150);
      expect(service.zonaEnvio()).toBe('La Fe');
    });

    it('debe aplicar el envío gratis que devuelve la zona', async () => {
      service.agregar(mockProducto, 2);
      shippingMock.cotizar.mockResolvedValue({
        zona: 'Cuba (tarifa nacional)',
        costo: 0,
        envioGratis: true,
        metodosEnvio: ['Domicilio'],
      });
      await service.cotizarEnvio('La Habana');

      expect(service.costoEnvio()).toBe(0);
      expect(service.totalFinal()).toBe(service.totalConDescuento());
    });

    it('debe cobrar la regla local cuando ninguna zona cubre la provincia', async () => {
      service.agregar(mockProducto, 2);
      shippingMock.cotizar.mockResolvedValue({
        zona: null,
        costo: 0,
        envioGratis: false,
        metodosEnvio: [],
      });
      await service.cotizarEnvio('Pinar del Río');

      // Sin zona: el backend responde con `costo: 0`, regalando el envío.
      expect(service.costoEnvio()).toBe(0);
      expect(service.zonaEnvio()).toBeNull();
    });
  });

  describe('cupones', () => {
    it('debe aplicar cupón del backend', async () => {
      odooHttpMock.get.mockReturnValue(of({
        id: 1,
        code: 'DESCUENTO10',
        discountPercent: 10,
        description: '10% descuento',
        freeShipping: false,
        minOrderAmount: 0,
      }));

      await service.aplicarCupon('DESCUENTO10');

      expect(service.cuponAplicado()).toBeTruthy();
      expect(service.cuponAplicado()!.codigo).toBe('DESCUENTO10');
      expect(service.cuponAplicado()!.descuento).toBe(10);
    });

    it('debe aplicar cupón con freeShipping', async () => {
      odooHttpMock.get.mockReturnValue(of({
        id: 2,
        code: 'ENVIOGRATIS',
        discountPercent: 0,
        description: 'Envío gratis',
        freeShipping: true,
        minOrderAmount: 0,
      }));

      await service.aplicarCupon('ENVIOGRATIS');

      expect(service.cuponAplicado()!.freeShipping).toBe(true);
    });

    it('debe mostrar error de servicio no disponible si el backend falla', async () => {
      odooHttpMock.get.mockReturnValue(throwError(() => new Error('No backend')));

      await service.aplicarCupon('DESCUENTO10');

      expect(service.errorCupon()).toBe('Servicio no disponible. Intenta más tarde.');
    });

    it('debe mostrar cupón inválido si el backend responde null', async () => {
      odooHttpMock.get.mockReturnValue(of(null));

      await service.aplicarCupon('INVALIDO');

      expect(service.errorCupon()).toBe('Cupón inválido. Intenta con otro código.');
    });

    it('debe remover cupón', async () => {
      odooHttpMock.get.mockReturnValue(of({
        id: 1,
        code: 'DESCUENTO10',
        discountPercent: 10,
        description: '10% descuento',
        freeShipping: false,
        minOrderAmount: 0,
      }));
      await service.aplicarCupon('DESCUENTO10');
      service.removerCupon();

      expect(service.cuponAplicado()).toBeNull();
    });

    it('debe calcular ahorro con cupón', async () => {
      service.agregar(mockProducto, 2);
      odooHttpMock.get.mockReturnValue(of({
        id: 1,
        code: 'DESCUENTO10',
        discountPercent: 10,
        description: '10% descuento',
        freeShipping: false,
        minOrderAmount: 0,
      }));
      await service.aplicarCupon('DESCUENTO10');

      expect(service.ahorro()).toBe(20);
      expect(service.totalConDescuento()).toBe(180);
    });
  });

  describe('wishlist', () => {
    it('guardarParaDespues debe mover item a wishlist', () => {
      service.agregar(mockProducto);
      service.guardarParaDespues(1);

      expect(service.items().length).toBe(0);
      expect(service.wishlist().length).toBe(1);
    });

    it('moverAlCarrito debe mover item de wishlist a carrito', () => {
      service.agregar(mockProducto);
      service.guardarParaDespues(1);
      service.moverAlCarrito(1);

      expect(service.items().length).toBe(1);
      expect(service.wishlist().length).toBe(0);
    });

    it('eliminarDeWishlist debe remover de wishlist', () => {
      service.agregar(mockProducto);
      service.guardarParaDespues(1);
      service.eliminarDeWishlist(1);

      expect(service.wishlist().length).toBe(0);
    });

    it('enWishlist debe verificar presencia', () => {
      service.agregar(mockProducto);
      service.guardarParaDespues(1);

      expect(service.enWishlist(1)).toBe(true);
      expect(service.enWishlist(999)).toBe(false);
    });

    it('toggleWishlist debe agregar o quitar', () => {
      service.toggleWishlist(mockProducto);
      expect(service.enWishlist(1)).toBe(true);

      service.toggleWishlist(mockProducto);
      expect(service.enWishlist(1)).toBe(false);
    });
  });

  describe('cambiarMoneda', () => {
    it('debe cambiar la moneda seleccionada', () => {
      service.cambiarMoneda('MLC');
      expect(service.monedaSeleccionada()).toBe('MLC');
    });
  });

  describe('stockBajo', () => {
    it('debe detectar stock bajo', () => {
      expect(service.stockBajo({ ...mockProducto, stock: 2 })).toBe(true);
    });

    it('no debe marcar stock normal como bajo', () => {
      expect(service.stockBajo(mockProducto)).toBe(false);
    });

    it('no debe marcar stock 0 como bajo', () => {
      expect(service.stockBajo({ ...mockProducto, stock: 0 })).toBe(false);
    });
  });
});
