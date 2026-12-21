import { Injectable, signal, computed } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly _contador = signal(0);

  /** true mientras haya al menos una petición en curso */
  readonly cargando = computed(() => this._contador() > 0);

  mostrar(): void {
    this._contador.update((n) => n + 1);
  }

  ocultar(): void {
    this._contador.update((n) => Math.max(0, n - 1));
  }

  reiniciar(): void {
    this._contador.set(0);
  }
}
