import { TestBed } from '@angular/core/testing';
import { WishlistComponent } from './wishlist.component';
import { CartService } from '../../core/services/cart.service';
import { SeoService } from '../../core/services/seo.service';
import { PLATFORM_ID, signal } from '@angular/core';

describe('WishlistComponent', () => {
  let component: WishlistComponent;
  let cartServiceMock: {
    wishlist: ReturnType<typeof signal<any[]>>;
    eliminarDeWishlist: jest.Mock;
    moverAlCarrito: jest.Mock;
  };
  let seoMock: { set: jest.Mock };

  beforeEach(() => {
    cartServiceMock = {
      wishlist: signal([]),
      eliminarDeWishlist: jest.fn(),
      moverAlCarrito: jest.fn(),
    };
    seoMock = { set: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        WishlistComponent,
        { provide: CartService, useValue: cartServiceMock },
        { provide: SeoService, useValue: seoMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(WishlistComponent);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe llamar SeoService.set en el constructor', () => {
    expect(seoMock.set).toHaveBeenCalledWith({
      title: 'Lista de Deseos',
      description: 'Los productos que te gustan, guardados para después.',
    });
  });

  describe('stockProducto', () => {
    it('debe retornar stockDisponible si está definido', () => {
      const producto = { stock: 10, stockDisponible: 5 };
      expect(component.stockProducto(producto)).toBe(5);
    });

    it('debe retornar stock si stockDisponible no está definido', () => {
      const producto = { stock: 10 };
      expect(component.stockProducto(producto)).toBe(10);
    });

    it('debe retornar 0 si stock es 0 y no hay stockDisponible', () => {
      const producto = { stock: 0 };
      expect(component.stockProducto(producto)).toBe(0);
    });

    it('debe preferir stockDisponible sobre stock', () => {
      const producto = { stock: 100, stockDisponible: 3 };
      expect(component.stockProducto(producto)).toBe(3);
    });
  });

  it('debe exponer cartService', () => {
    expect(component.cartService).toBe(cartServiceMock);
  });
});
