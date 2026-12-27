import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Permission } from '../auth/permission.decorator';

@ApiTags('Contabilidad')
@Controller('contabilidad')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ContabilidadProxyController {
  constructor(private readonly proxy: HttpProxyService) {}

  @Get('resumen')
  @Permission('pedidos', 'ver')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Resumen global de la contabilidad (panel)' })
  resumen() {
    return this.proxy.forward('orders', 'contabilidad/resumen', 'GET');
  }

  @Post('comprobantes/:orderId/:comprobanteId/reintentar')
  @Permission('pedidos', 'editar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reintentar la sincronización de un comprobante contable con Odoo (panel)' })
  reintentarComprobante(@Param('orderId') orderId: string, @Param('comprobanteId') comprobanteId: string) {
    return this.proxy.forward('orders', `orders/${orderId}/comprobantes/${comprobanteId}/reintentar`, 'POST');
  }
}
