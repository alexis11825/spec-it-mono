import { Injectable } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult, HealthCheckError } from '@nestjs/terminus';
import { RedisService } from '@project/redis';

@Injectable()
export class RedisHealthIndicator extends HealthIndicator {
  constructor(private readonly redis: RedisService) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    const isAvailable = this.redis.isAvailable();
    const breakerStatus = this.redis.getBreakerStatus();
    const isHealthy = isAvailable && !Object.values(breakerStatus).some(s => s === 'open');

    if (isHealthy) {
      return this.getStatus(key, true, { available: true, breakers: breakerStatus });
    }
    throw new HealthCheckError(
      'Redis check failed',
      this.getStatus(key, false, { available: isAvailable, breakers: breakerStatus }),
    );
  }
}
