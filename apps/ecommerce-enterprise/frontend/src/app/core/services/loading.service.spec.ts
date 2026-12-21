import { TestBed } from '@angular/core/testing';
import { LoadingService } from './loading.service';

describe('LoadingService', () => {
  let service: LoadingService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LoadingService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  it('cargando debe ser false inicialmente', () => {
    expect(service.cargando()).toBe(false);
  });

  describe('mostrar', () => {
    it('debe establecer cargando en true', () => {
      service.mostrar();
      expect(service.cargando()).toBe(true);
    });

    it('debe incrementar el contador con múltiples llamadas', () => {
      service.mostrar();
      service.mostrar();
      service.mostrar();
      expect(service.cargando()).toBe(true);
    });
  });

  describe('ocultar', () => {
    it('debe establecer cargando en false tras una llamada mostrar/ocultar', () => {
      service.mostrar();
      service.ocultar();
      expect(service.cargando()).toBe(false);
    });

    it('no debe bajar el contador por debajo de 0', () => {
      service.ocultar();
      expect(service.cargando()).toBe(false);
    });

    it('debe mantener cargando en true mientras queden peticiones pendientes', () => {
      service.mostrar();
      service.mostrar();
      service.ocultar();
      expect(service.cargando()).toBe(true);
      service.ocultar();
      expect(service.cargando()).toBe(false);
    });
  });

  describe('reiniciar', () => {
    it('debe resetear el contador a 0', () => {
      service.mostrar();
      service.mostrar();
      service.mostrar();
      service.reiniciar();
      expect(service.cargando()).toBe(false);
    });

    it('debe funcionar cuando ya está en 0', () => {
      service.reiniciar();
      expect(service.cargando()).toBe(false);
    });
  });
});
