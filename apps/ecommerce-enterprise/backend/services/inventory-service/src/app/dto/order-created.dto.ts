import { IsNumber, IsArray, IsOptional, ValidateNested } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class OrderItemDto {
  @ApiProperty({ description: 'ID del producto', example: 1 })
  @IsNumber()
  productId!: number;

  @ApiProperty({ description: 'Cantidad', example: 2 })
  @IsNumber()
  quantity!: number;
}

export class OrderCreatedDto {
  @ApiProperty({ description: 'ID de la orden', example: 1 })
  @IsNumber()
  orderId!: number;

  @ApiPropertyOptional({ description: 'Items de la orden' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items?: OrderItemDto[];
}
