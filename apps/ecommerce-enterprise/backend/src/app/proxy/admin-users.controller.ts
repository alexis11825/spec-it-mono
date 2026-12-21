import { Controller, Get, Post, Patch, Query, Param, Body, Req, Res, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Permission } from '../auth/permission.decorator';
import { AuthService } from '../auth/auth.service';
import { UsersService } from '../users/users.service';
import {
  CambiarRolUsuarioDto,
  ActualizarActivoDto,
  SegmentoCrmDto,
  RecalcularSegmentoDto,
  InvitarUsuarioDto,
} from '../users/dto/actualizar-usuario.dto';
import { Request, Response } from 'express';

/**
 * Gestión de usuarios del panel (M8).
 *
 * Se protege con permisos granulares en lugar de `@Roles('admin')`: así
 * `gestor_tienda` puede consultar (usuarios:ver) sin poder invitar ni cambiar
 * roles, y `solo_lectura` solo mira. La gestión de accesos requiere
 * usuarios:editar y las invitaciones usuarios:crear.
 */
@ApiTags('Admin - Usuarios')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/users')
export class AdminUsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly authService: AuthService,
  ) {}

  @Get('count')
  @Permission('usuarios', 'ver')
  @ApiOperation({ summary: 'Obtener cantidad total de usuarios' })
  contar() {
    return this.usersService.count();
  }

  @Get('kpi')
  @Permission('usuarios', 'ver')
  @ApiOperation({ summary: 'Obtener KPIs de clientes (total, altas del mes y del mes anterior)' })
  clienteKpis() {
    return this.usersService.obtenerKpiClientes();
  }

  @Get('export')
  @Permission('usuarios', 'exportar')
  @ApiOperation({ summary: 'Exportar clientes a CSV' })
  async exportarCsv(@Res() res: Response) {
    const csv = await this.usersService.exportarCsvClientes();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="clientes-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  }

  // ─── CRM: Segmentación y Notas ────────────────────────────────

  /** Lista clientes con paginación, filtros por segmento y búsqueda. */
  @Get('clientes')
  @Permission('usuarios', 'ver')
  @ApiOperation({ summary: 'Listar clientes con paginación y filtros' })
  listarClientes(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('segmento') segmento?: string,
    @Query('busqueda') busqueda?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'ASC' | 'DESC',
  ) {
    const params: any = { page: page ? +page : 1, limit: limit ? +limit : 20, segmento, busqueda, sortBy: sortBy || 'createdAt', sortOrder: sortOrder || 'DESC' };
    return this.usersService.listarClientesPaginados(params);
  }

  /** Actualiza el segmento manualmente de un cliente. */
  @Patch(':id/segmento')
  @Permission('usuarios', 'editar')
  @ApiOperation({ summary: 'Actualizar segmento de un cliente' })
  actualizarSegmento(@Param('id') id: string, @Body() dto: SegmentoCrmDto) {
    return this.usersService.actualizarSegmento(+id, dto.segmento);
  }

  /** Recalcula todos los segmentos de clientes. */
  @Post('recalcular-segmento')
  @Permission('usuarios', 'editar')
  @ApiOperation({ summary: 'Recalcular segmentos de todos los clientes' })
  recalcularSegmentos(@Body() dto: RecalcularSegmentoDto) {
    // El gateway no aplica ValidationPipe global: se valida el tipo aquí y
    // el servicio usa 365 por defecto si no llega un número válido.
    const dias = typeof dto?.fechaInactividadDays === 'number' ? dto.fechaInactividadDays : undefined;
    return this.usersService.recalcularTodosSegmentos(dias);
  }

  /** Exporta clientes a CSV con columnas CRM (segmento, notas). */
  @Get('export/crm')
  @Permission('usuarios', 'exportar')
  @ApiOperation({ summary: 'Exportar clientes a CSV con columnas CRM' })
  async exportarCsvClientesCrm(@Res() res: Response) {
    const csv = await this.usersService.exportarCsvClientesCrm();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="clientes-crm-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  }

  // ─── Gestión de usuarios del panel ────────────────────────────

  @Get()
  @Permission('usuarios', 'ver')
  @ApiOperation({ summary: 'Listar todos los usuarios' })
  listar() {
    return this.usersService.findAll();
  }

  /** Invita a un usuario al panel: recibe email con enlace para definir su contraseña. */
  @Post('invitar')
  @Permission('usuarios', 'crear')
  @ApiOperation({ summary: 'Invitar a un usuario al panel de administración' })
  invitar(@Body() dto: InvitarUsuarioDto) {
    return this.authService.invitarUsuarioPanel(dto);
  }

  /** Reenvía la invitación a un usuario que aún no ha definido su contraseña. */
  @Post(':id/reinvitar')
  @Permission('usuarios', 'crear')
  @ApiOperation({ summary: 'Reenviar la invitación al panel' })
  reinvitar(@Param('id') id: string) {
    return this.authService.reenviarInvitacion(+id);
  }

  @Patch(':id/rol')
  @Permission('usuarios', 'editar')
  @ApiOperation({ summary: 'Cambiar el rol de un usuario' })
  cambiarRol(@Param('id') id: string, @Body() dto: CambiarRolUsuarioDto) {
    return this.usersService.actualizarRol(+id, dto.rol);
  }

  @Patch(':id/activo')
  @Permission('usuarios', 'editar')
  @ApiOperation({ summary: 'Activar o desactivar un usuario' })
  cambiarActivo(@Param('id') id: string, @Body() dto: ActualizarActivoDto, @Req() req: Request) {
    if (+id === (req.user as { id: number }).id && dto.activo === false) {
      throw new BadRequestException('No puedes desactivar tu propia cuenta');
    }
    return this.usersService.actualizarActivo(+id, dto.activo);
  }
}
