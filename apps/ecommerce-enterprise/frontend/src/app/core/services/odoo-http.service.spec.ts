import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { OdooHttpService } from './odoo-http.service';

describe('OdooHttpService', () => {
  let service: OdooHttpService;
  let httpMock: HttpTestingController;
  const apiUrl = 'http://localhost:3000/api/v1';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [OdooHttpService],
    });
    service = TestBed.inject(OdooHttpService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  describe('get', () => {
    it('debe hacer GET a la ruta indicada', () => {
      service.get('/products').subscribe();
      const req = httpMock.expectOne(`${apiUrl}/products`);
      expect(req.request.method).toBe('GET');
      req.flush([]);
    });

    it('debe pasar params y headers', () => {
      service.get('/products', {
        params: { page: '1' },
        headers: { 'X-Custom': 'test' },
      }).subscribe();
      const req = httpMock.expectOne(r => r.url === `${apiUrl}/products`);
      expect(req.request.params.get('page')).toBe('1');
      expect(req.request.headers.get('X-Custom')).toBe('test');
      req.flush([]);
    });
  });

  describe('getText', () => {
    it('debe hacer GET con responseType text', () => {
      service.getText('/reports/invoice').subscribe();
      const req = httpMock.expectOne(`${apiUrl}/reports/invoice`);
      expect(req.request.method).toBe('GET');
      expect(req.request.responseType).toBe('text');
      req.flush('<html></html>');
    });
  });

  describe('post', () => {
    it('debe hacer POST con body', () => {
      const body = { nombre: 'Test' };
      service.post('/products', body).subscribe();
      const req = httpMock.expectOne(`${apiUrl}/products`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(body);
      req.flush({});
    });
  });

  describe('patch', () => {
    it('debe hacer PATCH a ruta/:id con body', () => {
      const body = { nombre: 'Updated' };
      service.patch('/products', 5, body).subscribe();
      const req = httpMock.expectOne(`${apiUrl}/products/5`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual(body);
      req.flush({});
    });
  });

  describe('delete', () => {
    it('debe hacer DELETE a ruta/:id', () => {
      service.delete('/reviews', 10).subscribe();
      const req = httpMock.expectOne(`${apiUrl}/reviews/10`);
      expect(req.request.method).toBe('DELETE');
      req.flush({});
    });
  });
});
