import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '@environments/environment';

/** Etapas del embudo aceptadas por el backend (lista blanca en RegistrarEventoFunnelDto). */
export type EventoEmbudo = 'visit' | 'cart' | 'checkout' | 'purchase';

const CLAVE_SESION = 'funnel_session_id';

/**
 * Registro básico de eventos del embudo de conversión
 * (visitas → carrito → checkout → compra) para el dashboard administrativo.
 *
 * La analítica es best-effort: nunca lanza ni bloquea la navegación. Sólo se
 * ejecuta en el navegador — durante el SSR no hay visitas reales que registrar
 * y `sessionStorage` no existe.
 */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly http = inject(HttpClient);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly apiUrl = environment.apiUrl;

  /** Claves ya enviadas cuando `unaPorSesion` está activo, para no inflar etapas. */
  private readonly yaRegistrado = new Set<string>();

  /**
   * Registra un evento del embudo.
   *
   * `unaPorSesion` evita inflar una etapa cuando el usuario repite la acción
   * (p. ej. el catálogo registra una sola visita aunque recorra 10 productos).
   */
  registrar(evento: EventoEmbudo, opciones: { path?: string; unaPorSesion?: boolean } = {}): void {
    if (!this.isBrowser) return;

    const path = opciones.path ?? this.pathActual();
    const clave = `${evento}:${path}`;
    if (opciones.unaPorSesion) {
      if (this.yaRegistrado.has(clave)) return;
      this.yaRegistrado.add(clave);
    }

    const body = {
      evento,
      sessionId: this.sessionId(),
      path,
    };

    // Fire-and-forget: un fallo de analítica nunca debe afectar al usuario.
    void firstValueFrom(
      this.http.post(`${this.apiUrl}/analytics/event`, body, { withCredentials: true }),
    ).catch(() => undefined);
  }

  /** Identificador de sesión anónimo; se reutiliza durante la pestaña. */
  private sessionId(): string | undefined {
    try {
      let id = sessionStorage.getItem(CLAVE_SESION);
      if (!id) {
        id = this.generarId();
        sessionStorage.setItem(CLAVE_SESION, id);
      }
      return id;
    } catch {
      return undefined;
    }
  }

  private generarId(): string {
    const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    return id.slice(0, 64);
  }

  private pathActual(): string {
    try {
      return location.pathname.slice(0, 300);
    } catch {
      return '/';
    }
  }
}
