import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

@ApiTags('Estadísticas')
@Controller('stats')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class StatsProxyController {
  constructor(private readonly proxy: HttpProxyService) {}

  @Get('revenue')
  @ApiOperation({ summary: 'Obtener ingresos y conteo de órdenes por día' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  obtenerIngresos(@Query('days') days?: string) {
    const path = days ? `stats/revenue?days=${days}` : 'stats/revenue';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('revenue-monthly')
  @ApiOperation({ summary: 'Obtener ingresos y conteo de órdenes por mes (últimos N meses)' })
  @ApiQuery({ name: 'months', required: false, type: Number })
  obtenerIngresosMensuales(@Query('months') months?: string) {
    const path = months ? `stats/revenue-monthly?months=${months}` : 'stats/revenue-monthly';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('summary')
  @ApiOperation({ summary: 'Obtener tarjetas de KPI del dashboard (hoy, mes, mes anterior)' })
  obtenerResumenKpis() {
    return this.proxy.forward('orders', 'stats/summary', 'GET');
  }

  @Get('funnel')
  @ApiOperation({ summary: 'Obtener embudo de conversión del período' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  obtenerEmbudo(@Query('days') days?: string) {
    const path = days ? `stats/funnel?days=${days}` : 'stats/funnel';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('orders-by-status')
  @ApiOperation({ summary: 'Obtener conteo de órdenes agrupadas por estado' })
  obtenerOrdenesPorEstado() {
    return this.proxy.forward('orders', 'stats/orders-by-status', 'GET');
  }

  @Get('top-products')
  @ApiOperation({ summary: 'Obtener top productos más vendidos' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  obtenerTopProductos(@Query('limit') limit?: string) {
    const path = limit ? `stats/top-products?limit=${limit}` : 'stats/top-products';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('top-categories')
  @ApiOperation({ summary: 'Obtener top categorías más vendidas' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  obtenerTopCategorias(@Query('limit') limit?: string) {
    const path = limit ? `stats/top-categories?limit=${limit}` : 'stats/top-categories';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('ticket-average')
  @ApiOperation({ summary: 'Obtener ticket promedio por día' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  obtenerTicketPromedio(@Query('days') days?: string) {
    const path = days ? `stats/ticket-average?days=${days}` : 'stats/ticket-average';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('sales-by-locality')
  @ApiOperation({ summary: 'Obtener ventas por localidad' })
  obtenerVentasPorLocalidad() {
    return this.proxy.forward('orders', 'stats/sales-by-locality', 'GET');
  }

  @Get('sales-by-payment-method')
  @ApiOperation({ summary: 'Obtener ventas por método de pago' })
  obtenerVentasPorMetodoPago() {
    return this.proxy.forward('orders', 'stats/sales-by-payment-method', 'GET');
  }

  @Get('shipping')
  @ApiOperation({ summary: 'Obtener métricas de envío y entrega del período' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  obtenerMetricasEnvio(@Query('days') days?: string) {
    const path = days ? `stats/shipping?days=${days}` : 'stats/shipping';
    return this.proxy.forward('orders', path, 'GET');
  }
}
