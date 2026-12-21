import { TestBed } from '@angular/core/testing';
import { TransPipe } from './trans.pipe';
import { TranslationService } from './translation.service';

describe('TransPipe', () => {
  let pipe: TransPipe;
  let translationService: TranslationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TranslationService],
    });
    translationService = TestBed.inject(TranslationService);
    pipe = TestBed.runInInjectionContext(() => new TransPipe());
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(pipe).toBeTruthy();
  });

  it('debe traducir una clave usando TranslationService', () => {
    const resultado = pipe.transform('nav.home');
    expect(resultado).toBe(translationService.translate('nav.home'));
  });

  it('debe devolver la clave si no existe la traducción', () => {
    expect(pipe.transform('clave.fantasma')).toBe('clave.fantasma');
  });

  it('debe interpolar parámetros', () => {
    const resultado = pipe.transform('Precio: {{precio}}', { precio: 100 });
    expect(resultado).toBe('Precio: 100');
  });

  it('debe interpolar múltiples parámetros', () => {
    const resultado = pipe.transform('{{a}} + {{b}}', { a: 'X', b: 'Y' });
    expect(resultado).toBe('X + Y');
  });

  it('debe delegar correctamente con parámetros numéricos', () => {
    const resultado = pipe.transform('orders.orderNumber', { id: 7 });
    const esperado = translationService.translate('orders.orderNumber', { id: 7 });
    expect(resultado).toBe(esperado);
  });

  it('debe funcionar sin parámetros', () => {
    const resultado = pipe.transform('nav.home');
    expect(typeof resultado).toBe('string');
    expect(resultado.length).toBeGreaterThan(0);
  });
});
