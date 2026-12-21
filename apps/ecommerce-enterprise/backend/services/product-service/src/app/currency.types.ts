export enum CurrencyType {
  CUP = 'CUP',
  MLC = 'MLC',
  USD = 'USD',
}

export const CURRENCY_LABELS: Record<CurrencyType, string> = {
  [CurrencyType.CUP]: 'Peso Cubano',
  [CurrencyType.MLC]: 'Moneda Libremente Convertible',
  [CurrencyType.USD]: 'Dólar Estadounidense',
};

export const CURRENCY_SYMBOLS: Record<CurrencyType, string> = {
  [CurrencyType.CUP]: '$',
  [CurrencyType.MLC]: '$',
  [CurrencyType.USD]: 'USD$',
};

export const DEFAULT_EXCHANGE_RATES: { from: CurrencyType; to: CurrencyType; rate: number }[] = [
  { from: CurrencyType.CUP, to: CurrencyType.MLC, rate: 1 / 24 },
  { from: CurrencyType.CUP, to: CurrencyType.USD, rate: 1 / 120 },
  { from: CurrencyType.MLC, to: CurrencyType.CUP, rate: 24 },
  { from: CurrencyType.MLC, to: CurrencyType.USD, rate: 1 / 5 },
  { from: CurrencyType.USD, to: CurrencyType.CUP, rate: 120 },
  { from: CurrencyType.USD, to: CurrencyType.MLC, rate: 5 },
];
