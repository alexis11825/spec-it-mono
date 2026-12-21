import { TestBed } from '@angular/core/testing';
import { CheckoutCancelComponent } from './checkout-cancel.component';
import { CartService } from '../../core/services/cart.service';
import { PaymentService } from '../../core/services/payment.service';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { ActivatedRoute } from '@angular/router';

describe('CheckoutCancelComponent', () => {
  let component: CheckoutCancelComponent;
  let cartServiceMock: { vacio: ReturnType<typeof signal<boolean>> };
  let paymentServiceMock: { obtenerPagoPorOrden: jest.Mock };
  let routerMock: { navigate: jest.Mock };

  beforeEach(() => {
    cartServiceMock = { vacio: signal(false) };
    paymentServiceMock = { obtenerPagoPorOrden: jest.fn().mockResolvedValue(null) };
    routerMock = { navigate: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: CartService, useValue: cartServiceMock },
        { provide: PaymentService, useValue: paymentServiceMock },
        { provide: Router, useValue: routerMock },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (key: string) => null,
              },
            },
          },
        },
      ],
    });

    component = TestBed.runInInjectionContext(() => new CheckoutCancelComponent());
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('modo debe ser "verificando" cuando consultandoPago es true', () => {
    component.consultandoPago.set(true);
    expect(component.modo()).toBe('verificando');
  });

  it('modo debe ser "verificando" cuando pollingActivo es true', () => {
    component.pollingActivo.set(true);
    expect(component.modo()).toBe('verificando');
  });

  it('modo debe ser "fallido" para estado failed', () => {
    component.estadoPago.set({ found: true, status: 'failed', method: 'enzona_wallet', amount: 200, currency: 'CUP' });
    expect(component.modo()).toBe('fallido');
  });

  it('modo debe ser "cancelado" por defecto (sin estado terminal ni loading)', () => {
    expect(component.modo()).toBe('cancelado');
  });

  it('codigoGateway y transactionIdGateway deben actualizarse desde query params', async () => {
    const activateRouteWithGateway = {
      snapshot: {
        queryParamMap: {
          get: (key: string) => {
            if (key === 'status') return 'failed';
            if (key === 'transactionId') return 'tx456';
            return null;
          },
        },
      },
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: CartService, useValue: cartServiceMock },
        { provide: PaymentService, useValue: paymentServiceMock },
        { provide: Router, useValue: routerMock },
        { provide: ActivatedRoute, useValue: activateRouteWithGateway },
      ],
    });
    component = TestBed.runInInjectionContext(() => new CheckoutCancelComponent());
    await component.ngOnInit();
    expect(component.codigoGateway()).toBe('failed');
    expect(component.transactionIdGateway()).toBe('tx456');
  });

  it('debe llamar obtenerPagoPorOrden si hay orderId en query params', async () => {
    const activateRouteWithOrder = {
      snapshot: {
        queryParamMap: {
          get: (key: string) => {
            if (key === 'orden') return '123';
            return null;
          },
        },
      },
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: CartService, useValue: cartServiceMock },
        { provide: PaymentService, useValue: paymentServiceMock },
        { provide: Router, useValue: routerMock },
        { provide: ActivatedRoute, useValue: activateRouteWithOrder },
      ],
    });
    component = TestBed.runInInjectionContext(() => new CheckoutCancelComponent());
    await component.ngOnInit();
    expect(paymentServiceMock.obtenerPagoPorOrden).toHaveBeenCalledWith(123);
  });

  it('debe navegar a /checkout/success si backend devuelve completed (defensivo)', async () => {
    paymentServiceMock.obtenerPagoPorOrden.mockResolvedValue({
      found: true,
      status: 'completed',
      method: 'enzona_wallet',
      amount: 100,
      currency: 'CUP',
    });
    const activateRouteWithOrder = {
      snapshot: {
        queryParamMap: {
          get: (key: string) => {
            if (key === 'orden') return '456';
            return null;
          },
        },
      },
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: CartService, useValue: cartServiceMock },
        { provide: PaymentService, useValue: paymentServiceMock },
        { provide: Router, useValue: routerMock },
        { provide: ActivatedRoute, useValue: activateRouteWithOrder },
      ],
    });
    component = TestBed.runInInjectionContext(() => new CheckoutCancelComponent());
    await component.ngOnInit();
    // La redirección se hace vía router.navigate internamente
    expect(routerMock.navigate).toHaveBeenCalledWith(['/checkout/success'], { queryParams: { orden: '456' } });
  });

  it('debe detener polling en ngOnDestroy', () => {
    component.ngOnDestroy();
    expect(component.pollingActivo()).toBe(false);
  });

  it('reintentar debe navegar a /checkout si el carrito no está vacío', () => {
    cartServiceMock.vacio = signal(false);
    component.reintentar();
    expect(routerMock.navigate).toHaveBeenCalledWith(['/checkout']);
  });

  it('reintentar debe navegar a / si el carrito está vacío', () => {
    cartServiceMock.vacio = signal(true);
    component.reintentar();
    expect(routerMock.navigate).toHaveBeenCalledWith(['/']);
  });
});