import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpParams } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ShippingService, CotizacionEnvio, LocalidadEnvio } from './shipping.service';

describe('ShippingService', () => {
  let service: ShippingService;
  let httpMock: { get: jest.Mock };

  const cotizacion: CotizacionEnvio = {
    zona: 'La Habana',
    localidad: null,
    costo: 250,
    envioGratis: false,
    metodosEnvio: ['domicilio'],
  };

  beforeEach(() => {
    httpMock = { get: jest.fn() };

    TestBed.configureTestingModule({
      providers: [ShippingService, { provide: HttpClient, useValue: httpMock }],
    });

    service = TestBed.inject(ShippingService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  it('debe llamar GET /envios/zonas/cotizar con provincia y subtotal', async () => {
    httpMock.get.mockReturnValue(of(cotizacion));

    const res = await service.cotizar('La Habana', 12000);

    expect(res).toEqual(cotizacion);
    expect(httpMock.get).toHaveBeenCalledWith(
      expect.stringContaining('/envios/zonas/cotizar'),
      expect.objectContaining({ withCredentials: true }),
    );

    const params = httpMock.get.mock.calls[0][1].params as HttpParams;
    expect(params.get('provincia')).toBe('La Habana');
    expect(params.get('subtotal')).toBe('12000');
  });

  it('debe devolver null si el backend falla (fallback al carrito)', async () => {
    httpMock.get.mockReturnValue(throwError(() => new Error('relation shipping_zones does not exist')));

    await expect(service.cotizar('La Habana', 100)).resolves.toBeNull();
  });

  it('debe devolver null sin llamar al backend si la provincia está vacía', async () => {
    const res = await service.cotizar('   ', 100);

    expect(res).toBeNull();
    expect(httpMock.get).not.toHaveBeenCalled();
  });

  it('debe enviar el municipio como query param cuando se provee', async () => {
    httpMock.get.mockReturnValue(of({ ...cotizacion, zona: 'La Fe', localidad: 'La Fe', costo: 150 }));

    await service.cotizar('Isla de la Juventud', 1000, 0, 'La Fe');

    const params = httpMock.get.mock.calls[0][1].params as HttpParams;
    expect(params.get('municipio')).toBe('La Fe');
  });

  describe('obtenerLocalidades', () => {
    const localidades: LocalidadEnvio[] = [
      { id: 1, provincia: 'Isla de la Juventud', municipio: 'Isla de la Juventud', nombre: 'Nueva Gerona', tarifaFija: 350, activo: true },
    ];

    it('debe llamar GET /envios/localidades filtrando por provincia', async () => {
      httpMock.get.mockReturnValue(of(localidades));

      const res = await service.obtenerLocalidades('Isla de la Juventud');

      expect(res).toEqual(localidades);
      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/envios/localidades'),
        expect.objectContaining({ withCredentials: true }),
      );
      const params = httpMock.get.mock.calls[0][1].params as HttpParams;
      expect(params.get('provincia')).toBe('Isla de la Juventud');
    });

    it('debe devolver [] si el backend falla (fallback al input de municipio)', async () => {
      httpMock.get.mockReturnValue(throwError(() => new Error('relation shipping_localidades does not exist')));

      await expect(service.obtenerLocalidades('Isla de la Juventud')).resolves.toEqual([]);
    });

    it('debe devolver [] sin llamar al backend si la provincia está vacía', async () => {
      const res = await service.obtenerLocalidades('   ');

      expect(res).toEqual([]);
      expect(httpMock.get).not.toHaveBeenCalled();
    });
  });
});