import { IsString, IsOptional, IsNumber } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PagoItemsDto } from './pago-items.dto';

/**
 * PCI DSS Compliance Note:
 * Webhook DTOs only receive gateway transaction references (transactionId), never
 * raw cardholder data. The gateway (EnZona/Transfermovil) tokenizes card data
 * before sending webhook notifications. HMAC signature verification ensures
 * webhook authenticity per PCI DSS Req. 6.5 and 8.6.
 */
export class WebhookPagoDto extends PagoItemsDto {
  @ApiProperty({ description: 'ID de la transacción en EnZona', example: 'tz_abc123' })
  @IsString({ message: 'El transactionId debe ser texto' })
  transactionId!: string;

  @ApiPropertyOptional({ description: 'Estado del pago en EnZona', example: 'completed' })
  @IsOptional()
  @IsString({ message: 'El estado debe ser texto' })
  status?: string;

  @ApiPropertyOptional({ description: 'ID de la orden asociada', example: 1 })
  @IsOptional()
  @IsNumber({}, { message: 'El orderId debe ser un número' })
  orderId?: number;

  @ApiPropertyOptional({ description: 'Código QR asociado al pago (webhook QRAPI)', example: 'qr_abc123' })
  @IsOptional()
  @IsString({ message: 'El qrCode debe ser texto' })
  qrCode?: string;

  @ApiPropertyOptional({ description: 'ID de operación del comercio (merchant_op_id)', example: '123456789012' })
  @IsOptional()
  @IsString({ message: 'El merchantOpId debe ser texto' })
  merchantOpId?: string;

  @ApiPropertyOptional({ description: 'Monto del pago confirmado', example: 150.0 })
  @IsOptional()
  @IsNumber({}, { message: 'El monto debe ser un número' })
  amount?: number;

  @ApiPropertyOptional({ description: 'Firma HMAC del webhook para validación' })
  @IsOptional()
  @IsString({ message: 'La firma debe ser texto' })
  signature?: string;

  /**
   * Cuerpo original del webhook (snake_case). Se conserva para la bandeja de
   * conciliación del QR estático: necesita `vendor_identity_code`, `amount` y
   * `currency` tal como los envió EnZona.
   */
  rawPayload?: Record<string, unknown>;
}

/**
 * Maps an EnZona webhook raw body (snake_case) to WebhookPagoDto (camelCase).
 * EnZona sends: { transaction_id, status, order_id, amount, ... }
 * La QRAPI envía además: { qr_code, merchant_op_id, vendor_identity_code }.
 * Our DTO expects: { transactionId, status, orderId, amount, ... }
 */
export function mapEnzonaWebhookToDto(raw: Record<string, unknown>): WebhookPagoDto {
  const dto = new WebhookPagoDto();
  dto.transactionId = String(raw.transaction_id ?? '');
  dto.status = raw.status != null ? String(raw.status) : undefined;
  dto.orderId = raw.order_id != null ? Number(raw.order_id) : undefined;
  if (dto.orderId != null && !Number.isFinite(dto.orderId)) dto.orderId = undefined;
  dto.amount = raw.amount != null ? Number(raw.amount) : undefined;
  if (dto.amount != null && !Number.isFinite(dto.amount)) dto.amount = undefined;
  dto.qrCode = raw.qr_code != null ? String(raw.qr_code) : undefined;
  dto.merchantOpId = raw.merchant_op_id != null
    ? String(raw.merchant_op_id)
    : (raw.vendor_identity_code != null ? String(raw.vendor_identity_code) : undefined);
  dto.signature = raw.signature != null ? String(raw.signature) : undefined;
  dto.rawPayload = raw;
  if (Array.isArray(raw.items)) {
    dto.items = (raw.items as Array<Record<string, unknown>>).map(item => ({
      productId: Number(item.productId ?? item.product_id) || 0,
      quantity: Number(item.quantity) || 0,
    }));
  }
  return dto;
}
