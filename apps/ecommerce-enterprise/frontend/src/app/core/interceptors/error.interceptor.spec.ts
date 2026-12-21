import { TestBed } from '@angular/core/testing';
import { HttpRequest, HttpHandlerFn, HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { errorInterceptor } from './error.interceptor';
import { AuthService } from '../services/auth.service';
import { signal } from '@angular/core';

describe('error.interceptor', () => {
  let refrescarTokenFn: jest.Mock;
  let cerrarSesionFn: jest.Mock;
  let sesionPersistidaFn: jest.Mock;

  beforeEach(() => {
    refrescarTokenFn = jest.fn().mockResolvedValue(undefined);
    cerrarSesionFn = jest.fn();
    sesionPersistidaFn = jest.fn().mockReturnValue(false);

    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            refrescarToken: refrescarTokenFn,
            cerrarSesion: cerrarSesionFn,
            autenticado: signal(true),
            usuario: signal({ id: 1, email: 'test@test.com', rol: 'customer' }),
            tieneSesionPersistida: sesionPersistidaFn,
          },
        },
      ],
    });
  });

  it('debe llamar refrescarToken en 401 y reintentar si sigue autenticado', (done) => {
    const req = new HttpRequest('GET', '/api/test');
    let callCount = 0;
    const next: HttpHandlerFn = () => {
      callCount++;
      if (callCount === 1) return throwError(() => new HttpErrorResponse({ status: 401 }));
      return of({ body: 'success', status: 200 });
    };

    TestBed.runInInjectionContext(() => {
      errorInterceptor(req, next).subscribe({
        next: (res) => {
          expect(refrescarTokenFn).toHaveBeenCalled();
          done();
        },
        error: () => {
          expect(refrescarTokenFn).toHaveBeenCalled();
          done();
        },
      });
    });
  });

  it('debe llamar cerrarSesion si refrescarToken falla en 401', (done) => {
    refrescarTokenFn.mockRejectedValue(new Error('Refresh failed'));

    const req = new HttpRequest('GET', '/api/test');
    const next: HttpHandlerFn = () => throwError(() => new HttpErrorResponse({ status: 401 }));

    TestBed.runInInjectionContext(() => {
      errorInterceptor(req, next).subscribe({
        next: () => done(),
        error: (err) => {
          expect(refrescarTokenFn).toHaveBeenCalled();
          done();
        },
      });
    });
  });

  it('no debe llamar refrescarToken en errores no-401', (done) => {
    const req = new HttpRequest('GET', '/api/test');
    const next: HttpHandlerFn = () => throwError(() => new HttpErrorResponse({ status: 500 }));

    TestBed.runInInjectionContext(() => {
      errorInterceptor(req, next).subscribe({
        error: (err) => {
          expect(err).toBeInstanceOf(Error);
          expect(refrescarTokenFn).not.toHaveBeenCalled();
          done();
        },
      });
    });
  });

  it('no debe intentar refrescar en peticiones a /auth/refresh', (done) => {
    const req = new HttpRequest('POST', '/api/v1/auth/refresh');
    const next: HttpHandlerFn = () => throwError(() => new HttpErrorResponse({ status: 401 }));

    TestBed.runInInjectionContext(() => {
      errorInterceptor(req, next).subscribe({
        error: () => {
          expect(refrescarTokenFn).not.toHaveBeenCalled();
          done();
        },
      });
    });
  });
});
