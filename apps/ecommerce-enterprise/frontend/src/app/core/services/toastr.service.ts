import { Injectable, signal, computed } from '@angular/core';

export interface MensajeToast {
  id: number;
  mensaje: string;
  tipo: 'success' | 'error' | 'warning' | 'info';
  duracion: number;
}

@Injectable({ providedIn: 'root' })
export class ToastrService {
  private readonly _mensajes = signal<MensajeToast[]>([]);
  private contadorId = 0;

  readonly mensajes = this._mensajes.asReadonly();
  readonly hayMensajes = computed(() => this._mensajes().length > 0);

  exito(mensaje: string, duracion = 3000): void {
    this.agregar(mensaje, 'success', duracion);
  }

  error(mensaje: string, duracion = 5000): void {
    this.agregar(mensaje, 'error', duracion);
  }

  advertencia(mensaje: string, duracion = 4000): void {
    this.agregar(mensaje, 'warning', duracion);
  }

  info(mensaje: string, duracion = 3000): void {
    this.agregar(mensaje, 'info', duracion);
  }

  remover(id: number): void {
    this._mensajes.update((msgs) => msgs.filter((m) => m.id !== id));
  }

  limpiar(): void {
    this._mensajes.set([]);
  }

  private agregar(mensaje: string, tipo: MensajeToast['tipo'], duracion: number): void {
    const id = ++this.contadorId;
    this._mensajes.update((msgs) => [...msgs, { id, mensaje, tipo, duracion }]);

    if (duracion > 0) {
      setTimeout(() => this.remover(id), duracion);
    }
  }
}
