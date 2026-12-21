import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { OdooHttpService } from './odoo-http.service';
import { ISeguimientoPublico } from '../interfaces';

/**
 * Consulta el seguimiento público de un envío por número de guía.
 * El endpoint no requiere sesión: el cliente llega desde el enlace del email.
 */
@Injectable({ providedIn: 'root' })
export class TrackingService {
  private readonly http = inject(OdooHttpService);

  async consultar(codigo: string): Promise<ISeguimientoPublico | null> {
    const limpio = codigo.trim();
    if (!limpio) {
      return null;
    }
    return (
      (await firstValueFrom(
        this.http.get<ISeguimientoPublico>(`/tracking/${encodeURIComponent(limpio)}`),
      )) ?? null
    );
  }
}
