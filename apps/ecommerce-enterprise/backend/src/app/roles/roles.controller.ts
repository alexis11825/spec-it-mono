import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Permission } from '../auth/permission.decorator';
import { RolesService } from './roles.service';
import { ActualizarRolDto, CrearRolDto } from './dto/rol.dto';

/**
 * Roles y permisos granulares del panel (M8).
 *
 * Se protege con @Permission (no con @Roles) para que los permisos decidan:
 * solo quien tenga 'usuarios:editar' puede crear o modificar roles, y quien
 * tenga 'usuarios:ver' puede consultarlos.
 */
@ApiTags('Admin - Roles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @Permission('usuarios', 'ver')
  @ApiOperation({ summary: 'Listar roles con sus permisos (solo admin)' })
  listar() {
    return this.roles.listarRoles();
  }

  @Get('permisos')
  @Permission('usuarios', 'ver')
  @ApiOperation({ summary: 'Catálogo de permisos módulo × acción (solo admin)' })
  listarPermisos() {
    return this.roles.listarPermisos();
  }

  @Post()
  @Permission('usuarios', 'editar')
  @ApiOperation({ summary: 'Crear un rol personalizado (solo admin)' })
  crear(@Body() dto: CrearRolDto) {
    return this.roles.crear(dto);
  }

  @Patch(':id')
  @Permission('usuarios', 'editar')
  @ApiOperation({ summary: 'Actualizar un rol personalizado (solo admin)' })
  actualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarRolDto) {
    return this.roles.actualizar(id, dto);
  }

  @Delete(':id')
  @Permission('usuarios', 'editar')
  @ApiOperation({ summary: 'Eliminar un rol personalizado (solo admin)' })
  eliminar(@Param('id', ParseIntPipe) id: number) {
    return this.roles.eliminar(id);
  }
}
