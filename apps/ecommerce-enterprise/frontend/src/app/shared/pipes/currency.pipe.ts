import { Pipe, PipeTransform } from '@angular/core';

type CurrencyCode = 'CUP' | 'MLC' | 'USD';

const CURRENCY_CONFIG: Record<CurrencyCode, { symbol: string; label: string }> = {
  CUP: { symbol: '$', label: 'CUP' },
  MLC: { symbol: '$', label: 'MLC' },
  USD: { symbol: 'USD$', label: 'USD' },
};

/**
 * Pipe para formatear montos en distintas monedas.
 * Uso: {{ valor | currencyDisplay }}         → muestra en CUP por defecto
 *      {{ valor | currencyDisplay:'MLC' }}   → muestra en MLC
 *      {{ valor | currencyDisplay:'USD' }}   → muestra en USD
 */
@Pipe({
  name: 'currencyDisplay',
  standalone: true,
})
export class CurrencyDisplayPipe implements PipeTransform {
  transform(valor: any, currency: CurrencyCode = 'CUP'): string {
    const num = Number(valor);
    if (isNaN(num) || valor == null) return this.formatZero(currency);

    const config = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.CUP;
    return `${config.symbol}${num.toFixed(2)} ${config.label}`;
  }

  private formatZero(currency: CurrencyCode): string {
    const config = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.CUP;
    return `${config.symbol}0.00 ${config.label}`;
  }
}

/**
 * Pipe de compatibilidad: redirige a CurrencyDisplayPipe.
 * Mantiene el nombre 'cupCurrency' para no romper templates existentes.
 */
@Pipe({
  name: 'cupCurrency',
  standalone: true,
})
export class CupCurrencyPipe implements PipeTransform {
  private readonly displayPipe = new CurrencyDisplayPipe();

  transform(valor: any, currency?: string): string {
    return this.displayPipe.transform(valor, (currency as CurrencyCode) || 'CUP');
  }
}
