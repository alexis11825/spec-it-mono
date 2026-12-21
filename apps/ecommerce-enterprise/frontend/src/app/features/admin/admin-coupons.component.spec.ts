import { TestBed } from '@angular/core/testing';
import { AdminCouponsComponent } from './admin-coupons.component';
import { AdminService, AdminCoupon } from './admin.service';
import { PLATFORM_ID } from '@angular/core';

describe('AdminCouponsComponent', () => {
  let component: AdminCouponsComponent;
  let adminMock: { obtenerCupones: jest.Mock; crearCupon: jest.Mock; eliminarCupon: jest.Mock };

  const mockCoupons: AdminCoupon[] = [
    { id: 1, code: 'SAVE10', discountPercent: 10 },
  ];

  beforeEach(() => {
    adminMock = {
      obtenerCupones: jest.fn().mockResolvedValue(mockCoupons),
      crearCupon: jest.fn().mockResolvedValue({}),
      eliminarCupon: jest.fn().mockResolvedValue(undefined),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminCouponsComponent,
        { provide: AdminService, useValue: adminMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminCouponsComponent);
  });

  afterEach(() => jest.restoreAllMocks());

  it('debe crearse', () => expect(component).toBeTruthy());

  it('debe cargar cupones al inicializar', async () => {
    await component.cargarCupones();
    expect(adminMock.obtenerCupones).toHaveBeenCalled();
    expect(component.cupones()).toEqual(mockCoupons);
  });

  it('abrirCrear debe mostrar formulario y resetear campos', () => {
    component.abrirCrear();
    expect(component.mostrarFormulario()).toBe(true);
    expect(component.formCode).toBe('');
    expect(component.formDiscount).toBe(10);
  });

  it('cerrarFormulario debe ocultar formulario', () => {
    component.mostrarFormulario.set(true);
    component.cerrarFormulario();
    expect(component.mostrarFormulario()).toBe(false);
    expect(component.formularioError()).toBeNull();
  });

  it('guardar debe crear cupón y recargar lista', async () => {
    component.formCode = 'NEW20';
    component.formDiscount = 20;
    component.formDescription = 'Desc';
    component.formMinOrder = 50;
    component.formFreeShipping = true;

    await component.guardar();

    expect(adminMock.crearCupon).toHaveBeenCalledWith(expect.objectContaining({
      code: 'NEW20', discountPercent: 20, freeShipping: true,
    }));
    expect(component.mostrarFormulario()).toBe(false);
  });

  it('guardar debe setear formularioError si falla', async () => {
    adminMock.crearCupon.mockRejectedValueOnce(new Error('duplicado'));
    component.formCode = 'DUP';
    component.formDiscount = 10;

    await component.guardar();
    expect(component.formularioError()).toBe('duplicado');
  });
});
