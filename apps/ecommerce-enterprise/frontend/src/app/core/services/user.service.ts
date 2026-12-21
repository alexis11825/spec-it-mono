import { Injectable, signal, computed, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { OdooHttpService } from './odoo-http.service';
import { IUsuario } from '../interfaces';

type Usuario = IUsuario;

/**
 * Servicio que gestiona las operaciones de usuarios en el frontend.
 * Se comunica con GET/PATCH /api/v1/users/:id del backend.
 */
@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly _usuarioActual = signal<Usuario | null>(null);
  readonly usuarioActual = this._usuarioActual.asReadonly();
  readonly tieneUsuario = computed(() => this._usuarioActual() !== null);

  private readonly http = inject(OdooHttpService);

  /** Obtener datos de un usuario por su ID */
  async obtenerUsuario(id: number): Promise<Usuario> {
    const usuario = await firstValueFrom(this.http.get<Usuario>(`/users/${id}`));
    if (usuario) {
      this._usuarioActual.set(usuario);
    }
    return usuario!;
  }

  /** Actualizar datos de un usuario */
  async actualizarUsuario(id: number, datos: Partial<Pick<Usuario, 'nombre' | 'email' | 'rol'>>): Promise<Usuario> {
    const usuario = await firstValueFrom(this.http.patch<Usuario>(`/users`, id, datos));
    if (usuario) {
      this._usuarioActual.set(usuario);
    }
    return usuario!;
  }

  /** Limpiar usuario actual */
  limpiar(): void {
    this._usuarioActual.set(null);
  }
}
