import { Injectable, inject, signal, PLATFORM_ID } from '@angular/core';
import { ES_CU } from './translations/es-cu';

export type Locale = 'es-CU';

const DICTIONARIES: Record<Locale, Record<string, string>> = {
  'es-CU': ES_CU,
};

@Injectable({ providedIn: 'root' })
export class TranslationService {
  private readonly _locale = signal<Locale>('es-CU');
  readonly locale = this._locale.asReadonly();

  private dictionary: Record<string, string> = DICTIONARIES['es-CU'];

  /**
   * Traduce una clave al idioma activo.
   * Soporta interpolación: '¡Quedan {{count}}!' → '¡Quedan 5!'
   */
  translate(key: string, params?: Record<string, string | number>): string {
    let value = this.dictionary[key] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        value = value.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
      }
    }
    return value;
  }

  setLocale(locale: Locale): void {
    this._locale.set(locale);
    this.dictionary = DICTIONARIES[locale];
  }
}
