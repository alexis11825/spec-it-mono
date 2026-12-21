import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ExchangeRateService, CurrencyCode, ExchangeRate } from './exchange-rate.service';

describe('ExchangeRateService', () => {
  let service: ExchangeRateService;
  let httpMock: HttpTestingController;

  const mockTasas: ExchangeRate[] = [
    { id: 1, fromCurrency: 'USD', toCurrency: 'CUP', rate: 300 },
    { id: 2, fromCurrency: 'MLC', toCurrency: 'CUP', rate: 275 },
    { id: 3, fromCurrency: 'CUP', toCurrency: 'USD', rate: 1 / 300 },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [ExchangeRateService],
    });
    service = TestBed.inject(ExchangeRateService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  describe('cargarTasas', () => {
    it('debe cargar tasas desde el backend', async () => {
      const promise = service.cargarTasas();
      const req = httpMock.expectOne('http://localhost:3000/api/v1/exchange-rates');
      expect(req.request.method).toBe('GET');
      req.flush(mockTasas);
      await promise;

      expect(service.tasas().length).toBe(3);
      expect(service.cargando()).toBe(false);
    });

    it('debe manejar errores sin lanzar excepción', async () => {
      const promise = service.cargarTasas();
      const req = httpMock.expectOne('http://localhost:3000/api/v1/exchange-rates');
      req.flush('Error', { status: 500, statusText: 'Server Error' });
      let resolved = false;
      await promise.then(() => { resolved = true; }).catch(() => {
        // cargarTasas captura los errores internamente; si rechazara, la aserción de abajo fallaría
      });
      expect(resolved).toBe(true);
      expect(service.cargando()).toBe(false);
    });
  });

  describe('convertir', () => {
    it('debe retornar el mismo monto si from === to', async () => {
      const result = await service.convertir(100, 'CUP', 'CUP');
      expect(result).toBe(100);
    });

    it('debe usar tasa cacheada si está disponible', async () => {
      const promise = service.cargarTasas();
      httpMock.expectOne('http://localhost:3000/api/v1/exchange-rates').flush(mockTasas);
      await promise;

      const result = await service.convertir(100, 'USD', 'CUP');
      expect(result).toBe(30000);
    });

    it('debe usar tasa inversa si no hay directa', async () => {
      const promise = service.cargarTasas();
      httpMock.expectOne('http://localhost:3000/api/v1/exchange-rates').flush(mockTasas);
      await promise;

      const result = await service.convertir(300, 'CUP', 'USD');
      expect(result).toBe(1);
    });

    it('debe llamar al endpoint de conversión si no hay tasa cacheada', async () => {
      const promise = service.cargarTasas();
      httpMock.expectOne('http://localhost:3000/api/v1/exchange-rates').flush([]);
      await promise;

      const convertPromise = service.convertir(100, 'MLC', 'USD');
      const req = httpMock.expectOne(r => r.url.includes('/exchange-rates/convert'));
      expect(req.request.params.get('from')).toBe('MLC');
      req.flush({ amount: 100, from: 'MLC', to: 'USD', result: 91.67 });
      const result = await convertPromise;
      expect(result).toBe(91.67);
    });
  });

  describe('convertirSync', () => {
    it('debe retornar el mismo monto si from === to', () => {
      expect(service.convertirSync(50, 'CUP', 'CUP')).toBe(50);
    });

    it('debe usar tasa cacheada directamente', async () => {
      const promise = service.cargarTasas();
      httpMock.expectOne('http://localhost:3000/api/v1/exchange-rates').flush(mockTasas);
      await promise;

      expect(service.convertirSync(100, 'USD', 'CUP')).toBe(30000);
    });

    it('debe convertir via CUP si no hay tasa directa', async () => {
      const tasas: ExchangeRate[] = [
        { id: 1, fromCurrency: 'MLC', toCurrency: 'CUP', rate: 275 },
        { id: 2, fromCurrency: 'CUP', toCurrency: 'USD', rate: 1 / 300 },
      ];
      const promise = service.cargarTasas();
      httpMock.expectOne('http://localhost:3000/api/v1/exchange-rates').flush(tasas);
      await promise;

      const result = service.convertirSync(100, 'MLC', 'USD');
      expect(result).toBeGreaterThan(0);
    });

    it('debe retornar monto original si no hay tasas disponibles', () => {
      expect(service.convertirSync(100, 'USD', 'MLC')).toBe(100);
    });
  });

  describe('tasasMap', () => {
    it('debe construir un mapa desde las tasas cargadas', async () => {
      const promise = service.cargarTasas();
      httpMock.expectOne('http://localhost:3000/api/v1/exchange-rates').flush(mockTasas);
      await promise;

      const map = service.tasasMap();
      expect(map.get('USD-CUP')).toBe(300);
      expect(map.get('MLC-CUP')).toBe(275);
    });
  });
});
