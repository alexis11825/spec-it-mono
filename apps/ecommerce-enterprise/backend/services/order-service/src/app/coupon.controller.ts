import { Controller, Get, Post, Body, Param, Patch, Delete, Query, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNumber, IsOptional, IsBoolean, Min, Max, IsDateString } from 'class-validator';
import { Public, Roles } from '@project/service-auth';
import { CouponService } from './coupon.service';

interface AuthenticatedRequest extends Request {
  user?: { id: number; email?: string; rol?: string };
}

export class ValidarCuponDto {
  @ApiProperty({ description: 'Código del cupón', example: 'BIENVENIDO10' })
  @IsString()
  code!: string;

  @ApiPropertyOptional({ description: 'Monto de la orden para validar monto mínimo', example: 100 })
  @IsOptional()
  @IsNumber()
  orderAmount?: number;
}

export class CrearCuponDto {
  @ApiProperty({ description: 'Código del cupón', example: 'VERANO25' })
  @IsString()
  code!: string;

  @ApiProperty({ description: 'Porcentaje de descuento (0-100)', example: 25 })
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent!: number;

  @ApiPropertyOptional({ description: 'Descripción del cupón' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Límite de usos (null = ilimitado)' })
  @IsOptional()
  @IsNumber()
  usageLimit?: number;

  @ApiPropertyOptional({ description: 'Fecha de inicio de validez' })
  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @ApiPropertyOptional({ description: 'Fecha de expiración' })
  @IsOptional()
  @IsDateString()
  validUntil?: string;

  @ApiPropertyOptional({ description: 'Monto mínimo de la orden' })
  @IsOptional()
  @IsNumber()
  minOrderAmount?: number;

  @ApiPropertyOptional({ description: '¿Incluye envío gratis?' })
  @IsOptional()
  @IsBoolean()
  freeShipping?: boolean;

  @ApiPropertyOptional({ description: 'Límite de usos por usuario (default: 1)', example: 1 })
  @IsOptional()
  @IsNumber()
  perUserLimit?: number;
}

@ApiTags('Cupones')
@Controller('coupons')
export class CouponController {
  constructor(private readonly couponService: CouponService) {}

  @Get()
  @Roles('admin')
  @ApiOperation({ summary: 'Listar todos los cupones' })
  obtenerTodos() {
    return this.couponService.obtenerTodos();
  }

  @Public()
  @Get('validate')
  @ApiOperation({ summary: 'Validar un cupón por código' })
  validar(@Query('code') code: string, @Query('orderAmount') orderAmount?: string, @Query('userId') userId?: string) {
    return this.couponService.validarCupon(code, orderAmount ? Number(orderAmount) : 0, userId ? Number(userId) : undefined);
  }

  @Get(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Obtener cupón por ID' })
  obtenerPorId(@Param('id') id: string) {
    return this.couponService.obtenerPorId(+id);
  }

  @Post()
  @Roles('admin')
  @ApiOperation({ summary: 'Crear nuevo cupón' })
  crear(@Body() dto: CrearCuponDto) {
    return this.couponService.crear({
      code: dto.code,
      discountPercent: dto.discountPercent,
      description: dto.description,
      usageLimit: dto.usageLimit,
      validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
      validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
      minOrderAmount: dto.minOrderAmount,
      freeShipping: dto.freeShipping,
      perUserLimit: dto.perUserLimit,
    });
  }

  @Post('apply')
  @ApiOperation({ summary: 'Aplicar un cupón (incrementa contador de usos)' })
  async aplicar(@Body() dto: ValidarCuponDto, @Req() req: AuthenticatedRequest) {
    const userId = req.user?.id;
    const validado = await this.couponService.validarCupon(dto.code, dto.orderAmount ?? 0, userId);
    await this.couponService.aplicarCupon(dto.code);
    return { ...validado, applied: true };
  }

  @Patch(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Actualizar cupón' })
  actualizar(@Param('id') id: string, @Body() dto: Partial<CrearCuponDto>) {
    return this.couponService.actualizar(+id, dto as any);
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Eliminar cupón' })
  eliminar(@Param('id') id: string) {
    return this.couponService.eliminar(+id);
  }
}
