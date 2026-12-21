import { Module } from '@nestjs/common';
import { ProxyModule } from '../../../apps/ecommerce-enterprise/backend/src/app/proxy/proxy.module';

/**
 * Wrapper for the existing ProxyModule.
 */
@Module({
  imports: [ProxyModule],
  exports: [ProxyModule],
})
export class ProxyWrapperModule {}
