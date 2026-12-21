import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '@environments/environment';

/** Resultado de `GET /envios/zonas/cotizar` (gateway → ShippingZonesService). */
export interface CotizacionEnvio {
  zona: string | null;
  /** Nombre del pueblo que resolvió la tarifa, o null si se resolvió por zona. */
  localidad: string | null;
  costo: number;
  envioGratis: boolean;
  metodosEnvio: string[];
}

/** Localidad (pueblo) con tarifa propia, de `GET /envios/localidades`. */
export interface LocalidadEnvio {
  id: number;
  provincia: string;
  municipio: string;
  nombre: string;
  tarifaFija: number;
  activo: boolean;
}

/**
 * Cotización de envío por provincia (M6) y localidades (pueblos con tarifa
 * propia).
 *
 * Cada llamada se considera "best-effort": si el backend no responde (tabla
 * `shipping_zones`/`shipping_localidades` sin migrar, caída transitoria)
 * devuelve `null`/`[]` y el carrito mantiene su regla local, para que el
 * checkout nunca se quede sin precio.
 */
@Injectable({ providedIn: 'root' })
export class ShippingService {
  private readonly http = inject(HttpClient);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly apiUrl = environment.apiUrl;

  async cotizar(
    provincia: string,
    subtotalCUP: number,
    pesoKg = 0,
    municipio?: string,
  ): Promise<CotizacionEnvio | null> {
    // Durante el SSR no hay una sesión real que cotizar.
    if (!this.isBrowser || !provincia.trim()) return null;

    try {
      // HttpParams es inmutable: cada `set` devuelve una instancia nueva.
      let params = new HttpParams()
        .set('provincia', provincia.trim())
        .set('subtotal', String(subtotalCUP))
        .set('pesoKg', String(pesoKg));
      if (municipio && municipio.trim()) {
        params = params.set('municipio', municipio.trim());
      }
      const res = await firstValueFrom(
        this.http.get<CotizacionEnvio>(`${this.apiUrl}/envios/zonas/cotizar`, {
          params,
          withCredentials: true,
        }),
      );
      return res ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Localidades activas de una provincia (público). El checkout consulta al
   * cambiar de provincia: si devuelve lista, muestra el selector de pueblo;
   * si no, se mantiene el input de municipio libre.
   */
  async obtenerLocalidades(provincia: string): Promise<LocalidadEnvio[]> {
    if (!this.isBrowser || !provincia.trim()) return [];

    try {
      const params = new HttpParams().set('provincia', provincia.trim());
      const res = await firstValueFrom(
        this.http.get<LocalidadEnvio[]>(`${this.apiUrl}/envios/localidades`, {
          params,
          withCredentials: true,
        }),
      );
      return res ?? [];
    } catch {
      return [];
    }
  }
}
