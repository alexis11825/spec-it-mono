import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

/**
 * Lectura de la pestaña Análisis del panel (comparativas, clientes, cupones,
 * pagos, stock y snapshots). Se protege con roles porque expone datos de
 * clientes (nombres, emails); no se mezcla con el POST público
 * `analytics/event` del embudo de conversión, que vive en su propio
 * controlador sin autenticación.
 */
@ApiTags('Analítica')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('analytics')
export class AnalyticsAdminController {
  constructor(private readonly proxy: HttpProxyService) {}

  @Get('comparison')
  @Roles('admin', 'gestor_tienda', 'solo_lectura')
  @ApiOperation({ summary: 'Comparativas de ventas (actual vs anterior vs año anterior)' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  comparativas(@Query('days') days?: string) {
    const path = days ? `analytics/comparison?days=${days}` : 'analytics/comparison';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('customers')
  @Roles('admin', 'gestor_tienda', 'solo_lectura')
  @ApiOperation({ summary: 'Retención, cohortes y clientes en riesgo' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  clientes(@Query('days') days?: string) {
    const path = days ? `analytics/customers?days=${days}` : 'analytics/customers';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('coupons')
  @Roles('admin', 'gestor_tienda', 'solo_lectura')
  @ApiOperation({ summary: 'Uso de cupones y descuentos' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  cupones(@Query('days') days?: string) {
    const path = days ? `analytics/coupons?days=${days}` : 'analytics/coupons';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('payments')
  @Roles('admin', 'gestor_tienda', 'solo_lectura')
  @ApiOperation({ summary: 'Pagos por método y estado, reembolsos y QR estático' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  pagos(@Query('days') days?: string) {
    const path = days ? `analytics/payments?days=${days}` : 'analytics/payments';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('stock')
  @Roles('admin', 'gestor_tienda', 'solo_lectura')
  @ApiOperation({ summary: 'Rotación, cobertura de stock y margen por producto' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  stock(@Query('days') days?: string) {
    const path = days ? `analytics/stock?days=${days}` : 'analytics/stock';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('insights')
  @Roles('admin', 'gestor_tienda', 'solo_lectura')
  @ApiOperation({ summary: 'Insights automáticos del período' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  insights(@Query('days') days?: string) {
    const path = days ? `analytics/insights?days=${days}` : 'analytics/insights';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('suppliers')
  @Roles('admin', 'gestor_tienda', 'solo_lectura')
  @ApiOperation({ summary: 'Ventas y margen por proveedor del producto' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  proveedores(@Query('days') days?: string) {
    const path = days ? `analytics/suppliers?days=${days}` : 'analytics/suppliers';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get('supplier-purchases')
  @Roles('admin', 'gestor_tienda', 'solo_lectura')
  @ApiOperation({ summary: 'Compras reales por proveedor desde Odoo' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  comprasProveedores(@Query('days') days?: string) {
    const path = days ? `analytics/supplier-purchases?days=${days}` : 'analytics/supplier-purchases';
    return this.proxy.forward('orders', path, 'GET');
  }

  @Post('snapshots')
  @Roles('admin', 'gestor_tienda')
  @ApiOperation({ summary: 'Guardar una foto de KPIs del período' })
  crearSnapshot(@Body() body: Record<string, unknown>) {
    return this.proxy.forward('orders', 'analytics/snapshots', 'POST', body);
  }

  @Get('snapshots')
  @Roles('admin', 'gestor_tienda', 'solo_lectura')
  @ApiOperation({ summary: 'Listar snapshots guardados' })
  listarSnapshots() {
    return this.proxy.forward('orders', 'analytics/snapshots', 'GET');
  }

  @Get('snapshots/:id')
  @Roles('admin', 'gestor_tienda', 'solo_lectura')
  @ApiOperation({ summary: 'Obtener un snapshot por id' })
  obtenerSnapshot(@Param('id') id: string) {
    return this.proxy.forward('orders', `analytics/snapshots/${id}`, 'GET');
  }

  @Delete('snapshots/:id')
  @Roles('admin', 'gestor_tienda')
  @ApiOperation({ summary: 'Eliminar un snapshot' })
  eliminarSnapshot(@Param('id') id: string) {
    return this.proxy.forward('orders', `analytics/snapshots/${id}`, 'DELETE');
  }
}
