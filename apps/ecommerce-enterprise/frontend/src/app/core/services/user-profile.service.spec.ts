import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { UserProfileService } from './user-profile.service';
import { OdooHttpService } from './odoo-http.service';
import { IUsuario } from '../interfaces';

describe('UserProfileService', () => {
  let service: UserProfileService;
  let odooHttpMock: { get: jest.Mock; patch: jest.Mock };

  const mockUsuario: IUsuario = {
    id: 1,
    email: 'test@correo.com',
    nombre: 'Test',
    rol: 'usuario',
  };

  beforeEach(() => {
    odooHttpMock = {
      get: jest.fn(),
      patch: jest.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        UserProfileService,
        { provide: OdooHttpService, useValue: odooHttpMock },
      ],
    });

    service = TestBed.inject(UserProfileService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  describe('getPerfil', () => {
    it('debe obtener el perfil del usuario actual', async () => {
      odooHttpMock.get.mockReturnValue(of(mockUsuario));

      const resultado = await service.getPerfil();

      expect(odooHttpMock.get).toHaveBeenCalledWith('/users/me');
      expect(resultado).toEqual(mockUsuario);
    });

    it('debe propagar error si falla la petición', async () => {
      odooHttpMock.get.mockReturnValue(throwError(() => new Error('No autorizado')));

      await expect(service.getPerfil()).rejects.toThrow('No autorizado');
    });
  });

  describe('actualizarPerfil', () => {
    it('debe actualizar el perfil con PATCH', async () => {
      const updated = { ...mockUsuario, nombre: 'Actualizado' };
      odooHttpMock.patch.mockReturnValue(of(updated));

      const resultado = await service.actualizarPerfil(1, { nombre: 'Actualizado' });

      expect(odooHttpMock.patch).toHaveBeenCalledWith('/users', 1, { nombre: 'Actualizado' });
      expect(resultado).toEqual(updated);
    });

    it('debe enviar múltiples campos en el payload', async () => {
      const payload = { nombre: 'Nuevo', telefono: '+53555123456' };
      const updated = { ...mockUsuario, ...payload };
      odooHttpMock.patch.mockReturnValue(of(updated));

      const resultado = await service.actualizarPerfil(1, payload);

      expect(odooHttpMock.patch).toHaveBeenCalledWith('/users', 1, payload);
      expect(resultado.nombre).toBe('Nuevo');
      expect(resultado.telefono).toBe('+53555123456');
    });

    it('debe propagar error si falla la actualización', async () => {
      odooHttpMock.patch.mockReturnValue(throwError(() => new Error('Conflict')));

      await expect(service.actualizarPerfil(1, { nombre: 'X' })).rejects.toThrow('Conflict');
    });
  });
});
