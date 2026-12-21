import { TestBed } from '@angular/core/testing';
import { AdminUsersComponent } from './admin-users.component';
import { AdminService, AdminUser, ClientePaginado } from './admin.service';
import { PLATFORM_ID } from '@angular/core';

describe('AdminUsersComponent', () => {
  let component: AdminUsersComponent;
  let adminMock: {
    obtenerClientesPaginados: jest.Mock;
    cambiarRolUsuario: jest.Mock;
    cambiarActivoUsuario: jest.Mock;
    actualizarSegmentoCliente: jest.Mock;
    recalcularSegmentos: jest.Mock;
    exportarClientesCrmCsv: jest.Mock;
  };

  const mockUsers: AdminUser[] = [
    { id: 1, nombre: 'Alexis', email: 'a@t.com', rol: 'customer', activo: true, emailVerificado: true, createdAt: '2026-01-01', updatedAt: '', segmento: 'active', notas: null },
    { id: 2, nombre: 'María', email: 'm@t.com', rol: 'customer', activo: true, emailVerificado: false, createdAt: '2026-02-01', updatedAt: '', segmento: 'new', notas: 'Cliente VIP potencial' },
  ];

  const mockPaginated: ClientePaginado = { data: mockUsers, total: 2 };

  beforeEach(() => {
    adminMock = {
      obtenerClientesPaginados: jest.fn().mockResolvedValue(mockPaginated),
      cambiarRolUsuario: jest.fn().mockResolvedValue({}),
      cambiarActivoUsuario: jest.fn().mockResolvedValue({}),
      actualizarSegmentoCliente: jest.fn().mockResolvedValue({}),
      recalcularSegmentos: jest.fn().mockResolvedValue(['active']),
      exportarClientesCrmCsv: jest.fn().mockResolvedValue(undefined),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminUsersComponent,
        { provide: AdminService, useValue: adminMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminUsersComponent);
  });

  afterEach(() => jest.restoreAllMocks());

  it('debe crearse', () => expect(component).toBeTruthy());

  it('cargar debe llamar obtenerClientesPaginados y setear usuarios + total', async () => {
    await component.cargar();
    expect(adminMock.obtenerClientesPaginados).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 20 }),
    );
    expect(component.usuarios()).toEqual(mockUsers);
    expect(component.total()).toBe(2);
    expect(component.cargando()).toBe(false);
  });

  it('debe setear error si falla la carga', async () => {
    adminMock.obtenerClientesPaginados.mockRejectedValueOnce(new Error('network'));
    await component.cargar();
    expect(component.error()).toBe('network');
    expect(component.cargando()).toBe(false);
  });

  it('cambiarRol debe llamar al servicio con el nuevo rol', async () => {
    await component.cambiarRol(mockUsers[0], 'admin');
    expect(adminMock.cambiarRolUsuario).toHaveBeenCalledWith(1, 'admin');
  });

  it('cambiarRol no debe llamar al servicio si no cambia', async () => {
    await component.cambiarRol(mockUsers[0], 'customer');
    expect(adminMock.cambiarRolUsuario).not.toHaveBeenCalled();
  });

  it('cambiarSegmento debe llamar actualizarSegmentoCliente', async () => {
    await component.cambiarSegmento(mockUsers[0], 'vip');
    expect(adminMock.actualizarSegmentoCliente).toHaveBeenCalledWith(1, 'vip');
  });

  it('cambiarSegmento no debe llamar si el valor es igual o vacío', async () => {
    await component.cambiarSegmento(mockUsers[0], 'active');
    expect(adminMock.actualizarSegmentoCliente).not.toHaveBeenCalled();

    await component.cambiarSegmento(mockUsers[1], '');
    expect(adminMock.actualizarSegmentoCliente).not.toHaveBeenCalled();
  });

  it('toggleActivo debe llamar cambiarActivoUsuario', async () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    await component.toggleActivo(mockUsers[0]);
    expect(adminMock.cambiarActivoUsuario).toHaveBeenCalledWith(1, false);
  });

  it('toggleActivo no debe llamar si el usuario cancela', async () => {
    jest.spyOn(window, 'confirm').mockReturnValue(false);
    await component.toggleActivo(mockUsers[0]);
    expect(adminMock.cambiarActivoUsuario).not.toHaveBeenCalled();
  });

  it('exportarCsv debe llamar exportarClientesCrmCsv', async () => {
    await component.exportarCsv();
    expect(adminMock.exportarClientesCrmCsv).toHaveBeenCalled();
    expect(component.exportando()).toBe(false);
  });

  it('recalcular debe llamar recalcularSegmentos y recargar', async () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    await component.recalcular();
    expect(adminMock.recalcularSegmentos).toHaveBeenCalled();
    expect(component.recalculando()).toBe(false);
  });

  it('recalcular no debe llamar si el usuario cancela', async () => {
    jest.spyOn(window, 'confirm').mockReturnValue(false);
    await component.recalcular();
    expect(adminMock.recalcularSegmentos).not.toHaveBeenCalled();
  });

  it('totalPaginas debe calcular correctamente', async () => {
    component.total.set(45);
    expect(component.totalPaginas()).toBe(3);

    component.total.set(20);
    expect(component.totalPaginas()).toBe(1);

    component.total.set(0);
    expect(component.totalPaginas()).toBe(1);
  });

  it('cambiarPagina debe recargar y no salir de rango', async () => {
    component.total.set(40);
    component.pagina.set(1);
    component.cambiarPagina(2);
    expect(component.pagina()).toBe(2);
    expect(adminMock.obtenerClientesPaginados).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
    );

    component.cambiarPagina(0);
    expect(component.pagina()).toBe(2);

    component.cambiarPagina(100);
    expect(component.pagina()).toBe(2);
  });

  it('onSegmentoChange debe resetear página y recargar', () => {
    component.pagina.set(3);
    component.onSegmentoChange('vip');
    expect(component.segmentoFiltro()).toBe('vip');
    expect(component.pagina()).toBe(1);
  });
});
