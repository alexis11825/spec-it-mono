import { TestBed } from '@angular/core/testing';
import { ProductDetailComponent } from './product-detail.component';
import { ProductService, Producto } from '../../core/services/product.service';
import { CartService } from '../../core/services/cart.service';
import { ToastrService } from '../../core/services/toastr.service';
import { AuthService } from '../../core/services/auth.service';
import { ReviewService } from '../../core/services/review.service';
import { SeoService } from '../../core/services/seo.service';
import { TranslationService } from '../../core/i18n';
import { signal, Subject } from '@angular/core';
import { ActivatedRoute, Router, ParamMap, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

describe('ProductDetailComponent', () => {
  let component: ProductDetailComponent;
  let productServiceMock: {
    productoSeleccionado: ReturnType<typeof signal<Producto | null>>;
    obtenerProducto: jest.Mock;
    productos: ReturnType<typeof signal<Producto[]>>;
  };
  let cartServiceMock: {
    agregar: jest.Mock;
    enWishlist: jest.Mock;
    toggleWishlist: jest.Mock;
  };
  let toastrMock: { exito: jest.Mock; error: jest.Mock; info: jest.Mock };
  let authMock: { autenticado: ReturnType<typeof signal<boolean>> };
  let seoMock: { set: jest.Mock };
  let translationMock: { translate: jest.Mock };

  const mockProducto: Producto = {
    id: 1,
    nombre: 'Café Cubano',
    descripcion: 'Café de altura',
    precio: 350,
    stock: 10,
    categoria: 'alimentos',
    calificacion: 4,
  };

  const paramMap$ = new BehaviorSubject<ParamMap>(convertToParamMap({ id: '1' }));

  beforeEach(() => {
    productServiceMock = {
      productoSeleccionado: signal(mockProducto),
      obtenerProducto: jest.fn(),
      productos: signal([]),
    };
    cartServiceMock = {
      agregar: jest.fn(),
      enWishlist: jest.fn().mockReturnValue(false),
      toggleWishlist: jest.fn(),
    };
    toastrMock = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
    authMock = { autenticado: signal(true) };
    seoMock = { set: jest.fn() };
    translationMock = { translate: jest.fn(key => key) };

    TestBed.configureTestingModule({
      providers: [
        { provide: ProductService, useValue: productServiceMock },
        { provide: CartService, useValue: cartServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: AuthService, useValue: authMock },
        { provide: ReviewService, useValue: { obtenerPorProducto: jest.fn() } },
        { provide: SeoService, useValue: seoMock },
        { provide: TranslationService, useValue: translationMock },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: paramMap$.asObservable() },
        },
        { provide: Router, useValue: { navigate: jest.fn() } },
      ],
    });

    component = TestBed.runInInjectionContext(() => new ProductDetailComponent());
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe exponer el producto seleccionado', () => {
    expect(component.producto()).toEqual(mockProducto);
  });

  it('debe tener cantidad inicial en 1', () => {
    expect(component.cantidad()).toBe(1);
  });

  it('debe llamar obtenerProducto con el ID de la ruta', () => {
    expect(productServiceMock.obtenerProducto).toHaveBeenCalledWith(1);
  });

  it('debe resetear imagen y cargar nuevo producto al cambiar de ruta', () => {
    productServiceMock.obtenerProducto.mockClear();
    component.imagenSeleccionada.set('old-image.jpg');

    paramMap$.next(convertToParamMap({ id: '2' }));

    expect(component.imagenSeleccionada()).toBeNull();
    expect(component.cantidad()).toBe(1);
    expect(productServiceMock.obtenerProducto).toHaveBeenCalledWith(2);
  });

  it('debe seleccionar la primera imagen cuando el producto se carga', () => {
    const prodWithImages: Producto = {
      ...mockProducto,
      imagen: 'main.jpg',
      imagenes: ['extra1.jpg', 'extra2.jpg'],
    };
    productServiceMock.productoSeleccionado.set(prodWithImages);

    TestBed.flushEffects();

    expect(component.imagenSeleccionada()).toBe('main.jpg');
  });

  it('incrementar debe aumentar la cantidad', () => {
    component.incrementar();
    expect(component.cantidad()).toBe(2);
  });

  it('decrementar debe disminuir la cantidad (mínimo 1)', () => {
    component.incrementar();
    component.decrementar();
    expect(component.cantidad()).toBe(1);
  });

  it('decrementar no debe bajar de 1', () => {
    component.decrementar();
    expect(component.cantidad()).toBe(1);
  });

  it('agregarAlCarrito debe llamar a cartService.agregar', () => {
    component.agregarAlCarrito(mockProducto);
    expect(cartServiceMock.agregar).toHaveBeenCalledWith(mockProducto, 1);
  });

  it('toggleWishlist debe delegar a cartService', () => {
    component.toggleWishlist(mockProducto);
    expect(cartServiceMock.toggleWishlist).toHaveBeenCalledWith(mockProducto);
  });
});
