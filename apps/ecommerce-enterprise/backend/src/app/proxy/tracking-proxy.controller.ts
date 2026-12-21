import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';

/**
 * Proxy público del seguimiento de envíos.
 *
 * A diferencia del resto de controladores del proxy, este NO lleva guards:
 * el cliente abre el enlace del email sin sesión. El número de guía se valida
 * antes de reenviar para que no pueda usarse como ruta arbitraria.
 */
@ApiTags('Seguimiento')
@Controller('tracking')
export class TrackingProxyController {
  private static readonly FORMATO_GUIA = /^[A-Za-z0-9][A-Za-z0-9-]{3,99}$/;

  constructor(private readonly proxy: HttpProxyService) {}

  @Get(':code')
  @ApiOperation({ summary: 'Consultar el seguimiento público de un envío por número de guía' })
  seguimiento(@Param('code') code: string) {
    if (!TrackingProxyController.FORMATO_GUIA.test(code)) {
      throw new NotFoundException('Número de guía no encontrado');
    }
    return this.proxy.forward(
      'orders',
      `orders/tracking/${encodeURIComponent(code)}`,
      'GET',
    );
  }
}
