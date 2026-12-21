import { TestBed } from '@angular/core/testing';
import { AdminReviewsComponent } from './admin-reviews.component';
import { AdminProduct, AdminReview, AdminService } from './admin.service';
import { PLATFORM_ID } from '@angular/core';

describe('AdminReviewsComponent', () => {
  let component: AdminReviewsComponent;
  let adminMock: {
    obtenerTodasResenas: jest.Mock;
    eliminarResena: jest.Mock;
    obtenerProductosMapa: jest.Mock;
  };

  const mockReviews: AdminReview[] = [
    { id: 1, productId: 5, nombreProducto: 'Laptop HP', usuarioId: 2, nombreUsuario: 'Ana', calificacion: 5, comentario: 'Excelente', createdAt: '2026-01-01T00:00:00Z' },
    { id: 2, productId: 7, nombreProducto: 'Mouse Logitech', usuarioId: 3, nombreUsuario: 'Luis', calificacion: 2, comentario: 'Regular', createdAt: '2026-01-02T00:00:00Z' },
  ];

  const mockProductos = new Map<number, AdminProduct>([
    [5, { id: 5, nombre: 'Laptop HP', precio: 100, currency: 'CUP', stock: 1, activo: true, createdAt: '', updatedAt: '' }],
    [7, { id: 7, nombre: 'Mouse Logitech', precio: 10, currency: 'CUP', stock: 1, activo: true, createdAt: '', updatedAt: '' }],
  ]);

  beforeEach(() => {
    adminMock = {
      obtenerTodasResenas: jest.fn().mockResolvedValue(mockReviews),
      eliminarResena: jest.fn().mockResolvedValue(undefined),
      obtenerProductosMapa: jest.fn().mockResolvedValue(mockProductos),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminReviewsComponent,
        { provide: AdminService, useValue: adminMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminReviewsComponent);
  });

  afterEach(() => jest.restoreAllMocks());

  it('debe crearse', () => expect(component).toBeTruthy());

  it('cargar debe traer todas las reseñas y los productos para filtrar', async () => {
    await component.cargar();
    expect(adminMock.obtenerTodasResenas).toHaveBeenCalled();
    expect(component.resenas()).toEqual(mockReviews);
    expect(component.resenasFiltradas()).toEqual(mockReviews);
    expect(component.productos().map(p => p.nombre)).toEqual(['Laptop HP', 'Mouse Logitech']);
    expect(component.cargando()).toBe(false);
  });

  it('debe setear error si falla la carga', async () => {
    adminMock.obtenerTodasResenas.mockRejectedValueOnce(new Error('fail'));
    await component.cargar();
    expect(component.error()).toBe('fail');
    expect(component.cargando()).toBe(false);
  });

  it('aplicarFiltro debe filtrar por producto seleccionado', async () => {
    await component.cargar();
    component.productoSeleccionado = '5';
    component.aplicarFiltro();
    expect(component.resenasFiltradas()).toEqual([mockReviews[0]]);
  });

  it('aplicarFiltro debe buscar por nombre de producto, usuario o comentario', async () => {
    await component.cargar();

    component.busqueda = 'logitech';
    component.aplicarFiltro();
    expect(component.resenasFiltradas()).toEqual([mockReviews[1]]);

    component.busqueda = 'ana';
    component.aplicarFiltro();
    expect(component.resenasFiltradas()).toEqual([mockReviews[0]]);

    component.busqueda = 'regular';
    component.aplicarFiltro();
    expect(component.resenasFiltradas()).toEqual([mockReviews[1]]);
  });

  it('eliminar debe quitarla de la lista', async () => {
    await component.cargar();
    jest.spyOn(window, 'confirm').mockReturnValue(true);

    await component.eliminar(1);

    expect(adminMock.eliminarResena).toHaveBeenCalledWith(1);
    expect(component.resenas()).toEqual([mockReviews[1]]);
    expect(component.resenasFiltradas()).toEqual([mockReviews[1]]);
  });

  it('eliminar no debe llamar al servicio si se cancela', async () => {
    await component.cargar();
    jest.spyOn(window, 'confirm').mockReturnValue(false);

    await component.eliminar(1);

    expect(adminMock.eliminarResena).not.toHaveBeenCalled();
  });

  it('debe setear error si falla eliminar', async () => {
    await component.cargar();
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    adminMock.eliminarResena.mockRejectedValueOnce(new Error('denied'));

    await component.eliminar(1);

    expect(component.error()).toBe('denied');
  });
});
