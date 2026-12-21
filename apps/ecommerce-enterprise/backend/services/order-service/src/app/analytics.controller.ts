import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import { CrearSnapshotDto } from './dto/crear-snapshot.dto';

@ApiTags('Analítica')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('comparison')
  @ApiOperation({ summary: 'Comparativas de ventas: actual vs período anterior vs año anterior' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días de la ventana (default 30)' })
  comparativas(@Query('days') days?: string) {
    return this.analytics.obtenerComparativas(days ? +days : 30);
  }

  @Get('customers')
  @ApiOperation({ summary: 'Retención y recompra de clientes, cohortes y clientes en riesgo' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días de la ventana (default 90)' })
  clientes(@Query('days') days?: string) {
    return this.analytics.obtenerClientes(days ? +days : 90);
  }

  @Get('coupons')
  @ApiOperation({ summary: 'Uso de cupones, descuentos y ticket con/sin cupón' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días de la ventana (default 90)' })
  cupones(@Query('days') days?: string) {
    return this.analytics.obtenerCupones(days ? +days : 90);
  }

  @Get('payments')
  @ApiOperation({ summary: 'Pagos por método y estado, reembolsos y QR estático' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días de la ventana (default 30)' })
  pagos(@Query('days') days?: string) {
    return this.analytics.obtenerPagos(days ? +days : 30);
  }

  @Get('stock')
  @ApiOperation({ summary: 'Rotación, cobertura de stock, valor y margen por producto' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días de ventas para rotación (default 30)' })
  stock(@Query('days') days?: string) {
    return this.analytics.obtenerStock(days ? +days : 30);
  }

  @Get('insights')
  @ApiOperation({ summary: 'Insights automáticos derivados de las ventanas analizadas' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días de la ventana (default 30)' })
  insights(@Query('days') days?: string) {
    return this.analytics.obtenerInsights(days ? +days : 30);
  }

  @Get('suppliers')
  @ApiOperation({ summary: 'Ventas, coste y margen agrupados por proveedor del producto' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días de la ventana (default 30)' })
  proveedores(@Query('days') days?: string) {
    return this.analytics.obtenerProveedores(days ? +days : 30);
  }

  @Get('supplier-purchases')
  @ApiOperation({ summary: 'Compras reales por proveedor desde Odoo (purchase.order)' })
  @ApiQuery({ name: 'days', required: false, type: Number, description: 'Días de la ventana (default 90)' })
  comprasProveedores(@Query('days') days?: string) {
    return this.analytics.obtenerComprasProveedores(days ? +days : 90);
  }

  @Post('snapshots')
  @ApiOperation({ summary: 'Guardar una foto de KPIs del período actual' })
  crearSnapshot(@Body() dto: CrearSnapshotDto) {
    return this.analytics.crearSnapshot(dto.etiqueta, dto.dias);
  }

  @Get('snapshots')
  @ApiOperation({ summary: 'Listar los snapshots guardados' })
  listarSnapshots() {
    return this.analytics.listarSnapshots();
  }

  @Get('snapshots/:id')
  @ApiOperation({ summary: 'Obtener un snapshot por id' })
  obtenerSnapshot(@Param('id') id: string) {
    return this.analytics.obtenerSnapshot(+id);
  }

  @Delete('snapshots/:id')
  @ApiOperation({ summary: 'Eliminar un snapshot' })
  eliminarSnapshot(@Param('id') id: string) {
    return this.analytics.eliminarSnapshot(+id);
  }
}
