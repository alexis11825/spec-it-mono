import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { createTypeOrmConfig } from '@project/db';
import { CqrsModule } from '@nestjs/cqrs';
import { ScheduleModule } from '@nestjs/schedule';
import { RedisModule } from '@project/redis';
import { HealthModule } from '@project/health';
import { ServiceAuthModule } from '@project/service-auth';
import { ObservabilityModule } from '@project/observability';
import { EnvValidatorService } from '@project/env-validator';
import { OdooSyncService } from './odoo-sync.service';
import { OdooService } from '@project/odoo-client';
import { ProductController } from './product.controller';
import { ProductService } from './product.service';
import { Product } from './product.entity';
import { ExchangeRate } from './exchange-rate.entity';
import { SupplierPurchase } from './supplier-purchase.entity';
import { SupplierPurchaseSyncService } from './supplier-purchase-sync.service';
import { SupplierPurchasesController } from './supplier-purchases.controller';
import { ExchangeRateService } from './exchange-rate.service';
import { ExchangeRateController } from './exchange-rate.controller';
import { CrearProductoHandler } from './commands/handlers/crear-producto.handler';
import { ActualizarProductoHandler } from './commands/handlers/actualizar-producto.handler';
import { EliminarProductoHandler } from './commands/handlers/eliminar-producto.handler';
import { ObtenerProductoHandler } from './queries/handlers/obtener-producto.handler';
import { ListarProductosHandler } from './queries/handlers/listar-productos.handler';
import { ProductSeedService } from './product-seed.service';
import { Review } from './review.entity';
import { ReviewService } from './review.service';
import { ReviewController } from './review.controller';

const CommandHandlers = [CrearProductoHandler, ActualizarProductoHandler, EliminarProductoHandler];
const QueryHandlers = [ObtenerProductoHandler, ListarProductosHandler];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => createTypeOrmConfig(config, 'product_service'),
    }),
    TypeOrmModule.forFeature([Product, ExchangeRate, Review, SupplierPurchase]),
    CqrsModule,
    ScheduleModule.forRoot(),
    RedisModule,
    HealthModule.forRoot({ redis: true, database: true, odoo: true }),
    ServiceAuthModule,
    ObservabilityModule.forRoot(),
  ],
  controllers: [ProductController, ExchangeRateController, ReviewController, SupplierPurchasesController],
  providers: [ProductService, ProductSeedService, OdooSyncService, SupplierPurchaseSyncService, OdooService, ExchangeRateService, ReviewService, EnvValidatorService, ...CommandHandlers, ...QueryHandlers],
})
export class AppModule {}
