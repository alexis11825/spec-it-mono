import { IsNumber, IsString, IsOptional, IsObject, IsArray, Min, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Expose } from 'class-transformer';

/**
 * PCI DSS Compliance Note:
 * This DTO intentionally excludes cardholder data fields (PAN, CVV, expiry).
 * Payment card tokenization is handled entirely by the payment gateway (EnZona/Transfermovil)
 * on the client-side redirect flow. The backend never receives, processes, or stores
 * raw card numbers. This architecture qualifies for PCI DSS SAQ A (merchant outsources
 * all cardholder data functions to PCI-compliant third-party service providers).
 *
 * Tokenization flow:
 * 1. Backend creates a payment intent → gateway returns a redirect/QR URL.
 * 2. User enters card data on the gateway's hosted page (EnZona/Transfermovil).
 * 3. Gateway tokenizes card data and sends a webhook with only the transaction ID.
 * 4. Backend stores only the gateway transaction reference (never raw card data).
 */
export class PagoItemDto {
  @IsNumber()
  productId!: number;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  quantity!: number;

  @IsNumber()
  price!: number;

  @IsOptional()
  @IsNumber()
  tax?: number;
}

export class CrearPagoDto {
  @ApiPropertyOptional({ description: 'ID del usuario que crea el pago (inyectado por el gateway)' })
  @IsOptional()
  @IsNumber({}, { message: 'El user_id debe ser un número' })
  user_id?: number;

  @ApiProperty({ description: 'ID de la orden asociada (snake_case)', example: 1 })
  @IsOptional()
  @IsNumber({}, { message: 'El order_id debe ser un número' })
  order_id?: number;

  @ApiProperty({ description: 'ID de la orden asociada (camelCase)', example: 1 })
  @Transform(({ obj }) => obj.order_id ?? obj.orderId)
  @IsNumber({}, { message: 'El orderId debe ser un número' })
  @Min(1, { message: 'El orderId debe ser mayor a 0' })
  orderId!: number;

  @ApiProperty({ description: 'Monto del pago', example: 150.00 })
  @IsNumber({}, { message: 'El monto debe ser un número' })
  @Min(0.01, { message: 'El monto debe ser mayor a 0' })
  amount!: number;

  @ApiPropertyOptional({ description: 'Moneda del pago', example: 'CUP', enum: ['CUP', 'MLC', 'USD'] })
  @IsOptional()
  @IsString({ message: 'La moneda debe ser texto' })
  @IsIn(['CUP', 'MLC', 'USD'], { message: 'Moneda no válida. Use CUP, MLC o USD' })
  currency?: string;

  @ApiPropertyOptional({ description: 'Método de pago', example: 'enzona' })
  @IsOptional()
  @IsString({ message: 'El método de pago debe ser texto' })
  method?: string;

  @ApiPropertyOptional({ description: 'ID del proveedor de pago — snake_case', example: 1 })
  @IsOptional()
  @IsNumber({}, { message: 'El provider_id debe ser un número' })
  provider_id?: number;

  @ApiPropertyOptional({ description: 'ID del proveedor de pago — camelCase', example: 1 })
  @Transform(({ obj }) => obj.provider_id ?? obj.providerId)
  @IsOptional()
  @IsNumber({}, { message: 'El providerId debe ser un número' })
  providerId?: number;

  @ApiPropertyOptional({ description: 'Clave de idempotencia para evitar pagos duplicados', example: 'idem_abc123' })
  @IsOptional()
  @IsString({ message: 'La clave de idempotencia debe ser texto' })
  idempotencyKey?: string;

  @ApiPropertyOptional({ description: 'Metadatos adicionales del pago' })
  @IsOptional()
  @IsObject({ message: 'Los metadatos deben ser un objeto' })
  metadata?: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'URL de retorno tras pago exitoso' })
  @IsOptional()
  @IsString({ message: 'La URL de retorno debe ser texto' })
  return_url?: string;

  @ApiPropertyOptional({ description: 'URL de cancelación del pago' })
  @IsOptional()
  @IsString({ message: 'La URL de cancelación debe ser texto' })
  cancel_url?: string;

  @ApiPropertyOptional({ description: 'Identificador de operación del comerciante' })
  @IsOptional()
  @IsString({ message: 'El merchant_op_id debe ser texto' })
  merchant_op_id?: string;

  @ApiPropertyOptional({ description: 'Descripción del pago para EnZona' })
  @IsOptional()
  @IsString({ message: 'La descripción debe ser texto' })
  description?: string;

  @ApiPropertyOptional({ description: 'Identificador de terminal (POS, Caja Registradora)' })
  @IsOptional()
  @IsString({ message: 'El terminal_id debe ser texto' })
  terminal_id?: string;

  @ApiPropertyOptional({ description: 'Items del pedido para deducción de stock' })
  @IsOptional()
  @IsArray()
  items?: PagoItemDto[];

  @ApiPropertyOptional({ description: 'Monto del descuento aplicado', example: 25.00 })
  @IsOptional()
  @IsNumber()
  discountAmount?: number;

  @ApiPropertyOptional({ description: 'Si el pago tiene envío gratis por cupón' })
  @IsOptional()
  freeShipping?: boolean;

  @ApiPropertyOptional({ description: 'Teléfono del remitente (Transfermovil)', example: '55123456' })
  @IsOptional()
  @IsString({ message: 'El teléfono del remitente debe ser texto' })
  sender_phone?: string;

  @ApiPropertyOptional({ description: 'Teléfono del remitente — camelCase (Transfermovil)', example: '55123456' })
  @Transform(({ obj }) => obj.sender_phone ?? obj.senderPhone)
  @IsOptional()
  @IsString({ message: 'El senderPhone debe ser texto' })
  senderPhone?: string;
}
