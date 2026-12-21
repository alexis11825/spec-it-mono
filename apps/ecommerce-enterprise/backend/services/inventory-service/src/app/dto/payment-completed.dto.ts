import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PaymentCompletedDto {
  @ApiProperty({ description: 'ID de la orden', example: 1 })
  @IsNumber()
  orderId!: number;

  @ApiPropertyOptional({ description: 'Estado del pago', example: 'completed' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: 'ID de la transacción', example: 'tz_abc123' })
  @IsOptional()
  @IsString()
  transactionId?: string;

  @ApiPropertyOptional({ description: 'Items de la orden' })
  @IsOptional()
  items?: Array<{ productId: number; quantity: number }>;
}
