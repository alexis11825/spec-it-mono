import { IsString, IsNumber, IsOptional, Min, IsIn, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ActualizarProductoDto {
  @ApiPropertyOptional({ description: 'Nombre del producto', example: 'Café Cubano' })
  @IsOptional()
  @IsString({ message: 'El nombre debe ser texto' })
  nombre?: string;

  @ApiPropertyOptional({ description: 'Descripción del producto' })
  @IsOptional()
  @IsString({ message: 'La descripción debe ser texto' })
  descripcion?: string;

  @ApiPropertyOptional({ description: 'Precio del producto', example: 12.50 })
  @IsOptional()
  @IsNumber({}, { message: 'El precio debe ser un número' })
  @Min(0, { message: 'El precio no puede ser negativo' })
  precio?: number;

  @ApiPropertyOptional({ description: 'Moneda del precio', enum: ['CUP', 'MLC', 'USD'] })
  @IsOptional()
  @IsString({ message: 'La moneda debe ser texto' })
  @IsIn(['CUP', 'MLC', 'USD'], { message: 'Moneda no válida. Use CUP, MLC o USD' })
  currency?: string;

  @ApiPropertyOptional({ description: 'Stock disponible', example: 100 })
  @IsOptional()
  @IsNumber({}, { message: 'El stock debe ser un número' })
  @Min(0, { message: 'El stock no puede ser negativo' })
  stock?: number;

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

  @ApiPropertyOptional({ description: 'Categoría del producto' })
  @IsOptional()
  @IsString({ message: 'La categoría debe ser texto' })
  categoria?: string;

  @ApiPropertyOptional({ description: 'Etiqueta del producto', enum: ['oferta', 'nuevo', 'popular'] })
  @IsOptional()
  @IsString({ message: 'La etiqueta debe ser texto' })
  @IsIn(['oferta', 'nuevo', 'popular'], { message: 'Etiqueta no válida. Use oferta, nuevo o popular' })
  etiqueta?: string;

  @ApiPropertyOptional({ description: 'Código del producto', example: 'PROD-001' })
  @IsOptional()
  @IsString({ message: 'El código debe ser texto' })
  codigo?: string;

  @ApiPropertyOptional({ description: 'ID de Odoo del producto' })
  @IsOptional()
  @IsNumber({}, { message: 'El odooId debe ser un número' })
  odooId?: number;

  @ApiPropertyOptional({ description: 'Calificación del producto', example: 4.5 })
  @IsOptional()
  @IsNumber({}, { message: 'La calificación debe ser un número' })
  calificacion?: number;

  @ApiPropertyOptional({ description: 'Producto visible en catálogo', example: true })
  @IsOptional()
  @IsBoolean({ message: 'El estado activo debe ser booleano' })
  activo?: boolean;
}
