import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { PLATFORM_ID } from '@angular/core';
import { of, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { IUsuario } from '../interfaces';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: { post: jest.Mock; get: jest.Mock };
  let routerMock: { navigate: jest.Mock };

  const mockUsuario: IUsuario = {
    id: 1,
    email: 'test@correo.com',
    nombre: 'Test',
    rol: 'customer',
  };

  beforeEach(() => {
    httpMock = {
      post: jest.fn(),
      get: jest.fn(),
    };
    routerMock = { navigate: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        { provide: HttpClient, useValue: httpMock },
        { provide: Router, useValue: routerMock },
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });

    service = TestBed.inject(AuthService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  it('autenticado debe ser false inicialmente', () => {
    expect(service.autenticado()).toBe(false);
  });

  it('cargando debe ser false inicialmente', () => {
    expect(service.cargando()).toBe(false);
  });

  it('usuario debe ser null inicialmente', () => {
    expect(service.usuario()).toBeNull();
  });

  describe('login', () => {
    it('debe hacer login y establecer usuario', async () => {
      httpMock.post.mockReturnValue(of({ usuario: mockUsuario }));

      await service.login('test@correo.com', 'password123');

      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/auth/login'),
        { email: 'test@correo.com', password: 'password123' },
        { withCredentials: true },
      );
      expect(service.usuario()).toEqual(mockUsuario);
      expect(service.autenticado()).toBe(true);
      expect(routerMock.navigate).toHaveBeenCalledWith(['/catalog']);
    });

    it('debe redirigir a mfa-verify si mfaRequerido es true', async () => {
      httpMock.post.mockReturnValue(of({ usuario: mockUsuario, mfaRequerido: true }));

      await service.login('admin@correo.com', 'password123');

      expect(routerMock.navigate).toHaveBeenCalledWith(['/auth/mfa-verify'], { queryParams: { returnUrl: '/catalog' } });
      expect(service.usuario()).toBeNull();
    });

    it('debe propagar error y mantener cargando en false', async () => {
      httpMock.post.mockReturnValue(throwError(() => new Error('Credenciales inválidas')));

      await expect(service.login('test@correo.com', 'wrong')).rejects.toThrow('Credenciales inválidas');
      expect(service.autenticado()).toBe(false);
      expect(service.cargando()).toBe(false);
    });
  });

  describe('verificarMfa', () => {
    it('debe verificar código MFA y establecer usuario', async () => {
      httpMock.post.mockReturnValue(of({ usuario: mockUsuario }));

      await service.verificarMfa('123456');

      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/auth/mfa/verify'),
        { code: '123456' },
        { withCredentials: true },
      );
      expect(service.usuario()).toEqual(mockUsuario);
    });
  });

  describe('setupMfa', () => {
    it('debe llamar al endpoint de setup', async () => {
      const result = { uri: 'otpauth://totp/Test:admin?secret=ABC', base32: 'ABC' };
      httpMock.post.mockReturnValue(of(result));

      const resp = await service.setupMfa();

      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/auth/mfa/setup'),
        {},
        { withCredentials: true },
      );
      expect(resp).toEqual(result);
    });
  });

  describe('activarMfa', () => {
    it('debe activar MFA y actualizar usuario', async () => {
      service['_usuario'].set(mockUsuario);
      httpMock.post.mockReturnValue(of({ activado: true }));

      await service.activarMfa('123456');

      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/auth/mfa/enable'),
        { code: '123456' },
        { withCredentials: true },
      );
      expect(service.usuario()?.mfaEnabled).toBe(true);
    });
  });

  describe('desactivarMfa', () => {
    it('debe desactivar MFA y actualizar usuario', async () => {
      service['_usuario'].set({ ...mockUsuario, mfaEnabled: true });
      httpMock.post.mockReturnValue(of({ desactivado: true }));

      await service.desactivarMfa();

      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/auth/mfa/disable'),
        {},
        { withCredentials: true },
      );
      expect(service.usuario()?.mfaEnabled).toBe(false);
    });
  });

  describe('registro', () => {
    it('debe registrar y navegar a verificación de email', async () => {
      httpMock.post.mockReturnValue(of({ mensaje: 'Cuenta creada', email: 'test@correo.com' }));

      await service.registro('Test', 'test@correo.com', 'password123', 'Apellido', '+53555123456');

      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/auth/register'),
        expect.objectContaining({ nombre: 'Test', email: 'test@correo.com', apellido: 'Apellido', telefono: '+53555123456' }),
        { withCredentials: true },
      );
      expect(routerMock.navigate).toHaveBeenCalledWith(['/auth/verify'], { queryParams: { email: 'test@correo.com' } });
    });

    it('debe registrar sin campos opcionales', async () => {
      httpMock.post.mockReturnValue(of({ usuario: mockUsuario }));

      await service.registro('Test', 'test@correo.com', 'password123');

      const body = httpMock.post.mock.calls[0][1] as Record<string, string>;
      expect(body).not.toHaveProperty('apellido');
      expect(body).not.toHaveProperty('telefono');
    });
  });

  describe('cerrarSesion', () => {
    it('debe limpiar usuario, llamar POST /auth/logout y navegar a /auth', () => {
      service['_usuario'].set(mockUsuario);
      service.cerrarSesion();

      expect(service.usuario()).toBeNull();
      expect(service.autenticado()).toBe(false);
      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/auth/logout'),
        {},
        { withCredentials: true },
      );
      expect(routerMock.navigate).toHaveBeenCalledWith(['/auth']);
    });
  });

  describe('refrescarToken', () => {
    it('debe refrescar token correctamente', async () => {
      httpMock.post.mockReturnValue(of({ usuario: mockUsuario }));

      await service.refrescarToken();

      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/auth/refresh'),
        {},
        { withCredentials: true },
      );
      expect(service.usuario()).toEqual(mockUsuario);
    });

    it('debe cerrar sesión si el refresh falla', async () => {
      service['_usuario'].set(mockUsuario);
      httpMock.post.mockReturnValue(throwError(() => new Error('Token expirado')));

      await service.refrescarToken();

      expect(service.usuario()).toBeNull();
      expect(service.autenticado()).toBe(false);
    });
  });

  describe('obtenerPerfil', () => {
    it('debe establecer el usuario al obtener perfil', async () => {
      httpMock.get.mockReturnValue(of(mockUsuario));

      await service.obtenerPerfil();

      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/auth/profile'),
        { withCredentials: true },
      );
      expect(service.usuario()).toEqual(mockUsuario);
    });

    it('debe cerrar sesión si falla obtener perfil', async () => {
      service['_usuario'].set(mockUsuario);
      httpMock.get.mockReturnValue(throwError(() => new Error('No autorizado')));

      await service.obtenerPerfil();

      expect(service.usuario()).toBeNull();
    });
  });

  describe('forgotPassword', () => {
    it('debe llamar POST /auth/forgot-password con el email', async () => {
      httpMock.post.mockReturnValue(of({ mensaje: 'OK' }));

      await service.forgotPassword('user@test.com');

      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/auth/forgot-password'),
        { email: 'user@test.com' },
        { withCredentials: true },
      );
    });
  });

  describe('resetPassword', () => {
    it('debe llamar POST /auth/reset-password con token y newPassword', async () => {
      httpMock.post.mockReturnValue(of({ mensaje: 'OK' }));

      await service.resetPassword('reset-token', 'newPass123');

      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/auth/reset-password'),
        { token: 'reset-token', newPassword: 'newPass123' },
        { withCredentials: true },
      );
    });
  });
});
