import { Controller, Get, Post, Body, Param, ParseIntPipe, Query, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiProperty } from '@nestjs/swagger';
import { IsArray, IsNumber, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { Public } from '@project/service-auth';
import { Response } from 'express';
import { InventorySyncService } from './inventory-sync.service';
import { InventoryResponseDto } from './dto/inventory-response.dto';

export class ValidateStockItemDto {
  @ApiProperty({ description: 'ID del producto', example: 1 })
  @IsNumber()
  productId!: number;

  @ApiProperty({ description: 'Cantidad solicitada', example: 2 })
  @IsNumber()
  quantity!: number;
}

export class ValidateStockDto {
  @ApiProperty({ description: 'Items a validar', type: [ValidateStockItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ValidateStockItemDto)
  items!: ValidateStockItemDto[];
}

@ApiTags('Inventario')
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventorySyncService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Listar todo el inventario' })
  async findAll(): Promise<InventoryResponseDto[]> {
    return this.inventoryService.findAll();
  }

  @Public()
  @Get('export/csv')
  @ApiOperation({ summary: 'Exportar inventario a CSV' })
  async exportarCsv(@Res() res: Response) {
    const csv = await this.inventoryService.exportarCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="inventario-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  }

  @Public()
  @Get('low-stock')
  @ApiOperation({ summary: 'Obtener productos con stock bajo (stockDisponible < stockMinimo)' })
  async lowStock(): Promise<{ productId: number; nombre: string; stockDisponible: number; stockMinimo: number }[]> {
    return this.inventoryService.findLowStock();
  }

  @Public()
  @Get(':productId')
  @ApiOperation({ summary: 'Obtener inventario por productId' })
  async findOne(
    @Param('productId', ParseIntPipe) productId: number,
  ): Promise<InventoryResponseDto | null> {
    return this.inventoryService.findByProductId(productId);
  }

  @Public()
  @Post('validate-stock')
  @ApiOperation({ summary: 'Validar si hay stock suficiente para una lista de items' })
  async validateStock(@Body() dto: ValidateStockDto): Promise<{ valid: boolean; items: { productId: number; requested: number; available: number; sufficient: boolean }[] }> {
    return this.inventoryService.validateStock(dto.items);
  }

  @Post('sync')
  @ApiOperation({ summary: 'Forzar sincronización manual de inventario con Odoo' })
  async forzarSincronizacion(): Promise<{ message: string; timestamp: string }> {
    await this.inventoryService.syncWithOdoo();
    return { message: 'Sincronización con Odoo ejecutada', timestamp: new Date().toISOString() };
  }

  @Post('retry-odoo')
  @ApiOperation({ summary: 'Procesar reintentos pendientes de deducción en Odoo' })
  async procesarReintentos(): Promise<{ message: string; timestamp: string }> {
    await this.inventoryService.procesarReintentosOdoo();
    return { message: 'Reintentos Odoo procesados', timestamp: new Date().toISOString() };
  }

}
