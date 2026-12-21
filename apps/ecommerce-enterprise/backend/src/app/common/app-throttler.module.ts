import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { UserAwareThrottlerGuard } from './user-aware-throttler.guard';

/**
 * Módulo de rate limiting configurado con @nestjs/throttler.
 * - 3 req/s (short), 100 req/min (medium) por usuario autenticado o IP.
 * - UserAwareThrottlerGuard: limita por userId para requests autenticados,
 *   por IP para requests anónimos. Previene abuso con IP rotativa.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot([
      { name: 'short', ttl: 1000, limit: 3 },
      { name: 'medium', ttl: 60000, limit: 100 },
    ]),
  ],
  providers: [
    { provide: APP_GUARD, useClass: UserAwareThrottlerGuard },
  ],
  exports: [ThrottlerModule],
})
export class AppThrottlerModule {}
