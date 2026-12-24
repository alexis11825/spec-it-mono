import { TestBed } from '@angular/core/testing';
import { ProductListComponent } from './product-list.component';
import { ProductService, Producto } from '../../core/services/product.service';
import { CartService } from '../../core/services/cart.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { SeoService } from '../../core/services/seo.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { IProducto } from '../../core/interfaces';
import { signal, ChangeDetectorRef } from '@angular/core';

describe('ProductListComponent', () => {
  let component: ProductListComponent;
  let productServiceMock: {
    productos: ReturnType<typeof signal<Producto[]>>;
    cargando: ReturnType<typeof signal<boolean>>;
    categorias: ReturnType<typeof signal<string[]>>;
    productosPaginados: ReturnType<typeof signal<Producto[]>>;
    totalProductos: ReturnType<typeof signal<number>>;
    rangoPrecios: ReturnType<typeof signal<{ min: number; max: number }>>;
    paginaActual: ReturnType<typeof signal<number>>;
    totalPaginas: ReturnType<typeof signal<number>>;
    productoVistaRapida: ReturnType<typeof signal<Producto | null>>;
    cargarProductos: jest.Mock;
    filtrarCategoria: jest.Mock;
    buscar: jest.Mock;
    filtrarPrecio: jest.Mock;
    filtrarDisponibilidad: jest.Mock;
    cambiarPagina: jest.Mock;
    cambiarPorPagina: jest.Mock;
    abrirVistaRapida: jest.Mock;
    cerrarVistaRapida: jest.Mock;
  };
  let cartServiceMock: {
    agregar: jest.Mock;
    toggleWishlist: jest.Mock;
    enWishlist: jest.Mock;
  };
  let toastrMock: { exito: jest.Mock; error: jest.Mock };
  let authMock: { autenticado: ReturnType<typeof signal<boolean>> };
  let cdRefMock: { detectChanges: jest.Mock };

  const mockProducto: Producto = {
    id: 1, nombre: 'Laptop', descripcion: 'Laptop gamer', precio: 15000, stock: 10, categoria: 'Electrónica', calificacion: 4.5,
  };

  beforeEach(() => {
    productServiceMock = {
      productos: signal([]),
      cargando: signal(false),
      categorias: signal(['Electrónica', 'Accesorios']),
      productosPaginados: signal([mockProducto]),
      totalProductos: signal(1),
      rangoPrecios: signal({ min: 100, max: 20000 }),
      paginaActual: signal(1),
      totalPaginas: signal(1),
      productoVistaRapida: signal(null),
      cargarProductos: jest.fn(),
      filtrarCategoria: jest.fn(),
      buscar: jest.fn(),
      filtrarPrecio: jest.fn(),
      filtrarDisponibilidad: jest.fn(),
      cambiarPagina: jest.fn(),
      cambiarPorPagina: jest.fn(),
      abrirVistaRapida: jest.fn(),
      cerrarVistaRapida: jest.fn(),
    };
    cartServiceMock = {
      agregar: jest.fn(),
      toggleWishlist: jest.fn(),
      enWishlist: jest.fn().mockReturnValue(false),
    };
    toastrMock = { exito: jest.fn(), error: jest.fn() };
    authMock = { autenticado: signal(false) };
    cdRefMock = { detectChanges: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: ProductService, useValue: productServiceMock },
        { provide: CartService, useValue: cartServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: AuthService, useValue: authMock },
        { provide: SeoService, useValue: { set: jest.fn() } },
        { provide: AnalyticsService, useValue: { registrar: jest.fn() } },
        { provide: ChangeDetectorRef, useValue: cdRefMock },
      ],
    });

    component = TestBed.runInInjectionContext(() => new ProductListComponent());
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  describe('productosOrdenados', () => {
    const prodA: Producto = { id: 1, nombre: 'A', descripcion: '', precio: 100, stock: 5, calificacion: 3 };
    const prodB: Producto = { id: 2, nombre: 'B', descripcion: '', precio: 200, stock: 5, calificacion: 5 };

    it('debe ordenar por precio ascendente', () => {
      productServiceMock.productosPaginados = signal([prodB, prodA]);
      component.ordenarPor = 'price-asc';

      const result = component.productosOrdenados();

      expect(result[0].precio).toBeLessThanOrEqual(result[1].precio);
    });

    it('debe ordenar por precio descendente', () => {
      productServiceMock.productosPaginados = signal([prodA, prodB]);
      component.ordenarPor = 'price-desc';

      const result = component.productosOrdenados();

      expect(result[0].precio).toBeGreaterThanOrEqual(result[1].precio);
    });

    it('debe ordenar por calificación', () => {
      productServiceMock.productosPaginados = signal([prodA, prodB]);
      component.ordenarPor = 'rating';

      const result = component.productosOrdenados();

      expect(result[0].calificacion!).toBeGreaterThanOrEqual(result[1].calificacion!);
    });
  });

  describe('stockProducto', () => {
    it('debe retornar stockDisponible si existe', () => {
      const prod = { ...mockProducto, stockDisponible: 5 };
      expect(component.stockProducto(prod)).toBe(5);
    });

    it('debe usar stock si no hay stockDisponible', () => {
      expect(component.stockProducto(mockProducto)).toBe(10);
    });
  });

  describe('agregarAlCarrito', () => {
    it('debe agregar producto y mostrar toastr', () => {
      component.agregarAlCarrito(mockProducto);

      expect(cartServiceMock.agregar).toHaveBeenCalledWith(mockProducto);
      expect(toastrMock.exito).toHaveBeenCalledWith(expect.stringContaining('Laptop'));
    });
  });

  describe('toggleWishlist', () => {
    it('debe llamar toggleWishlist del servicio', () => {
      cartServiceMock.enWishlist.mockReturnValue(true);
      component.toggleWishlist(mockProducto);

      expect(cartServiceMock.toggleWishlist).toHaveBeenCalledWith(mockProducto);
    });
  });

  describe('alBuscar', () => {
    it('debe llamar buscar del servicio', () => {
      component.terminoBusqueda = 'Laptop';
      component.alBuscar();

      expect(productServiceMock.buscar).toHaveBeenCalledWith('Laptop');
    });
  });

  describe('alFiltrar', () => {
    it('debe aplicar todos los filtros', () => {
      component.categoriaSeleccionada = 'Electrónica';
      component.terminoBusqueda = 'Laptop';
      component.precioMin = 100;
      component.precioMax = 5000;

      component.alFiltrar();

      expect(productServiceMock.filtrarCategoria).toHaveBeenCalledWith('Electrónica');
      expect(productServiceMock.buscar).toHaveBeenCalledWith('Laptop');
      expect(productServiceMock.filtrarPrecio).toHaveBeenCalledWith(100, 5000);
    });
  });

  describe('limpiarFiltros', () => {
    it('debe resetear todos los filtros', () => {
      component.categoriaSeleccionada = 'Electrónica';
      component.terminoBusqueda = 'test';
      component.precioMin = 100;
      component.precioMax = 5000;
      component.soloDisponibles = true;

      component.limpiarFiltros();

      expect(component.categoriaSeleccionada).toBe('');
      expect(component.terminoBusqueda).toBe('');
      expect(component.precioMin).toBeNull();
      expect(component.precioMax).toBeNull();
      expect(component.soloDisponibles).toBe(false);
      expect(productServiceMock.filtrarCategoria).toHaveBeenCalledWith(null);
    });
  });

  describe('hayFiltrosActivos', () => {
    it('debe retornar false si no hay filtros', () => {
      expect(component.hayFiltrosActivos()).toBe(false);
    });

    it('debe retornar true si hay filtros', () => {
      component.categoriaSeleccionada = 'Electrónica';
      expect(component.hayFiltrosActivos()).toBe(true);
    });
  });

  describe('etiquetas', () => {
    it('textoEtiqueta debe retornar textos correctos', () => {
      expect(component.textoEtiqueta('oferta')).toContain('Oferta');
      expect(component.textoEtiqueta('nuevo')).toContain('Nuevo');
      expect(component.textoEtiqueta('popular')).toContain('Popular');
    });

    it('claseEtiqueta debe retornar clases correctas', () => {
      expect(component.claseEtiqueta('oferta')).toContain('bg-red');
      expect(component.claseEtiqueta('nuevo')).toContain('bg-emerald');
      expect(component.claseEtiqueta('popular')).toContain('bg-blue');
    });
  });

  describe('paginación', () => {
    it('cambiarPagina debe delegar al servicio', () => {
      component.cambiarPagina(2);
      expect(productServiceMock.cambiarPagina).toHaveBeenCalledWith(2);
    });

    it('cambiarPorPagina debe delegar al servicio', () => {
      component.cambiarPorPagina(24);
      expect(productServiceMock.cambiarPorPagina).toHaveBeenCalledWith(24);
      expect(component.porPaginaSeleccionado).toBe(24);
    });

    it('paginasVisibles debe calcular paginas', () => {
      productServiceMock.paginaActual = signal(1);
      productServiceMock.totalPaginas = signal(5);

      const paginas = component.paginasVisibles();

      expect(paginas.length).toBeGreaterThan(0);
      expect(paginas[0]).toBeGreaterThanOrEqual(1);
    });
  });

  describe('vista rápida', () => {
    it('abrirVistaRapida debe delegar al servicio', () => {
      component.abrirVistaRapida(mockProducto);
      expect(productServiceMock.abrirVistaRapida).toHaveBeenCalledWith(mockProducto);
    });

    it('cerrarVistaRapida debe delegar al servicio', () => {
      component.cerrarVistaRapida();
      expect(productServiceMock.cerrarVistaRapida).toHaveBeenCalled();
    });

    it('expone la señal productoVistaRapida del servicio', () => {
      expect(component.productoVistaRapida).toBe(productServiceMock.productoVistaRapida);
    });
  });

  describe('características del producto', () => {
    it('imagenProducto prefiere imagen y cae a imagenes', () => {
      expect(component.imagenProducto({ ...mockProducto, imagen: 'a.jpg', imagenes: ['b.jpg'] })).toBe('a.jpg');
      expect(component.imagenProducto({ ...mockProducto, imagen: undefined, imagenes: ['b.jpg'] })).toBe('b.jpg');
      expect(component.imagenProducto({ ...mockProducto, imagen: undefined, imagenes: undefined })).toBeUndefined();
    });

    it('especificacionesProducto devuelve pares clave-valor o vacío', () => {
      expect(component.especificacionesProducto({ ...mockProducto, especificaciones: { Color: 'Negro', RAM: '16GB' } }))
        .toEqual([['Color', 'Negro'], ['RAM', '16GB']]);
      expect(component.especificacionesProducto(mockProducto)).toEqual([]);
    });
  });

  describe('filtros y estado adicional', () => {
    it('categorias usa fallback cuando el servicio no tiene categorías', () => {
      productServiceMock.categorias = signal([]);
      expect(component.categorias).toContain('Electrónica');
      expect(component.categorias.length).toBeGreaterThan(0);
    });

    it('rangoPrecios delega al servicio', () => {
      expect(component.rangoPrecios).toEqual({ min: 100, max: 20000 });
    });

    it('alFiltrarDisponibilidad delega al servicio', () => {
      component.soloDisponibles = true;
      component.alFiltrarDisponibilidad();
      expect(productServiceMock.filtrarDisponibilidad).toHaveBeenCalledWith(true);
    });

    it('onPrecioMinChange y onPrecioMaxChange actualizan y filtran', () => {
      component.onPrecioMinChange(50);
      expect(component.precioMin).toBe(50);
      expect(productServiceMock.filtrarPrecio).toHaveBeenLastCalledWith(50, null);
      component.onPrecioMaxChange(500);
      expect(component.precioMax).toBe(500);
      expect(productServiceMock.filtrarPrecio).toHaveBeenLastCalledWith(50, 500);
    });

    it('los effects ejecutan detectChanges al cambiar las señales', () => {
      (TestBed as unknown as { flushEffects: () => void }).flushEffects();
      expect(cdRefMock.detectChanges).toHaveBeenCalled();
    });
  });
});
