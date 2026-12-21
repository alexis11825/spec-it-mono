import { HttpInterceptorFn, HttpRequest, HttpHandlerFn } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';

function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function isMutatingMethod(method: string): boolean {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  let clon = req.clone({ withCredentials: true });

  if (isMutatingMethod(req.method)) {
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      clon = clon.clone({ headers: clon.headers.set('x-csrf-token', csrfToken) });
    }
  }

  return next(clon);
};
