import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@project/service-auth';
import { ContabilidadSyncService } from './contabilidad-sync.service';

@ApiTags('Comprobantes Contables')
@Controller('contabilidad')
export class ContabilidadResumenController {
  constructor(private readonly contabilidad: ContabilidadSyncService) {}

  @Get('resumen')
  @Roles('admin')
  @ApiOperation({ summary: 'Resumen global de la contabilidad (cobertura, estados y atascados)' })
  resumen() {
    return this.contabilidad.resumen();
  }
}
