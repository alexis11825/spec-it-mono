import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { AnalyticsService } from './analytics.service';
import { environment } from '@environments/environment';

describe('AnalyticsService', () => {
  const url = `${environment.apiUrl}/analytics/event`;

  describe('en el navegador', () => {
    let service: AnalyticsService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: PLATFORM_ID, useValue: 'browser' },
        ],
      });
      service = TestBed.inject(AnalyticsService);
      httpMock = TestBed.inject(HttpTestingController);
      sessionStorage.clear();
    });

    afterEach(() => httpMock.verify());

    it('debe enviar el evento al gateway con sessionId y path', () => {
      service.registrar('visit', { path: '/catalogo' });

      const req = httpMock.expectOne(url);
      expect(req.request.method).toBe('POST');
      expect(req.request.body.evento).toBe('visit');
      expect(req.request.body.path).toBe('/catalogo');
      expect(req.request.body.sessionId).toBeTruthy();
      req.flush({});
    });

    it('debe reutilizar el mismo sessionId entre eventos', () => {
      service.registrar('visit', { path: '/catalogo' });
      const primero = httpMock.expectOne(url);
      const sessionId = primero.request.body.sessionId;
      primero.flush({});

      service.registrar('cart', { path: '/carrito' });
      const segundo = httpMock.expectOne(url);
      expect(segundo.request.body.sessionId).toBe(sessionId);
      segundo.flush({});
    });

    it('debe enviar una sola vez por sesión cuando unaPorSesion es true', () => {
      service.registrar('visit', { path: '/catalogo', unaPorSesion: true });
      service.registrar('visit', { path: '/catalogo', unaPorSesion: true });

      httpMock.expectOne(url).flush({});
      httpMock.verify();
    });

    it('debe permitir eventos repetidos cuando unaPorSesion es false', () => {
      service.registrar('purchase', { path: '/checkout/success' });
      httpMock.expectOne(url).flush({});

      service.registrar('purchase', { path: '/checkout/success' });
      httpMock.expectOne(url).flush({});

      httpMock.verify();
    });

    it('no debe propagar el fallo del endpoint', () => {
      expect(() => {
        service.registrar('cart', { path: '/carrito' });
        httpMock.expectOne(url).error(new ErrorEvent('network error'));
      }).not.toThrow();
    });
  });

  describe('en el servidor (SSR)', () => {
    let service: AnalyticsService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: PLATFORM_ID, useValue: 'server' },
        ],
      });
      service = TestBed.inject(AnalyticsService);
      httpMock = TestBed.inject(HttpTestingController);
    });

    it('no debe enviar eventos durante el renderizado en servidor', () => {
      service.registrar('visit', { path: '/catalogo' });

      httpMock.expectNone(url);
    });
  });
});
