import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@project/service-auth';
import { ContabilidadSyncService } from './contabilidad-sync.service';

@ApiTags('Comprobantes Contables')
@Controller('orders/:id/comprobantes')
export class ContabilidadController {
  constructor(private readonly contabilidad: ContabilidadSyncService) {}

  @Get()
  @Roles('admin')
  @ApiOperation({ summary: 'Listar los comprobantes contables de la orden (admin)' })
  listar(@Param('id') id: string) {
    return this.contabilidad.listarPorOrden(+id);
  }

  @Post(':comprobanteId/reintentar')
  @Roles('admin')
  @ApiOperation({ summary: 'Reintentar la sincronización de un comprobante con Odoo (admin)' })
  reintentar(@Param('id') id: string, @Param('comprobanteId') comprobanteId: string) {
    return this.contabilidad.reintentar(+id, +comprobanteId);
  }
}
