import { Controller, Get, Post, Delete, Param, Query, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';

@ApiTags('Tasas de Cambio')
@Controller('exchange-rates')
export class ExchangeRateProxyController {
  constructor(private readonly proxy: HttpProxyService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Obtener todas las tasas de conversión' })
  obtenerTodas() {
    return this.proxy.forward('products', 'exchange-rates', 'GET');
  }

  @Get('convert')
  @Public()
  @ApiOperation({ summary: 'Convertir un monto entre monedas' })
  convertir(
    @Query('amount') amount: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.proxy.forward('products', `exchange-rates/convert?amount=${amount}&from=${from}&to=${to}`, 'GET');
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar o crear una tasa de conversión (solo admin)' })
  actualizarTasa(@Body() body: Record<string, unknown>) {
    return this.proxy.forward('products', 'exchange-rates', 'POST', body);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Eliminar una tasa de conversión (solo admin)' })
  eliminarTasa(@Param('id') id: string) {
    return this.proxy.forward('products', `exchange-rates/${id}`, 'DELETE');
  }
}
