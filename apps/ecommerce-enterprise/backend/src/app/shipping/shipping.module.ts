import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ShippingZone } from './shipping-zone.entity';
import { ShippingLocalidad } from './shipping-localidad.entity';
import { ShippingZonesService } from './shipping-zones.service';
import { ShippingZonesController } from './shipping-zones.controller';
import { ShippingLocalidadesController } from './shipping-localidades.controller';
import { AuthModule } from '../auth/auth.module';

/**
 * Zonas de envío y tarifas (M6) + localidades (pueblos con tarifa propia).
 * El checkout consume `GET /envios/zonas/cotizar` para calcular el costo real;
 * el CRUD queda detrás de AdminGuard.
 */
@Module({
  imports: [TypeOrmModule.forFeature([ShippingZone, ShippingLocalidad]), AuthModule],
  controllers: [ShippingZonesController, ShippingLocalidadesController],
  providers: [ShippingZonesService],
  exports: [ShippingZonesService],
})
export class ShippingModule {}
