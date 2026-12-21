import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CrearPagoResponseDto {
  @ApiProperty({ description: 'ID del pago creado', example: 1 })
  paymentId: number;

  @ApiPropertyOptional({ description: 'ID de la transacción en EnZona', example: 'tz_abc123' })
  enzonaTransactionId: string | null;

  @ApiPropertyOptional({ description: 'URL de redirección para completar el pago' })
  redirectUrl: string | null;

  @ApiPropertyOptional({ description: 'Código QR para pago móvil' })
  qrCode: string | null;

  @ApiPropertyOptional({ description: 'URL de la imagen del QR estático del comercio (si EnZona la devuelve)' })
  qrImageUrl?: string | null;

  @ApiProperty({ description: 'Estado del pago', example: 'pending' })
  status: string;

  @ApiPropertyOptional({ description: 'Indica si la respuesta es de una petición idempotente previa' })
  idempotent?: boolean;

  @ApiPropertyOptional({ description: 'Indica si ocurrió un error con el circuit breaker' })
  error?: boolean;

  @ApiPropertyOptional({ description: 'Mensaje descriptivo del error' })
  message?: string;
}
