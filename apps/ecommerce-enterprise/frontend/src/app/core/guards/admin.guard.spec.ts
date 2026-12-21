import { TestBed } from '@angular/core/testing';
import { adminGuard } from './admin.guard';
import { AuthService } from '../services/auth.service';
import { Router } from '@angular/router';
import { signal } from '@angular/core';

describe('adminGuard', () => {
  let navigateFn: jest.Mock;
  let obtenerPerfilFn: jest.Mock;
  let autenticadoSig: any;
  let usuarioSig: any;

  beforeEach(() => {
    navigateFn = jest.fn();
    obtenerPerfilFn = jest.fn();
    autenticadoSig = signal(false);
    usuarioSig = signal(null);

    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            autenticado: autenticadoSig,
            usuario: usuarioSig,
            obtenerPerfil: obtenerPerfilFn,
          },
        },
        { provide: Router, useValue: { navigate: navigateFn } },
      ],
    });
  });

  it('debe redirigir a /auth si no autenticado y obtenerPerfil falla', async () => {
    obtenerPerfilFn.mockRejectedValueOnce(new Error('no auth'));
    const result = await TestBed.runInInjectionContext(() => adminGuard());
    expect(result).toBe(false);
    expect(navigateFn).toHaveBeenCalledWith(['/auth']);
  });

  it('debe denegar acceso si el usuario no es admin', async () => {
    autenticadoSig.set(true);
    usuarioSig.set({ rol: 'customer' });
    const result = await TestBed.runInInjectionContext(() => adminGuard());
    expect(result).toBe(false);
    expect(navigateFn).toHaveBeenCalledWith(['/catalog']);
  });

  it('debe permitir acceso si el usuario es admin', async () => {
    autenticadoSig.set(true);
    usuarioSig.set({ rol: 'admin' });
    const result = await TestBed.runInInjectionContext(() => adminGuard());
    expect(result).toBe(true);
    expect(navigateFn).not.toHaveBeenCalled();
  });

  it('debe intentar obtenerPerfil si no autenticado', async () => {
    obtenerPerfilFn.mockImplementationOnce(() => {
      autenticadoSig.set(true);
      usuarioSig.set({ rol: 'admin' });
      return Promise.resolve();
    });
    const result = await TestBed.runInInjectionContext(() => adminGuard());
    expect(obtenerPerfilFn).toHaveBeenCalled();
    expect(result).toBe(true);
  });
});
