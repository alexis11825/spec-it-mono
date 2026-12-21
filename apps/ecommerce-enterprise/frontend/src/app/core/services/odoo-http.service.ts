import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { environment } from '@environments/environment';

export interface OdooHttpGetOptions {
  params?: Record<string, string | number | boolean>;
  headers?: Record<string, string>;
  context?: HttpContext;
  withCredentials?: boolean;
}

/**
 * Cliente HTTP para comunicarse con el API Gateway NestJS,
 * que a su vez se conecta con Odoo 18.
 * Centraliza todas las llamadas al backend.
 */
@Injectable({ providedIn: 'root' })
export class OdooHttpService {
  private readonly apiUrl = environment.apiUrl;
  private readonly http = inject(HttpClient);

  /** GET genérico (siempre JSON) */
  get<T>(ruta: string, options?: OdooHttpGetOptions) {
    const { params, headers, context, withCredentials } = options ?? {};
    return this.http.get<T>(`${this.apiUrl}${ruta}`, {
      ...(params && { params }),
      ...(headers && { headers }),
      ...(context && { context }),
      ...(withCredentials !== undefined && { withCredentials }),
    });
  }

  /** GET con responseType text (para descargas HTML/texto) */
  getText(ruta: string, options?: Omit<OdooHttpGetOptions, 'responseType'>) {
    const { params, headers, context, withCredentials } = options ?? {};
    return this.http.get(`${this.apiUrl}${ruta}`, {
      responseType: 'text',
      observe: 'body',
      ...(params && { params }),
      ...(headers && { headers }),
      ...(context && { context }),
      ...(withCredentials !== undefined && { withCredentials }),
    });
  }

  /** POST genérico. Acepta headers adicionales (p. ej. `x-idempotency-key`). */
  post<T>(ruta: string, body: unknown, options?: { headers?: Record<string, string> }) {
    return this.http.post<T>(`${this.apiUrl}${ruta}`, body, {
      ...(options?.headers && { headers: options.headers }),
    });
  }

  /** PATCH genérico. Opcionalmente acepta un subPath (ej. 'password') para rutas como /users/:id/password */
  patch<T>(ruta: string, id: number, body: unknown, subPath?: string) {
    const suffix = subPath ? `/${subPath}` : '';
    return this.http.patch<T>(`${this.apiUrl}${ruta}/${id}${suffix}`, body, { withCredentials: true });
  }

  /** DELETE genérico */
  delete<T>(ruta: string, id: number) {
    return this.http.delete<T>(`${this.apiUrl}${ruta}/${id}`);
  }
}
