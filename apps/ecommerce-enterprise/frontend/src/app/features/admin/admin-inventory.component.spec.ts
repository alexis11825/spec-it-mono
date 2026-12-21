import { TestBed } from '@angular/core/testing';
import { AdminInventoryComponent } from './admin-inventory.component';
import { AdminService, AdminInventoryItem } from './admin.service';
import { PLATFORM_ID } from '@angular/core';

describe('AdminInventoryComponent', () => {
  let component: AdminInventoryComponent;
  let adminMock: { obtenerInventario: jest.Mock; sincronizarInventario: jest.Mock; reintentarSyncOdoo: jest.Mock; obtenerProductosMapa: jest.Mock };

  const mockItems: AdminInventoryItem[] = [
    { id: 1, productId: 10, stockDisponible: 5, stockReservado: 2, stockMinimo: 1 },
  ];

  beforeEach(() => {
    adminMock = {
      obtenerInventario: jest.fn().mockResolvedValue(mockItems),
      sincronizarInventario: jest.fn().mockResolvedValue({ message: 'ok', timestamp: '' }),
      reintentarSyncOdoo: jest.fn().mockResolvedValue({ message: 'ok', timestamp: '' }),
      obtenerProductosMapa: jest.fn().mockResolvedValue(new Map()),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminInventoryComponent,
        { provide: AdminService, useValue: adminMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminInventoryComponent);
  });

  afterEach(() => jest.restoreAllMocks());

  it('debe crearse', () => expect(component).toBeTruthy());

  it('debe cargar inventario al inicializar', async () => {
    await component.cargar();
    expect(adminMock.obtenerInventario).toHaveBeenCalled();
    expect(component.items()).toEqual(mockItems);
  });

  it('sincronizar debe llamar al servicio y recargar', async () => {
    await component.sincronizar();
    expect(adminMock.sincronizarInventario).toHaveBeenCalled();
    expect(adminMock.obtenerInventario).toHaveBeenCalled();
    expect(component.sincronizando()).toBe(false);
  });

  it('reintentar debe llamar al servicio y recargar', async () => {
    await component.reintentar();
    expect(adminMock.reintentarSyncOdoo).toHaveBeenCalled();
    expect(adminMock.obtenerInventario).toHaveBeenCalled();
    expect(component.sincronizando()).toBe(false);
  });

  it('sincronizar debe setear error si falla', async () => {
    adminMock.sincronizarInventario.mockRejectedValueOnce(new Error('sync fail'));
    await component.sincronizar();
    expect(component.error()).toBe('sync fail');
    expect(component.sincronizando()).toBe(false);
  });
});
