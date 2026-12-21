import { Module, DynamicModule, Provider, InjectionToken } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HealthCheckController, HEALTH_INDICATORS } from './health.controller';
import { RedisHealthIndicator } from './redis.health';
import { DatabaseHealthIndicator } from './database.health';
import { OdooHealthIndicator } from './odoo.health';
import { RedisModule } from '@project/redis';
import { OdooModule } from '@project/odoo-client';

export interface HealthModuleOptions {
  /** Incluir indicador de Redis */
  redis?: boolean;
  /** Incluir indicador de base de datos (TypeORM) */
  database?: boolean;
  /** Incluir indicador de Odoo */
  odoo?: boolean;
  /** Indicadores personalizados adicionales */
  extraIndicators?: Provider[];
}

@Module({})
export class HealthModule {
  static forRoot(options: HealthModuleOptions = {}): DynamicModule {
    const indicators: Provider[] = [];

    if (options.redis) {
      indicators.push(RedisHealthIndicator);
    }
    if (options.database) {
      indicators.push(DatabaseHealthIndicator);
    }
    if (options.odoo) {
      indicators.push(OdooHealthIndicator);
    }
    if (options.extraIndicators) {
      indicators.push(...options.extraIndicators);
    }

    const imports: any[] = [TerminusModule];
    if (options.redis) {
      imports.push(RedisModule);
    }
    if (options.odoo) {
      imports.push(OdooModule);
    }

    return {
      module: HealthModule,
      imports,
      controllers: [HealthCheckController],
      providers: [
        ...indicators,
        {
          provide: HEALTH_INDICATORS,
          useFactory: (...injected: any[]) => injected,
          inject: indicators as InjectionToken[],
        },
      ],
      exports: [...indicators],
    };
  }
}
