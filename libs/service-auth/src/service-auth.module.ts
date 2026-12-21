import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ServiceJwtGuard } from './service-jwt.guard';

@Global()
@Module({
  providers: [
    ServiceJwtGuard,
    {
      provide: APP_GUARD,
      useExisting: ServiceJwtGuard,
    },
  ],
  exports: [ServiceJwtGuard],
})
export class ServiceAuthModule {}
