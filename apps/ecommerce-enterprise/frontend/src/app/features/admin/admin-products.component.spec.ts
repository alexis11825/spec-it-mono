import { TestBed } from '@angular/core/testing';
import { AdminProductsComponent } from './admin-products.component';
import { AdminService, AdminProduct } from './admin.service';
import { PLATFORM_ID } from '@angular/core';

describe('AdminProductsComponent', () => {
  let component: AdminProductsComponent;
  let adminMock: { obtenerProductos: jest.Mock };

  const mockProducts: AdminProduct[] = [
    { id: 1, odooId: 42, nombre: 'Mouse', precio: 25, currency: 'CUP', stock: 10, stockDisponible: 8, activo: true, createdAt: '', updatedAt: '' },
    { id: 2, nombre: 'Teclado', precio: 50, currency: 'CUP', stock: 0, activo: false, createdAt: '', updatedAt: '' },
  ];

  beforeEach(() => {
    adminMock = { obtenerProductos: jest.fn().mockResolvedValue(mockProducts) };

    TestBed.configureTestingModule({
      providers: [
        AdminProductsComponent,
        { provide: AdminService, useValue: adminMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminProductsComponent);
  });

  afterEach(() => jest.restoreAllMocks());

  it('debe crearse', () => expect(component).toBeTruthy());

  it('debe cargar productos al inicializar', async () => {
    await component.cargarProductos();
    expect(adminMock.obtenerProductos).toHaveBeenCalled();
    expect(component.productos()).toEqual(mockProducts);
    expect(component.cargando()).toBe(false);
  });

  it('debe setear error si falla la carga', async () => {
    adminMock.obtenerProductos.mockRejectedValueOnce(new Error('fallo'));
    await component.cargarProductos();
    expect(component.error()).toBe('fallo');
    expect(component.cargando()).toBe(false);
  });
});
