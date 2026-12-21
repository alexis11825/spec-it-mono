import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { createTypeOrmConfig } from '@project/db';
import { AppController } from './app.controller';
import { PaymentService } from './payment.service';
import { CircuitBreakerService } from './circuit-breaker.service';
import { PaymentPollingService } from './payment-polling.service';
import { PaymentVerificationService } from './payment-verification.service';
import { PaymentsGateway } from './payments.gateway';
import { Payment } from './payment.entity';
import { WebhookEvent } from './webhook-event.entity';
import { StaticQrPayment } from './static-qr-payment.entity';
import { StaticQrPaymentService } from './static-qr-payment.service';
import { OutboxMensajeEntity } from '@project/outbox';
import { EnzonaModule } from '@project/enzona-sdk';
import { TransfermovilModule } from '@project/transfermovil-sdk';
import { OdooModule } from '@project/odoo-client';
import { RedisModule } from '@project/redis';
import { OutboxModule } from '@project/outbox';
import { HealthModule } from '@project/health';
import { ServiceAuthModule } from '@project/service-auth';
import { ObservabilityModule } from '@project/observability';
import { EnvValidatorService } from '@project/env-validator';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => createTypeOrmConfig(config, 'payment_service'),
    }),
    TypeOrmModule.forFeature([Payment, OutboxMensajeEntity, WebhookEvent, StaticQrPayment]),
    EnzonaModule,
    TransfermovilModule,
    OdooModule,
    RedisModule,
    OutboxModule,
    HealthModule.forRoot({ redis: true, database: true, odoo: true }),
    ServiceAuthModule,
    ObservabilityModule.forRoot(),
  ],
  controllers: [AppController],
  providers: [PaymentService, CircuitBreakerService, PaymentPollingService, PaymentVerificationService, PaymentsGateway, EnvValidatorService, StaticQrPaymentService],
})
export class AppModule {}
