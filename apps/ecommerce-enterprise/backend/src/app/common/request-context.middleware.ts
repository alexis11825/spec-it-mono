import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { requestContextStorage, RequestContext } from './request-context';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    let authorization = req.headers.authorization as string | undefined;

    if (!authorization && req.cookies?.access_token) {
      authorization = `Bearer ${req.cookies.access_token}`;
    }

    const correlationId = (req.headers['x-correlation-id'] as string | undefined) ?? randomUUID();

    const context: RequestContext = {
      authorization,
      correlationId,
      idempotencyKey: req.headers['x-idempotency-key'] as string | undefined,
    };

    res.setHeader('X-Correlation-ID', correlationId);
    requestContextStorage.run(context, () => next());
  }
}
