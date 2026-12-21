import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export type CurrencyCode = 'CUP' | 'MLC' | 'USD';

export const MONEDAS_SOPORTADAS: readonly CurrencyCode[] = ['CUP', 'MLC', 'USD'];

export interface ExchangeRate {
  id: number;
  fromCurrency: string;
  toCurrency: string;
  rate: number;
}

export interface ConversionResult {
  amount: number;
  from: string;
  to: string;
  result: number;
}

@Injectable({ providedIn: 'root' })
export class ExchangeRateService {
  private readonly _tasas = signal<ExchangeRate[]>([]);
  private readonly _cargando = signal(false);

  readonly tasas = this._tasas.asReadonly();
  readonly cargando = this._cargando.asReadonly();

  /** Mapa de tasa: `${from}-${to}` → rate */
  readonly tasasMap = computed(() => {
    const map = new Map<string, number>();
    for (const t of this._tasas()) {
      map.set(`${t.fromCurrency}-${t.toCurrency}`, t.rate);
    }
    return map;
  });

  private readonly http = inject(HttpClient);

  async cargarTasas(): Promise<void> {
    this._cargando.set(true);
    try {
      const tasas = await firstValueFrom(this.http.get<ExchangeRate[]>(`${environment.apiUrl}/exchange-rates`));
      if (tasas) this._tasas.set(tasas);
    } catch (e) {
      console.error('Error al cargar tasas de cambio', e);
    } finally {
      this._cargando.set(false);
    }
  }

  async convertir(monto: number, from: CurrencyCode, to: CurrencyCode): Promise<number> {
    if (from === to) return monto;

    const cached = this.tasasMap().get(`${from}-${to}`);
    if (cached !== undefined) return Math.round(monto * cached * 100) / 100;

    const cachedInverse = this.tasasMap().get(`${to}-${from}`);
    if (cachedInverse !== undefined) return Math.round((monto / cachedInverse) * 100) / 100;

    try {
      const result = await firstValueFrom(this.http.get<ConversionResult>(`${environment.apiUrl}/exchange-rates/convert`, {
        params: { amount: monto.toString(), from, to },
      }));
      return result?.result ?? monto;
    } catch {
      return monto;
    }
  }

  convertirSync(monto: number, from: CurrencyCode, to: CurrencyCode): number {
    if (from === to) return monto;

    const cached = this.tasasMap().get(`${from}-${to}`);
    if (cached !== undefined) return Math.round(monto * cached * 100) / 100;

    const cachedInverse = this.tasasMap().get(`${to}-${from}`);
    if (cachedInverse !== undefined) return Math.round((monto / cachedInverse) * 100) / 100;

    if (from !== 'CUP' && to !== 'CUP') {
      const fromCUP = this.tasasMap().get(`${from}-CUP`);
      const cupTo = this.tasasMap().get(`CUP-${to}`);
      if (fromCUP !== undefined && cupTo !== undefined) {
        const enCUP = monto * fromCUP;
        return Math.round(enCUP * cupTo * 100) / 100;
      }
    }

    return monto;
  }
}
