import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { createTypeOrmConfig } from '@project/db';
import { CqrsModule } from '@nestjs/cqrs';
import { OutboxModule } from '@project/outbox';
import { RedisModule } from '@project/redis';
import { OdooModule } from '@project/odoo-client';
import { HealthModule } from '@project/health';
import { ServiceAuthModule } from '@project/service-auth';
import { ObservabilityModule } from '@project/observability';
import { EnvValidatorService } from '@project/env-validator';
import { OrderController } from './order.controller';
import { TrackingController } from './tracking.controller';
import { OrderService } from './order.service';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { Coupon } from './coupon.entity';
import { CouponUsage } from './coupon-usage.entity';
import { CouponService } from './coupon.service';
import { CouponController } from './coupon.controller';
import { PickupLocation } from './pickup-location.entity';
import { PickupLocationService } from './pickup-location.service';
import { PickupLocationController } from './pickup-location.controller';
import { OutboxMensajeEntity } from '@project/outbox';
import { OrderStatusHistory } from './order-status-history.entity';
import { OrderDocument } from './order-document.entity';
import { OrderDocumentService } from './order-document.service';
import { OrderDocumentController } from './order-document.controller';
import { FunnelEvent } from './funnel-event.entity';
import { AnalyticsSnapshot } from './analytics-snapshot.entity';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { CrearOrdenHandler } from './commands/handlers/crear-orden.handler';
import { ActualizarEstadoHandler } from './commands/handlers/actualizar-estado.handler';
import { ObtenerOrdenHandler } from './queries/handlers/obtener-orden.handler';
import { ListarOrdenesHandler } from './queries/handlers/listar-ordenes.handler';
import { OrdenCreadaHandler } from './events/handlers/orden-creada.handler';
import { OrdenCanceladaHandler } from './events/handlers/orden-cancelada.handler';
import { OrderEventListener } from './events/order-event-listener.service';
import { OrdenSaga } from './saga/orden.saga';
import { ComprobanteContable } from './contabilidad/comprobante-contable.entity';
import { ContabilidadSyncService } from './contabilidad/contabilidad-sync.service';
import { ContabilidadController } from './contabilidad/contabilidad.controller';
import { ContabilidadResumenController } from './contabilidad/contabilidad-resumen.controller';
import { OrderPdfService } from './order-pdf.service';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';
import { OutboxMetricsService } from './outbox-metrics.service';

const CommandHandlers = [CrearOrdenHandler, ActualizarEstadoHandler];
const QueryHandlers = [ObtenerOrdenHandler, ListarOrdenesHandler];
const EventHandlers = [OrdenCreadaHandler, OrdenCanceladaHandler];
const Sagas = [OrdenSaga];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => createTypeOrmConfig(config, 'order_service'),
    }),
    TypeOrmModule.forFeature([Order, OrderItem, Coupon, CouponUsage, PickupLocation, OutboxMensajeEntity, OrderStatusHistory, OrderDocument, FunnelEvent, AnalyticsSnapshot, ComprobanteContable]),
    CqrsModule,
    OutboxModule,
    RedisModule,
    OdooModule,
    HealthModule.forRoot({ redis: true, database: true, odoo: true }),
    ServiceAuthModule,
    ObservabilityModule.forRoot(),
  ],
  controllers: [OrderController, TrackingController, CouponController, PickupLocationController, StatsController, OrderDocumentController, AnalyticsController, ContabilidadController, ContabilidadResumenController],
  providers: [OrderService, CouponService, PickupLocationService, OrderPdfService, OrderDocumentService, StatsService, AnalyticsService, EnvValidatorService, OutboxMetricsService, ...CommandHandlers, ...QueryHandlers, ...EventHandlers, ...Sagas, OrderEventListener, ContabilidadSyncService],
})
export class AppModule {}
