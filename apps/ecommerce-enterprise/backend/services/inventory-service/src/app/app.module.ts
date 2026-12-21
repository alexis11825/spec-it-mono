import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { createTypeOrmConfig } from '@project/db';
import { RedisModule } from '@project/redis';
import { OdooModule } from '@project/odoo-client';
import { OutboxModule } from '@project/outbox';
import { OutboxMensajeEntity } from '@project/outbox';
import { HealthModule } from '@project/health';
import { ServiceAuthModule } from '@project/service-auth';
import { ObservabilityModule } from '@project/observability';
import { EnvValidatorService } from '@project/env-validator';
import { InventoryItem } from './inventory-item.entity';
import { StockReservation } from './stock-reservation.entity';
import { DlqMensaje } from './dlq-mensaje.entity';
import { InventorySyncService } from './inventory-sync.service';
import { CircuitBreakerService } from './circuit-breaker.service';
import { InventoryController } from './inventory.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...createTypeOrmConfig(config, 'inventory_service'),
        entities: [InventoryItem, StockReservation, OutboxMensajeEntity, DlqMensaje],
        synchronize: false,
      }),
    }),
    TypeOrmModule.forFeature([InventoryItem, StockReservation, OutboxMensajeEntity, DlqMensaje]),
    RedisModule,
    OdooModule,
    OutboxModule,
    HealthModule.forRoot({ redis: true, database: true, odoo: true }),
    ServiceAuthModule,
    ObservabilityModule.forRoot(),
  ],
  controllers: [InventoryController],
  providers: [CircuitBreakerService, InventorySyncService, EnvValidatorService],
})
export class AppModule {}
