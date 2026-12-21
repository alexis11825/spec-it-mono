import { TestBed } from '@angular/core/testing';
import { UserService } from './user.service';
import { OdooHttpService } from './odoo-http.service';
import { IUsuario } from '../interfaces';
import { of } from 'rxjs';

describe('UserService', () => {
  let service: UserService;
  let odooHttpMock: { get: jest.Mock; patch: jest.Mock };

  const mockUsuario: IUsuario = {
    id: 1,
    email: 'test@correo.com',
    nombre: 'Test User',
    rol: 'usuario',
  };

  beforeEach(() => {
    odooHttpMock = {
      get: jest.fn(),
      patch: jest.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        UserService,
        { provide: OdooHttpService, useValue: odooHttpMock },
      ],
    });

    service = TestBed.inject(UserService);
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  it('debe iniciar sin usuario', () => {
    expect(service.usuarioActual()).toBeNull();
    expect(service.tieneUsuario()).toBe(false);
  });

  describe('obtenerUsuario', () => {
    it('debe obtener y establecer el usuario', async () => {
      odooHttpMock.get.mockReturnValue(of(mockUsuario));

      const result = await service.obtenerUsuario(1);

      expect(result).toEqual(mockUsuario);
      expect(service.usuarioActual()).toEqual(mockUsuario);
      expect(service.tieneUsuario()).toBe(true);
      expect(odooHttpMock.get).toHaveBeenCalledWith('/users/1');
    });
  });

  describe('actualizarUsuario', () => {
    it('debe actualizar y establecer el usuario', async () => {
      const updated = { ...mockUsuario, nombre: 'Updated' };
      odooHttpMock.patch.mockReturnValue(of(updated));

      const result = await service.actualizarUsuario(1, { nombre: 'Updated' });

      expect(result.nombre).toBe('Updated');
      expect(service.usuarioActual()?.nombre).toBe('Updated');
      expect(odooHttpMock.patch).toHaveBeenCalledWith('/users', 1, { nombre: 'Updated' });
    });
  });

  describe('limpiar', () => {
    it('debe limpiar el usuario actual', () => {
      service['_usuarioActual'].set(mockUsuario);
      service.limpiar();

      expect(service.usuarioActual()).toBeNull();
      expect(service.tieneUsuario()).toBe(false);
    });
  });
});
