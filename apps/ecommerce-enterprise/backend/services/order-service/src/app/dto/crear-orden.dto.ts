import { IsArray, ValidateNested, IsNumber, Min, IsOptional, IsString, IsObject, IsIn, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class OrdenItemDto {
  @ApiProperty({ description: 'ID del producto', example: 1 })
  @IsNumber({}, { message: 'El productId debe ser un número' })
  productId!: number;

  @ApiProperty({ description: 'Cantidad solicitada', example: 2 })
  @IsNumber({}, { message: 'La cantidad debe ser un número' })
  @Min(1, { message: 'La cantidad mínima es 1' })
  quantity!: number;

  @ApiProperty({ description: 'Precio unitario', example: 12.50 })
  @IsNumber({}, { message: 'El precio debe ser un número' })
  @Min(0, { message: 'El precio no puede ser negativo' })
  price!: number;
}

export class CrearOrdenDto {
  @ApiProperty({ description: 'ID del usuario que crea la orden', example: 42 })
  @IsNumber({}, { message: 'El userId es obligatorio y debe ser un número' })
  userId!: number;

  @ApiProperty({ description: 'Items de la orden', type: [OrdenItemDto] })
  @IsArray({ message: 'Los items deben ser un arreglo' })
  @ValidateNested({ each: true })
  @Type(() => OrdenItemDto)
  items!: OrdenItemDto[];

  @ApiPropertyOptional({ description: 'Moneda de la orden', enum: ['CUP', 'MLC', 'USD'], example: 'CUP' })
  @IsOptional()
  @IsString({ message: 'La moneda debe ser texto' })
  @IsIn(['CUP', 'MLC', 'USD'], { message: 'Moneda no válida. Use CUP, MLC o USD' })
  currency?: string;

  @ApiProperty({ description: 'Dirección de envío', required: false })
  @IsOptional()
  @IsObject({ message: 'La dirección de envío debe ser un objeto' })
  direccionEnvio?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Tipo de envío', enum: ['domicilio', 'recogida'], example: 'domicilio' })
  @IsOptional()
  @IsString({ message: 'El tipo de envío debe ser una cadena' })
  @IsIn(['domicilio', 'recogida'], { message: 'Tipo de envío no válido. Use domicilio o recogida' })
  tipoEnvio?: string;

  @ApiPropertyOptional({ description: 'ID del punto de recogida (si tipoEnvio=recogida)', example: 1 })
  @IsOptional()
  @IsNumber({}, { message: 'El ID del punto de recogida debe ser un número' })
  puntoRecogidaId?: number;

  @ApiPropertyOptional({
    description: 'Costo de envío en CUP cotizado por la API de zonas. Se ignora si el cupón validado incluye envío gratis.',
    example: 350,
  })
  @IsOptional()
  @IsNumber({}, { message: 'El costo de envío debe ser un número' })
  @Min(0, { message: 'El costo de envío no puede ser negativo' })
  shippingCost?: number;

  @ApiProperty({ description: 'Método de pago', example: 'enzona_wallet', required: false })
  @IsOptional()
  @IsString({ message: 'El método de pago debe ser una cadena' })
  metodoPago?: string;

  @ApiProperty({ description: 'Notas de la orden', required: false })
  @IsOptional()
  @IsString({ message: 'Las notas deben ser una cadena' })
  notas?: string;

  @ApiPropertyOptional({ description: 'Código de cupón aplicado', example: 'BIENVENIDO10' })
  @IsOptional()
  @IsString({ message: 'El código de cupón debe ser texto' })
  couponCode?: string;

  @ApiPropertyOptional({
    description: 'DEPRECADO: se ignora. El porcentaje se calcula en el servidor a partir de couponCode',
    example: 10,
  })
  @IsOptional()
  @IsNumber({}, { message: 'El porcentaje de descuento debe ser un número' })
  discountPercent?: number;

  @ApiPropertyOptional({
    description: 'DEPRECADO: se ignora. El monto se calcula en el servidor a partir de couponCode',
    example: 25.00,
  })
  @IsOptional()
  @IsNumber({}, { message: 'El monto de descuento debe ser un número' })
  discountAmount?: number;

  @ApiPropertyOptional({
    description: 'DEPRECADO: se ignora. El envío gratis se determina en el servidor a partir de couponCode',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  freeShipping?: boolean;
}
