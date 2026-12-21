import { Injectable, inject } from '@angular/core';
import { OdooHttpService } from '../services/odoo-http.service';
import { IUsuario } from '../interfaces';
import { firstValueFrom } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class UserProfileService {
  private readonly http = inject(OdooHttpService);

  /** Obtener datos del usuario actual */
  async getPerfil(): Promise<IUsuario> {
    return await firstValueFrom(this.http.get<IUsuario>('/users/me'));
  }

  /** Actualizar datos del usuario (excluye rol — se gestiona vía admin) */
  async actualizarPerfil(id: number, payload: Partial<Omit<IUsuario, 'rol'>> & Record<string, any>): Promise<IUsuario> {
    const { rol, ...safePayload } = payload as any;
    return await firstValueFrom(this.http.patch<IUsuario>('/users', id, safePayload));
  }

  /** Cambiar contraseña del usuario */
  async cambiarPassword(id: number, passwordActual: string, passwordNueva: string): Promise<void> {
    await firstValueFrom(
      this.http.patch<any>('/users', id, { passwordActual, passwordNueva }, 'password'),
    );
  }

  /** Eliminar cuenta del usuario */
  async eliminarCuenta(id: number): Promise<void> {
    await firstValueFrom(this.http.delete<any>('/users', id));
  }
}
