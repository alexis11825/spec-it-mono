import { TestBed } from '@angular/core/testing';
import { HttpRequest, HttpHandlerFn } from '@angular/common/http';
import { of } from 'rxjs';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  it('debe clonar la request con withCredentials: true', () => {
    const req = new HttpRequest('GET', '/api/test');
    let checked = false;
    const next: HttpHandlerFn = (passedReq) => {
      expect(passedReq.withCredentials).toBe(true);
      checked = true;
      return of({} as any);
    };

    TestBed.runInInjectionContext(() => authInterceptor(req, next).subscribe());
    expect(checked).toBe(true);
  });

  it('debe agregar x-csrf-token en métodos mutantes si hay cookie csrf_token', () => {
    const originalCookie = document.cookie;
    document.cookie = 'csrf_token=test-csrf-value; path=/';

    const req = new HttpRequest('POST', '/api/data', { key: 'val' });
    let checked = false;
    const next: HttpHandlerFn = (passedReq) => {
      expect(passedReq.headers.get('x-csrf-token')).toBe('test-csrf-value');
      checked = true;
      return of({} as any);
    };

    TestBed.runInInjectionContext(() => authInterceptor(req, next).subscribe());
    expect(checked).toBe(true);

    document.cookie = 'csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('no debe agregar x-csrf-token en GET requests', () => {
    const req = new HttpRequest('GET', '/api/test');
    let checked = false;
    const next: HttpHandlerFn = (passedReq) => {
      expect(passedReq.headers.get('x-csrf-token')).toBeNull();
      checked = true;
      return of({} as any);
    };

    TestBed.runInInjectionContext(() => authInterceptor(req, next).subscribe());
    expect(checked).toBe(true);
  });

  it('no debe agregar x-csrf-token si no hay cookie csrf_token', () => {
    document.cookie = 'csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    const req = new HttpRequest('POST', '/api/data', {});
    let checked = false;
    const next: HttpHandlerFn = (passedReq) => {
      expect(passedReq.headers.get('x-csrf-token')).toBeNull();
      checked = true;
      return of({} as any);
    };

    TestBed.runInInjectionContext(() => authInterceptor(req, next).subscribe());
    expect(checked).toBe(true);
  });

  it('debe agregar x-csrf-token en PATCH y DELETE', () => {
    document.cookie = 'csrf_token=csrf-val; path=/';

    for (const method of ['PATCH', 'DELETE']) {
      const req = new HttpRequest(method, '/api/resource', {});
      let checked = false;
      const next: HttpHandlerFn = (passedReq) => {
        expect(passedReq.headers.get('x-csrf-token')).toBe('csrf-val');
        checked = true;
        return of({} as any);
      };
      TestBed.runInInjectionContext(() => authInterceptor(req, next).subscribe());
      expect(checked).toBe(true);
    }

    document.cookie = 'csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });
});
