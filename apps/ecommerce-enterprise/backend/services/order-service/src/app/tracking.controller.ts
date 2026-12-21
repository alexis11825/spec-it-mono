import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { OrderService } from './order.service';

/**
 * Seguimiento público del envío.
 *
 * Se consulta con el número de guía (no con el id de la orden) y no lleva
 * autenticación: el cliente recibe el enlace por email y lo abre sin sesión.
 * La respuesta sólo expone estado y fechas.
 */
@ApiTags('Seguimiento')
@Controller('orders')
export class TrackingController {
  constructor(private readonly orderService: OrderService) {}

  @Get('tracking/:code')
  @ApiOperation({ summary: 'Consultar el seguimiento público de un envío por número de guía' })
  seguimiento(@Param('code') code: string) {
    return this.orderService.obtenerSeguimientoPublico(code);
  }
}
