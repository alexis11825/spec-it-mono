import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { StatsService } from './stats.service';
import { RegistrarEventoFunnelDto } from './dto/registrar-evento-funnel.dto';

@ApiTags('Estadísticas')
@Controller('stats')
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get('revenue')
  @ApiOperation({ summary: 'Obtener ingresos y conteo de órdenes por día' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días hacia atrás (default 7)' })
  obtenerIngresos(@Query('days') days?: string) {
    return this.statsService.obtenerIngresos(days ? +days : 7);
  }

  @Get('orders-by-status')
  @ApiOperation({ summary: 'Obtener conteo de órdenes agrupadas por estado' })
  obtenerOrdenesPorEstado() {
    return this.statsService.obtenerOrdenesPorEstado();
  }

  @Get('top-products')
  @ApiOperation({ summary: 'Obtener top productos más vendidos' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Cantidad de productos (default 5)' })
  obtenerTopProductos(@Query('limit') limit?: string) {
    return this.statsService.obtenerTopProductos(limit ? +limit : 5);
  }

  @Get('ticket-average')
  @ApiOperation({ summary: 'Obtener ticket promedio por día' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días hacia atrás (default 7)' })
  obtenerTicketPromedio(@Query('days') days?: string) {
    return this.statsService.obtenerTicketPromedio(days ? +days : 7);
  }

  @Get('sales-by-locality')
  @ApiOperation({ summary: 'Obtener ventas por localidad' })
  obtenerVentasPorLocalidad() {
    return this.statsService.obtenerVentasPorLocalidad();
  }

  @Get('revenue-monthly')
  @ApiOperation({ summary: 'Obtener ingresos y conteo de órdenes por mes (últimos N meses)' })
  @ApiQuery({ name: 'months', required: false, type: Number, description: 'Meses hacia atrás (default 12)' })
  obtenerIngresosMensuales(@Query('months') months?: string) {
    return this.statsService.obtenerIngresosMensuales(months ? +months : 12);
  }

  @Get('summary')
  @ApiOperation({ summary: 'Obtener tarjetas de KPI del dashboard (hoy, mes, mes anterior)' })
  obtenerResumenKpis() {
    return this.statsService.obtenerResumenKpis();
  }

  @Get('funnel')
  @ApiOperation({ summary: 'Obtener embudo de conversión del período' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días hacia atrás (default 30)' })
  obtenerEmbudo(@Query('days') days?: string) {
    return this.statsService.obtenerEmbudo(days ? +days : 30);
  }

  @Post('event')
  @ApiOperation({ summary: 'Registrar un evento del embudo de conversión' })
  registrarEvento(@Body() dto: RegistrarEventoFunnelDto) {
    return this.statsService.registrarEvento(dto);
  }

  @Get('top-categories')
  @ApiOperation({ summary: 'Obtener top categorías más vendidas' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Cantidad de categorías (default 10)' })
  obtenerTopCategorias(@Query('limit') limit?: string) {
    return this.statsService.obtenerTopCategorias(limit ? +limit : 10);
  }

  @Get('sales-by-payment-method')
  @ApiOperation({ summary: 'Obtener ventas por método de pago' })
  obtenerVentasPorMetodoPago() {
    return this.statsService.obtenerVentasPorMetodoPago();
  }

  @Get('shipping')
  @ApiOperation({ summary: 'Obtener métricas de envío y entrega del período' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días hacia atrás (default 30)' })
  obtenerMetricasEnvio(@Query('days') days?: string) {
    return this.statsService.obtenerMetricasEnvio(days ? +days : 30);
  }
}
