import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AppConfigModule } from '../common/app-config.module';
import { HttpClient } from '../common/http-client';
import { HttpProxyService } from './http-proxy.service';
import { ProductProxyController } from './product-proxy.controller';
import { OrderProxyController } from './order-proxy.controller';
import { TrackingProxyController } from './tracking-proxy.controller';
import { CouponProxyController } from './coupon-proxy.controller';
import { PaymentProxyController } from './payment-proxy.controller';
import { ExchangeRateProxyController } from './exchange-rate-proxy.controller';
import { ReviewProxyController } from './review-proxy.controller';
import { PickupLocationProxyController } from './pickup-location-proxy.controller';
import { InventoryProxyController } from './inventory-proxy.controller';
import { AdminAuditController } from './admin-audit.controller';
import { AdminUsersController } from './admin-users.controller';
import { StatsProxyController } from './stats-proxy.controller';
import { AnalyticsProxyController } from './analytics-proxy.controller';
import { AnalyticsAdminController } from './analytics-admin.controller';
import { ContabilidadProxyController } from './contabilidad-proxy.controller';
import { AuditModule } from '../audit/audit.module';
import { UsersModule } from '../users/users.module';
import { ShippingModule } from '../shipping/shipping.module';


@Module({
  imports: [AuthModule, AppConfigModule, AuditModule, UsersModule, ShippingModule],
  controllers: [ProductProxyController, OrderProxyController, TrackingProxyController, CouponProxyController, PaymentProxyController, ExchangeRateProxyController, ReviewProxyController, PickupLocationProxyController, InventoryProxyController, AdminAuditController, AdminUsersController, StatsProxyController, AnalyticsProxyController, AnalyticsAdminController, ContabilidadProxyController],
  providers: [HttpClient, HttpProxyService],
})
export class ProxyModule {}
