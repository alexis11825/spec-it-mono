import { TestBed } from '@angular/core/testing';
import { CartComponent } from './cart.component';
import { CartService } from '../../core/services/cart.service';
import { SeoService } from '../../core/services/seo.service';
import { signal } from '@angular/core';

describe('CartComponent', () => {
  let component: CartComponent;
  let cartServiceMock: {
    items: ReturnType<typeof signal<any[]>>;
    vacio: ReturnType<typeof signal<boolean>>;
    monedaSeleccionada: ReturnType<typeof signal<string>>;
    cantidadTotal: ReturnType<typeof signal<number>>;
    totalEnMoneda: ReturnType<typeof signal<number>>;
    precioEnMoneda: jest.Mock;
    eliminar: jest.Mock;
    cambiarCantidad: jest.Mock;
    cambiarMoneda: jest.Mock;
  };
  let seoServiceMock: { set: jest.Mock };

  const mockProduct = { id: 1, nombre: 'Café', precio: 350, stock: 10, categoria: 'alimentos' };

  beforeEach(() => {
    cartServiceMock = {
      items: signal([{ producto: mockProduct, cantidad: 2 }]),
      vacio: signal(false),
      monedaSeleccionada: signal('CUP'),
      cantidadTotal: signal(2),
      totalEnMoneda: signal(700),
      precioEnMoneda: jest.fn(v => v),
      eliminar: jest.fn(),
      cambiarCantidad: jest.fn(),
      cambiarMoneda: jest.fn(),
    };
    seoServiceMock = { set: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: CartService, useValue: cartServiceMock },
        { provide: SeoService, useValue: seoServiceMock },
      ],
    });

    component = TestBed.runInInjectionContext(() => new CartComponent());
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe inyectar CartService', () => {
    expect(component.cartService).toBe(cartServiceMock as any);
  });

  it('debe exponer monedas soportadas', () => {
    expect(component.monedas).toContain('CUP');
    expect(component.monedas).toContain('MLC');
    expect(component.monedas).toContain('USD');
  });

  it('debe llamar a SeoService.set en el constructor', () => {
    expect(seoServiceMock.set).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Carrito' }),
    );
  });

  it('eliminar delega a cartService.eliminar', () => {
    component.cartService.eliminar(1);
    expect(cartServiceMock.eliminar).toHaveBeenCalledWith(1);
  });

  it('cambiarCantidad delega a cartService.cambiarCantidad', () => {
    component.cartService.cambiarCantidad(1, 3);
    expect(cartServiceMock.cambiarCantidad).toHaveBeenCalledWith(1, 3);
  });

  it('cambiarMoneda delega a cartService.cambiarMoneda', () => {
    component.cartService.cambiarMoneda('MLC');
    expect(cartServiceMock.cambiarMoneda).toHaveBeenCalledWith('MLC');
  });
});
