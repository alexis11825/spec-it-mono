import { Controller, Get, Param, Post, Body, Patch, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Puntos de Recogida')
@Controller('pickup-locations')
export class PickupLocationProxyController {
  constructor(private readonly proxy: HttpProxyService) {}

  @Get()
  @ApiOperation({ summary: 'Listar puntos de recogida activos' })
  listar() {
    return this.proxy.forward('orders', 'pickup-locations', 'GET');
  }

  @Get('all')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar todos los puntos de recogida (admin)' })
  listarTodos() {
    return this.proxy.forward('orders', 'pickup-locations/all', 'GET');
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener punto de recogida por ID' })
  obtener(@Param('id') id: string) {
    return this.proxy.forward('orders', `pickup-locations/${id}`, 'GET');
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Crear punto de recogida (solo admin)' })
  crear(@Body() body: Record<string, unknown>) {
    return this.proxy.forward('orders', 'pickup-locations', 'POST', body);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar punto de recogida (solo admin)' })
  actualizar(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.proxy.forward('orders', `pickup-locations/${id}`, 'PATCH', body);
  }
}
