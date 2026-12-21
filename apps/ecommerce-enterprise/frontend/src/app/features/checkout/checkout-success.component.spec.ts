import { TestBed } from '@angular/core/testing';
import { CheckoutSuccessComponent } from './checkout-success.component';
import { OrderService } from '../../core/services/order.service';
import { PaymentService } from '../../core/services/payment.service';
import { TranslationService } from '../../core/i18n';
import { AnalyticsService } from '../../core/services/analytics.service';
import { ActivatedRoute } from '@angular/router';
import { signal } from '@angular/core';

describe('CheckoutSuccessComponent', () => {
  let component: CheckoutSuccessComponent;
  let orderServiceMock: {
    ordenes: ReturnType<typeof signal<any[]>>;
    cargarOrdenes: jest.Mock;
  };
  let paymentServiceMock: { obtenerPagoPorOrden: jest.Mock };
  let translationMock: { translate: jest.Mock };

  const mockOrden = {
    id: 10,
    status: 'paid',
    total: 700,
    currency: 'CUP',
    createdAt: new Date().toISOString(),
    items: [{ productId: 1, nombre: 'Café', quantity: 2, price: 350 }],
  };

  beforeEach(() => {
    orderServiceMock = {
      ordenes: signal([mockOrden]),
      cargarOrdenes: jest.fn().mockResolvedValue(undefined),
    };
    paymentServiceMock = { obtenerPagoPorOrden: jest.fn().mockResolvedValue(null) };
    translationMock = { translate: jest.fn(key => key) };

    TestBed.configureTestingModule({
      providers: [
        { provide: OrderService, useValue: orderServiceMock },
        { provide: PaymentService, useValue: paymentServiceMock },
        { provide: TranslationService, useValue: translationMock },
        { provide: AnalyticsService, useValue: { registrar: jest.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (key: string) => {
                  if (key === 'orden') return '10';
                  return null;
                },
              },
            },
          },
        },
      ],
    });

    component = TestBed.runInInjectionContext(() => new CheckoutSuccessComponent());
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe tener señales iniciales en null/false', () => {
    expect(component.orden()).toBeNull();
    expect(component.consultandoPago()).toBe(false);
    expect(component.pollingActivo()).toBe(false);
    expect(component.estadoPago()).toBeNull();
    expect(component.codigoGateway()).toBeNull();
    expect(component.transactionIdGateway()).toBeNull();
  });

  it('resultado debe ser "verificando" cuando consultandoPago es true', () => {
    component.consultandoPago.set(true);
    expect(component.resultado()).toBe('verificando');
  });

  it('resultado debe ser "exito" para estado completed/paid', () => {
    component.estadoPago.set({ found: true, status: 'completed', method: 'enzona_wallet', amount: 100, currency: 'CUP' });
    expect(component.resultado()).toBe('exito');
  });

  it('resultado debe ser "exito" para estado paid', () => {
    component.estadoPago.set({ found: true, status: 'paid', method: 'enzona_qr', amount: 50, currency: 'USD' });
    expect(component.resultado()).toBe('exito');
  });

  it('resultado debe ser "fallo" para estado failed', () => {
    component.estadoPago.set({ found: true, status: 'failed', method: 'enzona_wallet', amount: 200, currency: 'CUP' });
    expect(component.resultado()).toBe('fallo');
  });

  it('resultado debe ser "reembolsado" para estado refunded', () => {
    component.estadoPago.set({ found: true, status: 'refunded', method: 'enzona_wallet', amount: 100, currency: 'CUP' });
    expect(component.resultado()).toBe('reembolsado');
  });

  it('resultado debe ser "proceso" si no hay estado terminal ni loading', () => {
    expect(component.resultado()).toBe('proceso');
  });

  it('debe inicializar codigoGateway y transactionIdGateway desde query params', () => {
    component.ngOnInit();
    expect(component.codigoGateway()).toBeNull(); // no param set in mock
    expect(component.transactionIdGateway()).toBeNull();
  });

  it('codigoGateway debe actualizarse desde query params', async () => {
    const activateRouteWithGateway = {
      snapshot: {
        queryParamMap: {
          get: (key: string) => {
            if (key === 'status') return '1116';
            if (key === 'transactionId') return 'tx123';
            return null;
          },
        },
      },
    };
    // Re-crear componente con nuevos providers usando activateRouteWithGateway
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: OrderService, useValue: orderServiceMock },
        { provide: PaymentService, useValue: paymentServiceMock },
        { provide: TranslationService, useValue: translationMock },
        { provide: AnalyticsService, useValue: { registrar: jest.fn() } },
        { provide: ActivatedRoute, useValue: activateRouteWithGateway },
      ],
    });
    component = TestBed.runInInjectionContext(() => new CheckoutSuccessComponent());
    await component.ngOnInit();
    expect(component.codigoGateway()).toBe('1116');
    expect(component.transactionIdGateway()).toBe('tx123');
  });

  it('debe llamar cargarOrdenes en ngOnInit', async () => {
    await component.ngOnInit();
    expect(orderServiceMock.cargarOrdenes).toHaveBeenCalled();
  });

  it('debe cargar la orden por ID desde query params', async () => {
    await component.ngOnInit();
    expect(component.orden()).toBeTruthy();
    expect(component.orden().id).toBe(10);
  });

  it('debe detener polling en ngOnDestroy', () => {
    component.ngOnDestroy();
    expect(component.pollingActivo()).toBe(false);
  });

  it('metodoPagoLabel debe traducir métodos conocidos', () => {
    const label = component.metodoPagoLabel('enzona_wallet');
    expect(translationMock.translate).toHaveBeenCalledWith('checkout.success.enzonaWallet');
  });

  it('metodoPagoLabel debe retornar el método original si es desconocido', () => {
    const label = component.metodoPagoLabel('transfermovil');
    expect(label).toBe('transfermovil');
  });
});
