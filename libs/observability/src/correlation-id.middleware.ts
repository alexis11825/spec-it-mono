import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { asyncLocalStorage } from './correlation-async-local';

export const CORRELATION_ID_HEADER = 'X-Correlation-ID';
export const CORRELATION_ID_CTX = 'correlationId';

/**
 * Middleware que genera o propaga un correlation ID en cada request.
 * Si el header X-Correlation-ID ya viene del cliente, se reutiliza;
 * de lo contrario se genera un UUID v4 nuevo.
 *
 * El ID se almacena en:
 * - res.locals (acceso síncrono desde controladores)
 * - AsyncLocalStorage (acceso desde cualquier capa sin pasar parámetros)
 */
@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const existingId = req.headers[CORRELATION_ID_HEADER.toLowerCase()] as string | undefined;
    const correlationId = existingId || randomUUID();

    res.locals[CORRELATION_ID_CTX] = correlationId;
    res.setHeader(CORRELATION_ID_HEADER, correlationId);

    const store = new Map<string, string>();
    store.set(CORRELATION_ID_CTX, correlationId);

    asyncLocalStorage.run(store, () => next());
  }
}
