import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';

/**
 * Registro básico de eventos del embudo de conversión.
 *
 * Es el único endpoint del gateway deliberadamente sin autenticación: las
 * visitas y los carritos los generan visitantes anónimos. El ThrottlerGuard
 * global sigue aplicando (límite por IP) y el order-service valida el tipo
 * de evento contra una lista blanca.
 */
@ApiTags('Analítica')
@Controller('analytics')
export class AnalyticsProxyController {
  constructor(private readonly proxy: HttpProxyService) {}

  @Post('event')
  @ApiOperation({ summary: 'Registrar un evento del embudo (visit, cart, checkout, purchase)' })
  registrarEvento(@Body() body: Record<string, unknown>) {
    return this.proxy.forward('orders', 'stats/event', 'POST', body);
  }
}