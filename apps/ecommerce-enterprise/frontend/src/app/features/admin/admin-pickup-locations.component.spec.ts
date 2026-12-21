import { TestBed } from '@angular/core/testing';
import { AdminPickupLocationsComponent } from './admin-pickup-locations.component';
import { AdminService, AdminPickupLocation } from './admin.service';
import { PLATFORM_ID } from '@angular/core';

describe('AdminPickupLocationsComponent', () => {
  let component: AdminPickupLocationsComponent;
  let adminMock: { obtenerPuntosRecogidaTodos: jest.Mock; crearPuntoRecogida: jest.Mock; actualizarPuntoRecogida: jest.Mock };

  const mockPuntos: AdminPickupLocation[] = [
    { id: 1, nombre: 'Tienda Central', direccion: 'Calle 23', municipio: 'Plaza', provincia: 'Habana', activo: true },
  ];

  beforeEach(() => {
    adminMock = {
      obtenerPuntosRecogidaTodos: jest.fn().mockResolvedValue(mockPuntos),
      crearPuntoRecogida: jest.fn().mockResolvedValue({}),
      actualizarPuntoRecogida: jest.fn().mockResolvedValue({}),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminPickupLocationsComponent,
        { provide: AdminService, useValue: adminMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminPickupLocationsComponent);
  });

  afterEach(() => jest.restoreAllMocks());

  it('debe crearse', () => expect(component).toBeTruthy());

  it('debe cargar puntos al inicializar', async () => {
    await component.cargar();
    expect(adminMock.obtenerPuntosRecogidaTodos).toHaveBeenCalled();
    expect(component.puntos()).toEqual(mockPuntos);
  });

  it('abrirCrear debe mostrar formulario', () => {
    component.abrirCrear();
    expect(component.mostrarFormulario()).toBe(true);
    expect(component.formNombre).toBe('');
  });

  it('cerrarFormulario debe ocultar formulario', () => {
    component.mostrarFormulario.set(true);
    component.cerrarFormulario();
    expect(component.mostrarFormulario()).toBe(false);
  });

  it('guardar debe validar campos obligatorios', async () => {
    component.formNombre = '';
    component.formDireccion = '';
    component.formProvincia = '';
    await component.guardar();
    expect(component.formularioError()).toBe('Nombre, dirección y provincia son obligatorios');
    expect(adminMock.crearPuntoRecogida).not.toHaveBeenCalled();
  });

  it('guardar debe crear punto y cerrar formulario', async () => {
    component.abrirCrear();
    component.formNombre = 'Nueva';
    component.formDireccion = 'Calle 1';
    component.formMunicipio = 'Plaza';
    component.formProvincia = 'Habana';

    await component.guardar();
    expect(adminMock.crearPuntoRecogida).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Nueva', activo: true }));
    expect(component.mostrarFormulario()).toBe(false);
  });

  it('editar debe precargar el formulario y guardar con PATCH', async () => {
    component.editar(mockPuntos[0]);
    expect(component.modoEdicion()).toBe(true);
    expect(component.formNombre).toBe('Tienda Central');

    await component.guardar();
    expect(adminMock.actualizarPuntoRecogida).toHaveBeenCalledWith(1, expect.objectContaining({ nombre: 'Tienda Central' }));
    expect(adminMock.crearPuntoRecogida).not.toHaveBeenCalled();
  });

  it('toggleActivo debe actualizar punto con activo invertido', async () => {
    const punto = mockPuntos[0];
    await component.toggleActivo(punto);
    expect(adminMock.actualizarPuntoRecogida).toHaveBeenCalledWith(1, { activo: false });
  });
});
