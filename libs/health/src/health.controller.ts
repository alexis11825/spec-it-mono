import { Controller, Get, Inject } from '@nestjs/common';
import { HealthCheck, HealthCheckService, HealthIndicator } from '@nestjs/terminus';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

export const HEALTH_INDICATORS = 'HEALTH_INDICATORS';

@ApiTags('Health')
@Controller('health')
export class HealthCheckController {
  private readonly indicators: HealthIndicator[] = [];

  constructor(
    private readonly health: HealthCheckService,
    @Inject(HEALTH_INDICATORS) indicators: HealthIndicator[],
  ) {
    this.indicators = indicators;
  }

  @Get()
  @HealthCheck()
  @ApiOperation({ summary: 'Liveness probe — proceso vivo' })
  check() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('readiness')
  @HealthCheck()
  @ApiOperation({ summary: 'Readiness probe — verifica dependencias' })
  readiness() {
    const checks = this.indicators.map(ind => () => {
      if ('isHealthy' in ind && typeof (ind as any).isHealthy === 'function') {
        return (ind as any).isHealthy(ind.constructor.name.replace('HealthIndicator', '').toLowerCase());
      }
      return Promise.resolve({ unknown: { status: 'up' } });
    });
    return this.health.check(checks);
  }
}
