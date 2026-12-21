import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { LoadingService } from '../services/loading.service';

export const loadingInterceptor: HttpInterceptorFn = (req, next) => {
  // Saltar peticiones a assets o con header especial
  if (req.url.includes('/assets') || req.headers.has('X-Skip-Loading')) {
    return next(req);
  }

  const loadingService = inject(LoadingService);
  loadingService.mostrar();

  return next(req).pipe(
    finalize(() => loadingService.ocultar()),
  );
};
