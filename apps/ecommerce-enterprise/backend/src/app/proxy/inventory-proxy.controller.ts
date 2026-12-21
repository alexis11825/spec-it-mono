import { Controller, Get, Post, Body, Param, ParseIntPipe, UseGuards, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';
import { Response } from 'express';

@ApiTags('Inventario')
@Controller('inventory')
@UseGuards(JwtAuthGuard, RolesGuard)
export class InventoryProxyController {
  constructor(private readonly proxy: HttpProxyService) {}

  @Get()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar inventario' })
  findAll() {
    return this.proxy.forward('inventory', 'inventory', 'GET');
  }

  @Get('low-stock')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener productos con stock bajo' })
  findLowStock() {
    return this.proxy.forward('inventory', 'inventory/low-stock', 'GET');
  }

  @Get('export/csv')
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Exportar inventario a CSV (solo admin)' })
  async exportarCsv(@Res() res: Response) {
    const csv = await this.proxy.forward('inventory', 'inventory/export/csv', 'GET') as string;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="inventario-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  }

  @Get(':productId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener inventario por productId' })
  findOne(@Param('productId', ParseIntPipe) productId: number) {
    return this.proxy.forward('inventory', `inventory/${productId}`, 'GET');
  }

  @Public()
  @Post('validate-stock')
  @ApiOperation({ summary: 'Validar stock suficiente para items' })
  validateStock(@Body() body: Record<string, unknown>) {
    return this.proxy.forward('inventory', 'inventory/validate-stock', 'POST', body);
  }

  @Post('sync')
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Forzar sincronización de inventario con Odoo (admin)' })
  sincronizar() {
    return this.proxy.forward('inventory', 'inventory/sync', 'POST');
  }

  @Post('retry-odoo')
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reintentar sincronización fallida con Odoo (admin)' })
  reintentarOdoo() {
    return this.proxy.forward('inventory', 'inventory/retry-odoo', 'POST');
  }
}
