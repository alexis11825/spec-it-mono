import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PermissionEntity, RoleEntity } from '../auth/permission.entity';
import { User } from '../users/user.entity';
import { RolesService } from './roles.service';
import { RolesController } from './roles.controller';

/**
 * Roles y permisos granulares (M8).
 *
 * Es @Global() a propósito: RolesGuard se declara con `@UseGuards(..., RolesGuard)`
 * en controladores de varios módulos (proxy, config, auditoría) y Nest
 * instancia el guard con el inyector del módulo del controlador, por lo que
 * RolesService debe ser resoluble desde cualquier módulo.
 */
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([RoleEntity, PermissionEntity, User])],
  controllers: [RolesController],
  providers: [RolesService],
  exports: [RolesService],
})
export class RolesModule {}
