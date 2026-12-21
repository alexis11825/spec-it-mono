import { Controller, Get, Patch, Delete, Param, Body, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolInmutableGuard } from './rol-inmutable.guard';
import { ActualizarUsuarioDto, CambiarPasswordDto } from './dto/actualizar-usuario.dto';

@ApiTags('Usuarios')
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener perfil del usuario autenticado' })
  obtenerMe(@Req() req: any) {
    return this.usersService.obtenerPorId(req.user.id);
  }

  @Get(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener usuario por ID' })
  obtenerPorId(@Param('id') id: string, @Req() req: any) {
    this.verificarAcceso(+id, req.user);
    return this.usersService.obtenerPorId(+id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar usuario' })
  @UseGuards(RolInmutableGuard)
  actualizar(
    @Param('id') id: string,
    @Body() dto: ActualizarUsuarioDto,
    @Req() req: any,
  ) {
    this.verificarAcceso(+id, req.user);
    return this.usersService.actualizar(+id, dto as any);
  }

  @Patch(':id/password')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cambiar contraseña' })
  cambiarPassword(
    @Param('id') id: string,
    @Body() dto: CambiarPasswordDto,
    @Req() req: any,
  ) {
    this.verificarAcceso(+id, req.user);
    return this.usersService.cambiarPassword(+id, dto.passwordActual, dto.passwordNueva);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Eliminar cuenta de usuario' })
  eliminarCuenta(@Param('id') id: string, @Req() req: any) {
    this.verificarAcceso(+id, req.user);
    return this.usersService.eliminarCuenta(+id);
  }

  private verificarAcceso(idSolicitado: number, user: { id: number; rol: string }) {
    if (user.rol !== 'admin' && user.id !== idSolicitado) {
      throw new ForbiddenException('No tiene permisos para acceder a este recurso');
    }
  }
}
