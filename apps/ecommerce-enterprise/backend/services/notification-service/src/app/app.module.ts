import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { createTypeOrmConfig } from '@project/db';
import { RedisModule } from '@project/redis';
import { OutboxModule } from '@project/outbox';
import { OutboxMensajeEntity } from '@project/outbox';
import { HealthModule } from '@project/health';
import { ServiceAuthModule } from '@project/service-auth';
import { ObservabilityModule } from '@project/observability';
import { EnvValidatorService } from '@project/env-validator';
import { Notification } from './notification.entity';
import { NotificationQueueService } from './notification-queue.service';
import { NotificationController } from './notification.controller';
import { AlertsController } from './alerts.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...createTypeOrmConfig(config, 'notification_service'),
        entities: [Notification, OutboxMensajeEntity],
      }),
    }),
    TypeOrmModule.forFeature([Notification, OutboxMensajeEntity]),
    RedisModule,
    OutboxModule,
    HealthModule.forRoot({ redis: true, database: true }),
    ServiceAuthModule,
    ObservabilityModule.forRoot(),
  ],
  controllers: [NotificationController, AlertsController],
  providers: [NotificationQueueService, EnvValidatorService],
  exports: [NotificationQueueService],
})
export class AppModule {}
