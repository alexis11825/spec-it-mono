import { CurrencyDisplayPipe, CupCurrencyPipe } from './currency.pipe';

describe('CurrencyDisplayPipe', () => {
  let pipe: CurrencyDisplayPipe;

  beforeEach(() => {
    pipe = new CurrencyDisplayPipe();
  });

  it('debe formatear valor en CUP por defecto', () => {
    expect(pipe.transform(250)).toBe('$250.00 CUP');
  });

  it('debe formatear valor en MLC', () => {
    expect(pipe.transform(100, 'MLC')).toBe('$100.00 MLC');
  });

  it('debe formatear valor en USD', () => {
    expect(pipe.transform(50, 'USD')).toBe('USD$50.00 USD');
  });

  it('debe manejar valor null', () => {
    expect(pipe.transform(null)).toBe('$0.00 CUP');
  });

  it('debe manejar valor undefined', () => {
    expect(pipe.transform(undefined)).toBe('$0.00 CUP');
  });

  it('debe manejar string numérico', () => {
    expect(pipe.transform('150')).toBe('$150.00 CUP');
  });

  it('debe manejar string no numérico', () => {
    expect(pipe.transform('abc')).toBe('$0.00 CUP');
  });

  it('debe manejar valor 0', () => {
    expect(pipe.transform(0)).toBe('$0.00 CUP');
  });

  it('debe manejar decimales', () => {
    expect(pipe.transform(99.9)).toBe('$99.90 CUP');
  });
});

describe('CupCurrencyPipe', () => {
  let pipe: CupCurrencyPipe;

  beforeEach(() => {
    pipe = new CupCurrencyPipe();
  });

  it('debe delegar a CurrencyDisplayPipe en CUP por defecto', () => {
    expect(pipe.transform(250)).toBe('$250.00 CUP');
  });

  it('debe delegar con moneda especificada', () => {
    expect(pipe.transform(100, 'MLC')).toBe('$100.00 MLC');
  });
});
