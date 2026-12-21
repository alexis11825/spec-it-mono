import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Permission } from '../auth/permission.decorator';
import { AuditService } from '../audit/audit.service';

/**
 * Registro de auditoría filtrable (M8): quién hizo qué y cuándo.
 *
 * Requiere el permiso `auditoria:ver`, de modo que `gestor_tienda` y
 * `solo_lectura` pueden consultar el registro sin ser administradores totales.
 */
@ApiTags('Admin - Auditoría')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/audit')
export class AdminAuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Permission('auditoria', 'ver')
  @ApiOperation({ summary: 'Buscar eventos de auditoría con filtros' })
  @ApiQuery({ name: 'accion', required: false, description: 'Acción exacta (p. ej. login, actualizar_configuracion)' })
  @ApiQuery({ name: 'resultado', required: false, enum: ['exito', 'fallo'] })
  @ApiQuery({ name: 'usuarioId', required: false, description: 'ID del usuario que realizó la acción' })
  @ApiQuery({ name: 'desde', required: false, description: 'Fecha ISO mínima (inclusive)' })
  @ApiQuery({ name: 'hasta', required: false, description: 'Fecha ISO máxima (inclusive)' })
  @ApiQuery({ name: 'limit', required: false, description: 'Máximo de eventos a devolver (default 500, tope 2000)' })
  buscar(
    @Query('accion') accion?: string,
    @Query('resultado') resultado?: 'exito' | 'fallo',
    @Query('usuarioId') usuarioId?: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
    @Query('limit') limit?: string,
  ) {
    const limiteNumerico = limit ? Number(limit) : undefined;
    return this.auditService.buscar({
      accion: accion?.trim() || undefined,
      resultado,
      usuarioId: usuarioId && Number.isFinite(Number(usuarioId)) ? Number(usuarioId) : undefined,
      desde: desde?.trim() || undefined,
      hasta: hasta?.trim() || undefined,
      limit: Number.isFinite(limiteNumerico) ? limiteNumerico : undefined,
    });
  }
}
