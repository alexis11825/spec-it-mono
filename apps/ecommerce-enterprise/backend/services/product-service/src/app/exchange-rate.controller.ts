import { Controller, Get, Post, Delete, Param, Body, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { Public, Roles } from '@project/service-auth';
import { ExchangeRateService } from './exchange-rate.service';
import { CurrencyType } from './currency.types';
import { IsString, IsNumber, Min, IsIn, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ActualizarTasaDto {
  @ApiProperty({ description: 'Moneda origen', example: 'CUP' })
  @IsString()
  @IsIn(['CUP', 'MLC', 'USD'])
  from!: string;

  @ApiProperty({ description: 'Moneda destino', example: 'USD' })
  @IsString()
  @IsIn(['CUP', 'MLC', 'USD'])
  to!: string;

  @ApiProperty({ description: 'Tasa de conversión', example: 120 })
  @IsNumber()
  @Min(0.00000001)
  rate!: number;
}

@ApiTags('Exchange Rates')
@Controller('exchange-rates')
export class ExchangeRateController {
  constructor(private readonly service: ExchangeRateService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Obtener todas las tasas de conversión' })
  async obtenerTodas() {
    return this.service.obtenerTodas();
  }

  @Public()
  @Get('convert')
  @ApiOperation({ summary: 'Convertir un monto entre monedas' })
  @ApiQuery({ name: 'amount', type: Number })
  @ApiQuery({ name: 'from', enum: ['CUP', 'MLC', 'USD'] })
  @ApiQuery({ name: 'to', enum: ['CUP', 'MLC', 'USD'] })
  async convertir(
    @Query('amount') amount: number,
    @Query('from') from: CurrencyType,
    @Query('to') to: CurrencyType,
  ) {
    const result = await this.service.convertir(Number(amount), from, to);
    return { amount: Number(amount), from, to, result };
  }

  @Post()
  @Roles('admin')
  @ApiOperation({ summary: 'Actualizar o crear una tasa de conversión (solo admin)' })
  async actualizarTasa(@Body() dto: ActualizarTasaDto) {
    return this.service.actualizarTasa(
      dto.from as CurrencyType,
      dto.to as CurrencyType,
      dto.rate,
    );
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminar una tasa de conversión (solo admin)' })
  async eliminar(@Param('id') id: string) {
    return this.service.eliminar(+id);
  }
}
