import { Module } from '@nestjs/common';
import { UsersModule } from '../../../apps/ecommerce-enterprise/backend/src/app/users/users.module';

/**
 * Wrapper module that re‑exports the existing UsersModule.
 * Allows the backend to keep a clean, high‑level AppModule that imports
 * only the wrapper modules from libs/app-modules.
 */
@Module({
  imports: [UsersModule],
  exports: [UsersModule],
})
export class UsersWrapperModule {}
