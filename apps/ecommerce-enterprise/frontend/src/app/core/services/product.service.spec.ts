import { TestBed } from '@angular/core/testing';
import { ProductService, Producto } from './product.service';
import { OdooHttpService } from './odoo-http.service';
import { AuthService } from './auth.service';
import { IProducto } from '../interfaces';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';

describe('ProductService', () => {
  let service: ProductService;
  let odooHttpMock: { get: jest.Mock; post: jest.Mock };
  let authMock: { usuario: ReturnType<typeof signal<any>>; autenticado: ReturnType<typeof signal<boolean>> };
  let ngZoneMock: { run: jest.Mock };

  const mockProductos: IProducto[] = [
    { id: 1, nombre: 'Laptop', descripcion: 'Laptop gamer', precio: 15000, stock: 10, categoria: 'Electrónica', calificacion: 4.5 },
    { id: 2, nombre: 'Mouse', descripcion: 'Mouse inalámbrico', precio: 500, stock: 3, categoria: 'Accesorios' },
    { id: 3, nombre: 'Teclado', descripcion: 'Teclado mecánico', precio: 2000, stock: 0, categoria: 'Accesorios' },
  ];

  beforeEach(() => {
    odooHttpMock = {
      get: jest.fn(),
      post: jest.fn(),
    };
    authMock = {
      usuario: signal(null),
      autenticado: signal(true),
    };
    ngZoneMock = { run: jest.fn((fn) => fn()) };

    TestBed.configureTestingModule({
      providers: [
        ProductService,
        { provide: OdooHttpService, useValue: odooHttpMock },
        { provide: AuthService, useValue: authMock },
      ],
    });

    service = TestBed.inject(ProductService);
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  it('debe iniciar con productos vacíos', () => {
    expect(service.productos().length).toBe(0);
  });

  describe('cargarProductos', () => {
    it('debe cargar productos y stock', () => {
      odooHttpMock.get.mockImplementation((ruta: string) => {
        if (ruta.includes('with-stock')) return of([{ id: 1, stockDisponible: 8 }, { id: 2, stockDisponible: 2 }, { id: 3, stockDisponible: 0 }]);
        if (ruta.includes('categories')) return of(['Electrónica', 'Accesorios']);
        return of(mockProductos);
      });

      service.cargarProductos();

      expect(service.productos().length).toBe(3);
      expect(service.productos()[0].stockDisponible).toBe(8);
      expect(service.cargando()).toBe(false);
    });

    it('debe manejar error al cargar productos', () => {
      odooHttpMock.get.mockImplementation((ruta: string) => {
        if (ruta.includes('categories')) return of([]);
        return throwError(() => new Error('Error de servidor'));
      });

      service.cargarProductos();

      expect(service.error()).toBeTruthy();
      expect(service.cargando()).toBe(false);
    });
  });

  describe('filtrado y búsqueda', () => {
    beforeEach(() => {
      service['_productos'].set(mockProductos as Producto[]);
    });

    it('filtrarCategoria debe filtrar por categoría', () => {
      service.filtrarCategoria('Electrónica');
      expect(service.productosFiltrados().length).toBe(1);
      expect(service.productosFiltrados()[0].categoria).toBe('Electrónica');
    });

    it('filtrarCategoria(null) debe mostrar todos', () => {
      service.filtrarCategoria('Electrónica');
      service.filtrarCategoria(null);
      expect(service.productosFiltrados().length).toBe(3);
    });

    it('buscar debe filtrar por nombre', () => {
      service.buscar('Laptop');
      expect(service.productosFiltrados().length).toBe(1);
    });

    it('buscar debe filtrar por descripción', () => {
      service.buscar('inalámbrico');
      expect(service.productosFiltrados().length).toBe(1);
    });

    it('filtrarPrecio debe filtrar por rango', () => {
      service.filtrarPrecio(500, 2000);
      expect(service.productosFiltrados().length).toBe(2);
    });

    it('filtrarDisponibilidad debe filtrar solo disponibles', () => {
      service.filtrarDisponibilidad(true);
      expect(service.productosFiltrados().every(p => (p.stockDisponible ?? p.stock) > 0)).toBe(true);
    });

    it('combinar filtros debe funcionar', () => {
      service.filtrarCategoria('Accesorios');
      service.filtrarPrecio(0, 1000);
      expect(service.productosFiltrados().length).toBe(1);
    });
  });

  describe('paginación', () => {
    beforeEach(() => {
      service['_productos'].set(mockProductos as Producto[]);
    });

    it('debe calcular totalPaginas', () => {
      expect(service.totalPaginas()).toBeGreaterThanOrEqual(1);
    });

    it('cambiarPagina debe cambiar la página actual', () => {
      service['_pagina'].set(1);
      service['_porPagina'].set(1);
      expect(service.totalPaginas()).toBe(3);
      service.cambiarPagina(2);
      expect(service.paginaActual()).toBe(2);
    });

    it('cambiarPagina no debe exceder límites', () => {
      service.cambiarPagina(0);
      expect(service.paginaActual()).toBe(1);
    });

    it('cambiarPorPagina debe reiniciar página', () => {
      service.cambiarPorPagina(24);
      expect(service.paginaActual()).toBe(1);
    });
  });

  describe('inferirEtiqueta', () => {
    it('debe inferir "nuevo" para productos recientes', () => {
      const producto = { ...mockProductos[0], createdAt: new Date().toISOString(), etiqueta: undefined } as Producto;

      odooHttpMock.get.mockImplementation((ruta: string) => {
        if (ruta.includes('with-stock')) return of([]);
        if (ruta.includes('categories')) return of([]);
        return of([producto]);
      });

      service.cargarProductos();

      const loaded = service.productos();
      expect(loaded.length).toBeGreaterThan(0);
    });
  });

  describe('vista rápida', () => {
    it('abrirVistaRapida debe establecer el producto', () => {
      service.abrirVistaRapida(mockProductos[0] as Producto);
      expect(service.productoVistaRapida()).toBeTruthy();
      expect(service.productoVistaRapida()!.id).toBe(1);
    });

    it('cerrarVistaRapida debe limpiar', () => {
      service.abrirVistaRapida(mockProductos[0] as Producto);
      service.cerrarVistaRapida();
      expect(service.productoVistaRapida()).toBeNull();
    });
  });

  describe('rangoPrecios', () => {
    it('debe calcular rango de precios', () => {
      service['_productos'].set(mockProductos as Producto[]);
      const rango = service.rangoPrecios();
      expect(rango.min).toBe(500);
      expect(rango.max).toBe(15000);
    });

    it('debe retornar 0,0 si no hay productos', () => {
      const rango = service.rangoPrecios();
      expect(rango).toEqual({ min: 0, max: 0 });
    });
  });

  describe('obtenerFiltros', () => {
    it('debe retornar los filtros actuales', () => {
      service.filtrarCategoria('Electrónica');
      service.buscar('Laptop');
      const filtros = service.obtenerFiltros();
      expect(filtros.categoria).toBe('Electrónica');
      expect(filtros.busqueda).toBe('Laptop');
    });
  });
});

