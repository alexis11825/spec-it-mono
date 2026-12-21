import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { createTypeOrmConfig } from '@project/db';
import { SecurityHeadersMiddleware } from './common/security-headers.middleware';
import { RequestContextMiddleware } from './common/request-context.middleware';
import { CsrfMiddleware } from './common/csrf.middleware';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { AuditModule } from './audit/audit.module';
import { UsersWrapperModule } from '@app-modules/users.module';
import { ProxyWrapperModule } from '@app-modules/proxy.module';
import { SeedWrapperModule } from '@app-modules/seed.module';
import { EnvValidatorService } from '@project/env-validator';
import { AppThrottlerModule } from './common/app-throttler.module';
import { HealthModule } from '@project/health';
import { ObservabilityModule, CorrelationIdMiddleware } from '@project/observability';
import { ConfigModule as StoreConfigModule } from './config/config.module';
import { ShippingModule } from './shipping/shipping.module';
import { RolesModule } from './roles/roles.module';
import { ReconciliationModule } from './reconciliation/reconciliation.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => createTypeOrmConfig(config, 'gateway'),
    }),
    ObservabilityModule.forRoot(),
    AuthModule,
    AuditModule,
    UsersWrapperModule,
    ProxyWrapperModule,
    SeedWrapperModule,
    AppThrottlerModule,
    HealthModule.forRoot({ redis: true, database: true }),
    StoreConfigModule,
    ShippingModule,
    RolesModule,
    ReconciliationModule,
  ],
  controllers: [AppController],
  providers: [AppService, EnvValidatorService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(RequestContextMiddleware, CorrelationIdMiddleware)
      .forRoutes('*path')
      .apply(SecurityHeadersMiddleware)
      .forRoutes('*path')
      .apply(CsrfMiddleware)
      .exclude('api/v1/payments/webhook', 'api/v1/payments/webhook/transfermovil', 'api/v1/payments/mock-complete')
      .forRoutes('*path');
  }
}
