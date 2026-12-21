import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs';
import { Request } from 'express';
import { httpRequestsTotal, httpRequestDurationSeconds } from './metrics.registry';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<Request>();
    const method = request.method;
    const route = request.route?.path || request.url;

    const timer = httpRequestDurationSeconds.startTimer({ method, route });

    return next.handle().pipe(
      tap({
        next: () => {
          const statusCode = context.switchToHttp().getResponse().statusCode;
          timer({ status_code: statusCode });
          httpRequestsTotal.inc({ method, route, status_code: statusCode });
        },
        error: (err) => {
          const statusCode = err.status || 500;
          timer({ status_code: statusCode });
          httpRequestsTotal.inc({ method, route, status_code: statusCode });
        },
      }),
    );
  }
}
