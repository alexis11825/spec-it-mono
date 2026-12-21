import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { authGuard } from './auth.guard';
import { AuthService } from '../services/auth.service';
import { signal } from '@angular/core';

describe('authGuard', () => {
  let routerMock: { navigate: jest.Mock };
  let authServiceMock: {
    autenticado: ReturnType<typeof signal<boolean>>;
    obtenerPerfil: jest.Mock;
  };

  beforeEach(() => {
    routerMock = { navigate: jest.fn() };
    authServiceMock = {
      autenticado: signal(false),
      obtenerPerfil: jest.fn().mockResolvedValue(undefined),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: routerMock },
        { provide: AuthService, useValue: authServiceMock },
      ],
    });
  });

  it('debe permitir acceso si el usuario está autenticado', async () => {
    authServiceMock.autenticado = signal(true);

    const result = await TestBed.runInInjectionContext(() => authGuard(null as any, null as any));

    expect(result).toBe(true);
    expect(routerMock.navigate).not.toHaveBeenCalled();
  });

  it('debe intentar obtener perfil y permitir acceso si se autentica', async () => {
    authServiceMock.autenticado = signal(false);
    authServiceMock.obtenerPerfil = jest.fn().mockImplementation(() => {
      (authServiceMock as any).autenticado = signal(true);
      return Promise.resolve();
    });

    const result = await TestBed.runInInjectionContext(() => authGuard(null as any, null as any));

    expect(result).toBe(true);
    expect(authServiceMock.obtenerPerfil).toHaveBeenCalled();
  });

  it('debe redirigir a /auth si obtenerPerfil falla', async () => {
    authServiceMock.autenticado = signal(false);
    authServiceMock.obtenerPerfil = jest.fn().mockRejectedValue(new Error('No autorizado'));

    const result = await TestBed.runInInjectionContext(() => authGuard(null as any, null as any));

    expect(result).toBe(false);
    expect(routerMock.navigate).toHaveBeenCalledWith(['/auth']);
  });

  it('debe redirigir a /auth si perfil no autentica al usuario', async () => {
    authServiceMock.autenticado = signal(false);
    authServiceMock.obtenerPerfil = jest.fn().mockResolvedValue(undefined);

    const result = await TestBed.runInInjectionContext(() => authGuard(null as any, null as any));

    expect(result).toBe(false);
    expect(routerMock.navigate).toHaveBeenCalledWith(['/auth']);
  });
});
