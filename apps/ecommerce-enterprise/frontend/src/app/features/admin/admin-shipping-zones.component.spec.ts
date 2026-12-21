import { TestBed } from '@angular/core/testing';
import { AdminShippingZonesComponent } from './admin-shipping-zones.component';
import { AdminService, AdminShippingZone, AdminShippingLocalidad } from './admin.service';
import { PLATFORM_ID } from '@angular/core';

describe('AdminShippingZonesComponent', () => {
  let component: AdminShippingZonesComponent;
  let adminMock: {
    obtenerZonasEnvio: jest.Mock;
    crearZonaEnvio: jest.Mock;
    actualizarZonaEnvio: jest.Mock;
    eliminarZonaEnvio: jest.Mock;
    obtenerLocalidadesEnvio: jest.Mock;
    crearLocalidadEnvio: jest.Mock;
    actualizarLocalidadEnvio: jest.Mock;
    eliminarLocalidadEnvio: jest.Mock;
  };

  const mockZona: AdminShippingZone = {
    id: 1,
    nombre: 'Habana',
    provincias: ['La Habana', 'Artemisa'],
    tarifaFija: 350,
    envioGratisDesde: 5000,
    tarifaPorKg: null,
    metodosEnvio: ['mensajeria', 'punto'],
    activo: true,
  };

  const mockLocalidad: AdminShippingLocalidad = {
    id: 1,
    provincia: 'Isla de la Juventud',
    municipio: 'Isla de la Juventud',
    nombre: 'Nueva Gerona',
    tarifaFija: 100,
    activo: true,
  };

  beforeEach(() => {
    adminMock = {
      obtenerZonasEnvio: jest.fn().mockResolvedValue([mockZona]),
      crearZonaEnvio: jest.fn().mockResolvedValue({}),
      actualizarZonaEnvio: jest.fn().mockResolvedValue({}),
      eliminarZonaEnvio: jest.fn().mockResolvedValue(undefined),
      obtenerLocalidadesEnvio: jest.fn().mockResolvedValue([mockLocalidad]),
      crearLocalidadEnvio: jest.fn().mockResolvedValue({}),
      actualizarLocalidadEnvio: jest.fn().mockResolvedValue({}),
      eliminarLocalidadEnvio: jest.fn().mockResolvedValue(undefined),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminShippingZonesComponent,
        { provide: AdminService, useValue: adminMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminShippingZonesComponent);
  });

  afterEach(() => jest.restoreAllMocks());

  it('debe crearse', () => expect(component).toBeTruthy());

  it('debe cargar zonas al inicializar', async () => {
    await component.cargar();
    expect(adminMock.obtenerZonasEnvio).toHaveBeenCalledWith(true);
    expect(component.zonas()).toEqual([mockZona]);
  });

  it('abrirCrear debe mostrar formulario vacío', () => {
    component.abrirCrear();
    expect(component.mostrarFormulario()).toBe(true);
    expect(component.formNombre).toBe('');
    expect(component.formProvincias).toBe('');
    expect(component.formActivo).toBe(true);
  });

  it('editar debe precargar el formulario desde la zona', () => {
    component.editar(mockZona);
    expect(component.modoEdicion()).toBe(true);
    expect(component.formNombre).toBe('Habana');
    expect(component.formProvincias).toBe('La Habana, Artemisa');
    expect(component.formMetodos).toBe('mensajeria, punto');
    expect(component.formGratisDesde).toBe(5000);
    expect(component.formTarifaKg).toBeNull();
  });

  it('guardar debe exigir nombre y al menos una provincia', async () => {
    component.abrirCrear();
    await component.guardar();
    expect(component.formularioError()).toBe(
      'El nombre de la zona y al menos una provincia son obligatorios',
    );
    expect(adminMock.crearZonaEnvio).not.toHaveBeenCalled();
  });

  it('guardar debe crear la zona con las listas parseadas', async () => {
    component.abrirCrear();
    component.formNombre = 'Oriente';
    component.formProvincias = ' Santiago de Cuba , Guantánamo ';
    component.formMetodos = 'mensajeria';
    component.formTarifaFija = 400;

    await component.guardar();

    expect(adminMock.crearZonaEnvio).toHaveBeenCalledWith(expect.objectContaining({
      nombre: 'Oriente',
      provincias: ['Santiago de Cuba', 'Guantánamo'],
      metodosEnvio: ['mensajeria'],
      tarifaFija: 400,
      envioGratisDesde: null,
      tarifaPorKg: null,
      activo: true,
    }));
    expect(component.mostrarFormulario()).toBe(false);
  });

  it('guardar en modo edición debe usar PATCH con el id', async () => {
    component.editar(mockZona);
    await component.guardar();
    expect(adminMock.actualizarZonaEnvio).toHaveBeenCalledWith(1, expect.objectContaining({ nombre: 'Habana' }));
    expect(adminMock.crearZonaEnvio).not.toHaveBeenCalled();
  });

  it('toggleActivo debe alternar el flag activo', async () => {
    await component.toggleActivo(mockZona);
    expect(adminMock.actualizarZonaEnvio).toHaveBeenCalledWith(1, { activo: false });
    expect(adminMock.obtenerZonasEnvio).toHaveBeenCalled();
  });

  it('eliminar debe pedir confirmación antes de borrar', async () => {
    const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true);
    await component.eliminar(mockZona);
    expect(confirmSpy).toHaveBeenCalled();
    expect(adminMock.eliminarZonaEnvio).toHaveBeenCalledWith(1);
  });

  describe('localidades (pueblos)', () => {
    it('cambiarPestana a localidades carga la lista una sola vez', async () => {
      component.cambiarPestana('localidades');
      await Promise.resolve();
      expect(component.pestana()).toBe('localidades');
      expect(adminMock.obtenerLocalidadesEnvio).toHaveBeenCalledWith(true);
      expect(component.localidades()).toEqual([mockLocalidad]);

      // Volver a cambiar de pestaña no vuelve a pedir la lista.
      component.cambiarPestana('zonas');
      component.cambiarPestana('localidades');
      expect(adminMock.obtenerLocalidadesEnvio).toHaveBeenCalledTimes(1);
    });

    it('abrirCrearLocalidad debe mostrar el formulario vacío', () => {
      component.abrirCrearLocalidad();
      expect(component.mostrarFormLocalidad()).toBe(true);
      expect(component.formLocalidadProvincia).toBe('');
      expect(component.formLocalidadNombre).toBe('');
      expect(component.formLocalidadActivo).toBe(true);
    });

    it('editarLocalidad debe precargar el formulario', () => {
      component.editarLocalidad(mockLocalidad);
      expect(component.modoEdicionLocalidad()).toBe(true);
      expect(component.formLocalidadProvincia).toBe('Isla de la Juventud');
      expect(component.formLocalidadNombre).toBe('Nueva Gerona');
      expect(component.formLocalidadTarifa).toBe(100);
    });

    it('guardarLocalidad debe exigir provincia, municipio, pueblo y tarifa', async () => {
      component.abrirCrearLocalidad();
      await component.guardarLocalidad();
      expect(component.localidadFormError()).toBe(
        'Provincia, municipio, pueblo y tarifa son obligatorios',
      );
      expect(adminMock.crearLocalidadEnvio).not.toHaveBeenCalled();
    });

    it('guardarLocalidad debe crear con los datos del formulario', async () => {
      component.abrirCrearLocalidad();
      component.formLocalidadProvincia = 'Isla de la Juventud';
      component.formLocalidadMunicipio = 'Isla de la Juventud';
      component.formLocalidadNombre = 'La Fe';
      component.formLocalidadTarifa = 150;

      await component.guardarLocalidad();

      expect(adminMock.crearLocalidadEnvio).toHaveBeenCalledWith({
        provincia: 'Isla de la Juventud',
        municipio: 'Isla de la Juventud',
        nombre: 'La Fe',
        tarifaFija: 150,
        activo: true,
      });
      expect(component.mostrarFormLocalidad()).toBe(false);
    });

    it('toggleActivoLocalidad debe alternar el flag activo', async () => {
      await component.toggleActivoLocalidad(mockLocalidad);
      expect(adminMock.actualizarLocalidadEnvio).toHaveBeenCalledWith(1, { activo: false });
    });

    it('eliminarLocalidad debe pedir confirmación antes de borrar', async () => {
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true);
      await component.eliminarLocalidad(mockLocalidad);
      expect(confirmSpy).toHaveBeenCalled();
      expect(adminMock.eliminarLocalidadEnvio).toHaveBeenCalledWith(1);
    });
  });
});