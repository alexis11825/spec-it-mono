import { TestBed } from '@angular/core/testing';
import { HttpRequest, HttpHandlerFn } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { loadingInterceptor } from './loading.interceptor';
import { LoadingService } from '../services/loading.service';

describe('loadingInterceptor', () => {
  let loadingServiceMock: { mostrar: jest.Mock; ocultar: jest.Mock };

  beforeEach(() => {
    loadingServiceMock = {
      mostrar: jest.fn(),
      ocultar: jest.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: LoadingService, useValue: loadingServiceMock },
      ],
    });
  });

  it('debe llamar mostrar/ocultar en una petición normal', () => {
    const req = new HttpRequest('GET', '/api/products');
    const next: HttpHandlerFn = () => of({} as any);

    TestBed.runInInjectionContext(() => {
      const result$ = loadingInterceptor(req, next);
      result$.subscribe();

      expect(loadingServiceMock.mostrar).toHaveBeenCalled();
      expect(loadingServiceMock.ocultar).toHaveBeenCalled();
    });
  });

  it('debe saltar peticiones a /assets', () => {
    const req = new HttpRequest('GET', '/assets/logo.png');
    const next: HttpHandlerFn = () => of({} as any);

    TestBed.runInInjectionContext(() => {
      const result$ = loadingInterceptor(req, next);
      result$.subscribe();

      expect(loadingServiceMock.mostrar).not.toHaveBeenCalled();
    });
  });

  it('debe saltar peticiones con header X-Skip-Loading', () => {
    const baseReq = new HttpRequest('GET', '/api/status');
    const req = baseReq.clone({ setHeaders: { 'X-Skip-Loading': 'true' } });
    const next: HttpHandlerFn = () => of({} as any);

    TestBed.runInInjectionContext(() => {
      const result$ = loadingInterceptor(req, next);
      result$.subscribe();

      expect(loadingServiceMock.mostrar).not.toHaveBeenCalled();
    });
  });

  it('debe llamar ocultar incluso si la petición falla', () => {
    const req = new HttpRequest('GET', '/api/error');
    const next: HttpHandlerFn = () => throwError(() => new Error('fail'));

    TestBed.runInInjectionContext(() => {
      const result$ = loadingInterceptor(req, next);
      result$.subscribe({
        error: () => {
          // Error esperado: solo nos interesa que se oculte el indicador
        },
      });

      expect(loadingServiceMock.mostrar).toHaveBeenCalled();
      expect(loadingServiceMock.ocultar).toHaveBeenCalled();
    });
  });
});
