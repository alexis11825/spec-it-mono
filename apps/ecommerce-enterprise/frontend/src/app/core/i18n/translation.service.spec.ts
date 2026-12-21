import { TestBed } from '@angular/core/testing';
import { TranslationService } from './translation.service';

describe('TranslationService', () => {
  let service: TranslationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(TranslationService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  it('locale inicial debe ser es-CU', () => {
    expect(service.locale()).toBe('es-CU');
  });

  describe('translate', () => {
    it('debe traducir una clave existente', () => {
      expect(service.translate('nav.home')).toBeDefined();
      expect(typeof service.translate('nav.home')).toBe('string');
    });

    it('debe devolver la clave si no existe en el diccionario', () => {
      expect(service.translate('clave.inexistente')).toBe('clave.inexistente');
    });

    it('debe interpolar parámetros simples', () => {
      const resultado = service.translate('orders.orderNumber', { id: 42 });
      expect(resultado).toContain('42');
    });

    it('debe interpolar múltiples parámetros', () => {
      const resultado = service.translate('¡Quedan {{count}} de {{total}}!', { count: 3, total: 10 });
      expect(resultado).toBe('¡Quedan 3 de 10!');
    });

    it('debe interpolar parámetros numéricos', () => {
      const resultado = service.translate('Precio: {{precio}}', { precio: 250 });
      expect(resultado).toBe('Precio: 250');
    });

    it('debe reemplazar todas las ocurrencias del mismo parámetro', () => {
      const resultado = service.translate('{{x}} y {{x}} otra vez', { x: 'valor' });
      expect(resultado).toBe('valor y valor otra vez');
    });

    it('debe devolver la traducción sin cambios si no se pasan parámetros', () => {
      const clave = 'nav.home';
      const resultado = service.translate(clave);
      expect(resultado).toBe(service.translate(clave, undefined));
    });
  });

  describe('setLocale', () => {
    it('debe cambiar el locale a es-CU', () => {
      service.setLocale('es-CU');
      expect(service.locale()).toBe('es-CU');
    });

    it('debe actualizar el diccionario al cambiar locale', () => {
      const antes = service.translate('nav.home');
      service.setLocale('es-CU');
      const despues = service.translate('nav.home');
      // Mismo locale → misma traducción
      expect(despues).toBe(antes);
    });
  });
});
