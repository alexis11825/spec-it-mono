import { IsString, IsNumber, IsOptional, Min, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CurrencyType } from '../currency.types';

export class CrearProductoDto {
  @ApiProperty({ description: 'Nombre del producto', example: 'Café Cubano' })
  @IsString({ message: 'El nombre debe ser texto' })
  nombre!: string;

  @ApiProperty({ description: 'Descripción del producto', example: 'Café de alta calidad' })
  @IsString({ message: 'La descripción debe ser texto' })
  descripcion!: string;

  @ApiProperty({ description: 'Precio del producto', example: 12.50 })
  @IsNumber({}, { message: 'El precio debe ser un número' })
  @Min(0, { message: 'El precio no puede ser negativo' })
  precio!: number;

  @ApiPropertyOptional({ description: 'Moneda del precio', example: 'CUP', enum: ['CUP', 'MLC', 'USD'] })
  @IsOptional()
  @IsString({ message: 'La moneda debe ser texto' })
  @IsIn(['CUP', 'MLC', 'USD'], { message: 'Moneda no válida. Use CUP, MLC o USD' })
  currency?: string;

  @ApiProperty({ description: 'Stock disponible', example: 100 })
  @IsNumber({}, { message: 'El stock debe ser un número' })
  @Min(0, { message: 'El stock no puede ser negativo' })
  stock!: number;

  @ApiPropertyOptional({ description: 'URL de la imagen del producto' })
  @IsOptional()
  @IsString({ message: 'La imagen debe ser texto' })
  imagen?: string;

  @ApiPropertyOptional({ description: 'Especificaciones del producto', example: { Peso: '1kg', Color: 'Negro' } })
  @IsOptional()
  especificaciones?: Record<string, string>;

  @ApiPropertyOptional({ description: 'URLs de imágenes adicionales' })
  @IsOptional()
  imagenes?: string[];

  @ApiPropertyOptional({ description: 'Categoría del producto', example: 'alimentos' })
  @IsOptional()
  @IsString({ message: 'La categoría debe ser texto' })
  categoria?: string;

  @ApiPropertyOptional({ description: 'Etiqueta del producto', enum: ['oferta', 'nuevo', 'popular'] })
  @IsOptional()
  @IsString({ message: 'La etiqueta debe ser texto' })
  @IsIn(['oferta', 'nuevo', 'popular'], { message: 'Etiqueta no válida. Use oferta, nuevo o popular' })
  etiqueta?: string;
}
