import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { Request } from 'express';
import { CORRELATION_ID_CTX } from './correlation-id.middleware';

/**
 * Interceptor que enriquece cada request con logging estructurado:
 * - Correlation ID
 * - Método HTTP + ruta
 * - Duración del request
 * - Status code de respuesta
 */
@Injectable()
export class ObservabilityInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Observability');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<Request>();
    const correlationId =
      (request.res?.locals?.[CORRELATION_ID_CTX] as string) || 'n/a';
    const method = request.method;
    const url = request.url;
    const startTime = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - startTime;
          const statusCode = request.res?.statusCode;
          this.logger.log({
            correlationId,
            method,
            url,
            statusCode,
            durationMs: duration,
          });
        },
        error: (err) => {
          const duration = Date.now() - startTime;
          this.logger.error({
            correlationId,
            method,
            url,
            statusCode: err.status || 500,
            durationMs: duration,
            error: err.message,
          });
        },
      }),
    );
  }
}
