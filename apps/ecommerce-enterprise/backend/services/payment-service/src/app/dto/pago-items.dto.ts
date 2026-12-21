import { IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export abstract class PagoItemsDto {
  @ApiPropertyOptional({ description: 'Lista de items de la orden', type: 'array', items: { type: 'object', properties: { productId: { type: 'number' }, quantity: { type: 'number' } } } })
  @IsOptional()
  items?: Array<{ productId: number; quantity: number }>;
}
