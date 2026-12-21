import { IsOptional, IsString, IsNumber, Min, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class EnviarOrdenDto {
  @ApiPropertyOptional({ description: 'Número de tracking asignado por la mensajería', example: 'CUP-1234567' })
  @IsOptional()
  @IsString({ message: 'El número de tracking debe ser texto' })
  @MaxLength(100, { message: 'El número de tracking no puede exceder 100 caracteres' })
  trackingNumber?: string;

  @ApiPropertyOptional({ description: 'Mensajería / transportista', example: 'Correos de Cuba' })
  @IsOptional()
  @IsString({ message: 'La mensajería debe ser texto' })
  @MaxLength(100, { message: 'La mensajería no puede exceder 100 caracteres' })
  carrier?: string;

  @ApiPropertyOptional({ description: 'URL pública para rastrear el envío', example: 'https://rastreo.mensajeria.cu/guia/CUP-1234567' })
  @IsOptional()
  @IsString({ message: 'La URL de rastreo debe ser texto' })
  @MaxLength(500, { message: 'La URL de rastreo no puede exceder 500 caracteres' })
  trackingUrl?: string;

  @ApiPropertyOptional({ description: 'Costo de envío aplicado', example: 50 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El costo de envío debe ser un número con hasta 2 decimales' })
  @Min(0, { message: 'El costo de envío no puede ser negativo' })
  shippingCost?: number;
}
