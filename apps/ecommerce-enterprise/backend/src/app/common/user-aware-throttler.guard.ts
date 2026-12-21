import { Injectable, ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerException, ThrottlerLimitDetail } from '@nestjs/throttler';
import { JsonLoggerService } from './json-logger.service';

@Injectable()
export class UserAwareThrottlerGuard extends ThrottlerGuard {
  private readonly securityLogger = new JsonLoggerService('SecurityAudit');

  protected async getTracker(req: Record<string, any>): Promise<string> {
    const userId = req.user?.id;
    const ip = req.ip || req.connection?.remoteAddress || 'unknown';
    return userId ? `user:${userId}` : `ip:${ip}`;
  }

  protected async throwThrottlingException(
    context: ExecutionContext,
    throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    const req = context.switchToHttp().getRequest();
    this.securityLogger.security({
      eventType: 'RATE_LIMIT_EXCEEDED',
      userId: req.user?.id,
      ip: req.ip,
      details: { limit: throttlerLimitDetail.limit, ttl: throttlerLimitDetail.ttl, path: req.path },
    });
    throw new ThrottlerException();
  }
}
