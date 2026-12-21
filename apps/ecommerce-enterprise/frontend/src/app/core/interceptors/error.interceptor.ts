import { HttpInterceptorFn, HttpErrorResponse, HttpRequest, HttpHandlerFn, HttpContextToken } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';
import { catchError, switchMap, throwError, from, retry, timer, MonoTypeOperatorFunction } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { TranslationService } from '../i18n';

/** Token de contexto para indicar si una petición es reintentable (por defecto sí). */
export const RETRYABLE = new HttpContextToken(() => true);

/** Token de contexto para indicar la cantidad de reintentos (por defecto 2). */
export const MAX_RETRIES = new HttpContextToken(() => 2);

/** Token de contexto para indicar el timeout en ms (0 = sin timeout del interceptor). */
export const REQUEST_TIMEOUT = new HttpContextToken(() => 0);

const RETRYABLE_STATUSES = new Set([0, 408, 504, 502, 503]);

/**
 * Operador que reintenta peticiones fallidas con backoff exponencial.
 * Solo reintenta para status 0 (CORS), 408, 502, 503, 504.
 */
function retryWithBackoff(maxRetries: number): MonoTypeOperatorFunction<any> {
  return retry({
    count: maxRetries,
    delay: (error: HttpErrorResponse, retryCount) => {
      if (!RETRYABLE_STATUSES.has(error.status)) {
        throw error;
      }
      return timer(Math.min(1000 * Math.pow(2, retryCount - 1), 10000));
    },
  });
}

/**
 * Interceptor global de errores HTTP.
 * - 0: Error de CORS o red — reintenta con backoff.
 * - 401: Intenta refrescar el token automáticamente antes de cerrar sesión.
 * - 403: Loguea acceso denegado.
 * - 408: Timeout del servidor — reintenta con backoff.
 * - 502/503/504: Error de gateway/servidor — reintenta con backoff.
 * - 500+: Loguea error del servidor.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const isBrowser = inject(PLATFORM_ID) && typeof window !== 'undefined' && window.document ? true : false;
  const authService = inject(AuthService);
  const t = inject(TranslationService);

  const shouldRetry = req.context.get(RETRYABLE);
  const maxRetries = req.context.get(MAX_RETRIES);

  let pipeline = next(req);

  if (shouldRetry && maxRetries > 0) {
    pipeline = pipeline.pipe(retryWithBackoff(maxRetries));
  }

  return pipeline.pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && !req.url.includes('/auth/refresh') && !req.url.includes('/auth/login') && !req.url.includes('/auth/register')) {
        // Intenta el refresh si hay sesión activa en memoria o sesión persistida
        // (access token expirado pero refresh token de cookie aún vigente).
        if (authService.autenticado() || authService.tieneSesionPersistida()) {
          return manejar401(req, next, authService, t);
        }
        return throwError(() => new Error(t.translate('error.sessionExpired')));
      }

      if (error.status === 0) {
        console.error('Error de red/CORS: no se pudo conectar con el servidor');
        return throwError(() => new Error(t.translate('error.networkError')));
      }

      if (error.status === 408) {
        console.error('Timeout: el servidor tardó demasiado en responder');
        return throwError(() => new Error(t.translate('error.timeout')));
      }

      if (error.status === 504) {
        console.error('Gateway Timeout: el servidor intermedio no respondió a tiempo');
        return throwError(() => new Error(t.translate('error.gatewayTimeout')));
      }

      if (error.status === 403) {
        console.error('Acceso denegado: no tienes permisos para esta operación');
      }

      if (error.status >= 500) {
        console.error('Error del servidor:', error.message);
      }

      return throwError(() => new Error(error.error?.message || t.translate('error.serverError')));
    }),
  );
};

let refreshPromiseEnVuelo: Promise<void> | null = null;

/**
 * En caso de 401, delega el refresh del token a AuthService y reintenta la petición.
 * El backend gestiona los tokens vía cookies httpOnly, así que refrescarToken()
 * envía la cookie refresh_token automáticamente con withCredentials.
 * Si el refresh falla, AuthService.cerrarSesion() limpia la sesión automáticamente.
 * Usa una promesa compartida a nivel módulo para evitar refresh duplicados ante 401 concurrentes.
 */
function manejar401(req: HttpRequest<any>, next: HttpHandlerFn, authService: AuthService, t: TranslationService) {
  if (!refreshPromiseEnVuelo) {
    refreshPromiseEnVuelo = authService.refrescarToken().finally(() => {
      refreshPromiseEnVuelo = null;
    });
  }

  return from(refreshPromiseEnVuelo).pipe(
    switchMap(() => {
      if (authService.autenticado()) {
        return next(req);
      }
      return throwError(() => new Error(t.translate('error.sessionExpired')));
    }),
  );
}
