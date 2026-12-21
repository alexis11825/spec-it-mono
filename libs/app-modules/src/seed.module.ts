import { Module } from '@nestjs/common';
import { SeedModule } from '../../../apps/ecommerce-enterprise/backend/src/app/seed/seed.module';

/**
 * Wrapper for the existing SeedModule.
 */
@Module({
  imports: [SeedModule],
  exports: [SeedModule],
})
export class SeedWrapperModule {}
