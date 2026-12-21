import { IsString, IsNumber, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PagoItemsDto } from './pago-items.dto';

export class MockCompletePagoDto extends PagoItemsDto {
  @ApiProperty({ description: 'ID de la transacción mock de EnZona', example: 'tz_mock_1234_abc' })
  @IsString({ message: 'El transactionId debe ser texto' })
  transactionId!: string;

  @ApiProperty({ description: 'ID de la orden asociada', example: 1 })
  @IsNumber({}, { message: 'El orderId debe ser un número' })
  orderId!: number;

  @ApiPropertyOptional({ description: 'Monto del pago', example: 150.0 })
  @IsOptional()
  @IsNumber({}, { message: 'El monto debe ser un número' })
  amount?: number;
}
