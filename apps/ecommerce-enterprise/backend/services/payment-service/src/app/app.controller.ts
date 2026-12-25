import { Controller, Get, Post, Body, Headers, HttpCode, HttpStatus, Query, Param, Logger, ForbiddenException, BadRequestException, ParseIntPipe } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PaymentService } from './payment.service';
import { CrearPagoDto } from './dto/crear-pago.dto';
import { CrearPagoResponseDto } from './dto/crear-pago-response.dto';
import { WebhookPagoDto, mapEnzonaWebhookToDto } from './dto/webhook-pago.dto';
import { WebhookResponseDto } from './dto/webhook-response.dto';
import { MockCompletePagoDto } from './dto/mock-complete-pago.dto';
import { RequiereIdempotencia } from './idempotency.decorator';
import { StaticQrPaymentService } from './static-qr-payment.service';
import { Public } from '@project/service-auth';

function safeNumber(value: unknown, fieldName: string): number {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new BadRequestException(`${fieldName} debe ser un número válido, se recibió: ${JSON.stringify(value)}`);
  }
  return n;
}

function safeString(value: unknown, fieldName: string): string {
  if (value === undefined || value === null) return '';
  const s = String(value);
  if (!s.trim()) {
    throw new BadRequestException(`${fieldName} no puede estar vacío`);
  }
  return s;
}

/**
 * Controlador del microservicio de pagos.
 *
 * Endpoints:
 * - `POST /payments/create`       — Crea un pago (EnZona real o mock).
 * - `POST /payments/webhook`      — Recibe notificación de EnZona al completarse un pago.
 * - `GET  /payments/mock-complete` — Simula completación de pago (solo con ENZONA_MOCK=true).
 * - `POST /payments/mock-complete` — Simula completación vía POST (solo con ENZONA_MOCK=true).
 * - `GET  /payments/status`       — Estado del servicio e indicador de modo mock.
 * - `GET  /payments/admin/list`      — Lista pagos (admin)
 * - `POST /payments/:id/refund`   — Soluciona reembolso (admin)
 * - `POST /payments/order/:orderId/reactivate/verify`   — Verifica pago en EnZona (reactivación)
 * - `POST /payments/order/:orderId/reactivate/complete` — Completa pago y publica payment.completed (reactivación)
 */
@ApiTags('Pagos')
@Controller('payments')
export class AppController {
  private readonly logger = new Logger(AppController.name);

  constructor(
    private readonly paymentService: PaymentService,
    private readonly staticQrService: StaticQrPaymentService,
  ) {}

  private requireMockMode(): void {
    if (process.env.NODE_ENV === 'production' && process.env.ENZONA_MOCK !== 'true') {
      throw new ForbiddenException('Endpoint no disponible en producción');
    }
    if (process.env.ENZONA_MOCK !== 'true') {
      throw new ForbiddenException('Endpoint solo disponible en modo mock (ENZONA_MOCK=true)');
    }
  }

  @RequiereIdempotencia()
  @Post('create')
  @ApiOperation({ summary: 'Crear un nuevo pago' })
  async crearPago(
    @Body() raw: Record<string, unknown>,
    @Headers('x-idempotency-key') idempotencyKey?: string,
  ): Promise<CrearPagoResponseDto> {
    const dto = new CrearPagoDto();
    if (raw.user_id != null) dto.user_id = safeNumber(raw.user_id, 'user_id');
    dto.orderId = safeNumber(raw.order_id ?? raw.orderId, 'orderId');
    dto.amount = safeNumber(raw.amount, 'amount');
    dto.currency = raw.currency != null ? String(raw.currency) : 'CUP';
    dto.method = raw.method != null ? String(raw.method) : 'enzona';
    if (raw.provider_id != null || raw.providerId != null) {
      dto.providerId = safeNumber(raw.provider_id ?? raw.providerId, 'providerId');
    }
    if (raw.idempotencyKey != null) dto.idempotencyKey = String(raw.idempotencyKey);
    else if (idempotencyKey?.trim()) dto.idempotencyKey = idempotencyKey.trim();
    if (raw.metadata != null && typeof raw.metadata === 'object') dto.metadata = raw.metadata as Record<string, unknown>;
    if (raw.return_url != null) dto.return_url = String(raw.return_url);
    if (raw.cancel_url != null) dto.cancel_url = String(raw.cancel_url);
    if (raw.merchant_op_id != null) dto.merchant_op_id = String(raw.merchant_op_id);
    if (raw.description != null) dto.description = String(raw.description);
    if (raw.terminal_id != null) dto.terminal_id = String(raw.terminal_id);
    if (Array.isArray(raw.items)) {
      dto.items = (raw.items as Array<Record<string, unknown>>).map((item, idx) => ({
        productId: safeNumber(item.productId ?? item.product_id, `items[${idx}].productId`),
        quantity: safeNumber(item.quantity, `items[${idx}].quantity`),
        price: safeNumber(item.price, `items[${idx}].price`),
        name: item.name != null ? String(item.name) : undefined,
        description: item.description != null ? String(item.description) : undefined,
        tax: item.tax != null ? safeNumber(item.tax, `items[${idx}].tax`) : undefined,
      }));
    }
    return await this.paymentService.crearPago(dto);
  }

  @Public()
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Webhook de notificación de pago de EnZona' })
  async webhook(
    @Body() rawBody: Record<string, unknown>,
    @Headers('x-signature') signature: string,
  ): Promise<WebhookResponseDto> {
    const dto: WebhookPagoDto = mapEnzonaWebhookToDto(rawBody);
    this.logger.log(
      `Webhook recibido: tx=${dto.transactionId ?? '(sin referencia)'}, ` +
      `orderId=${dto.orderId ?? 'N/A'}, status=${dto.status}`,
    );

    return await this.paymentService.procesarWebhook(dto, signature);
  }

  @Public()
  @Post('webhook/transfermovil')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Webhook de notificación de pago de Transfermovil' })
  async webhookTransfermovil(
    @Body() rawBody: Record<string, unknown>,
    @Headers('x-signature') signature: string,
  ): Promise<WebhookResponseDto> {
    const dto: WebhookPagoDto = mapEnzonaWebhookToDto(rawBody);
    return await this.paymentService.procesarWebhookTransfermovil(dto, signature);
  }

  @Public()
  @Get('mock-complete')
  @ApiOperation({ summary: 'Simular completación de pago (modo mock)' })
  async mockCompleteGet(
    @Query('transaction_id') transactionId: string,
    @Query('order_id') orderId: string,
  ): Promise<{ success: boolean; message: string }> {
    this.requireMockMode();
    this.logger.log(`Mock complete GET: txId=${transactionId}, orderId=${orderId}`);
    const parsedOrderId = parseInt(orderId, 10);
    if (isNaN(parsedOrderId) || parsedOrderId <= 0) {
      throw new BadRequestException(`order_id inválido: "${orderId}" debe ser un número entero positivo`);
    }
    const dto: WebhookPagoDto = {
      transactionId,
      status: 'completed',
      orderId: parsedOrderId,
    };
    await this.paymentService.procesarWebhook(dto, 'mock_signature');
    return { success: true, message: 'Pago simulado completado exitosamente' };
  }

  @Public()
  @Post('mock-complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Simular completación de pago via POST (modo mock)' })
  async mockCompletePost(
    @Body() dto: MockCompletePagoDto,
  ): Promise<{ success: boolean; message: string }> {
    this.requireMockMode();
    this.logger.log(`Mock complete POST: txId=${dto.transactionId}, orderId=${dto.orderId}`);
    const webhookDto: WebhookPagoDto = {
      transactionId: dto.transactionId,
      status: 'completed',
      orderId: dto.orderId,
      amount: dto.amount,
      items: dto.items,
    };
    await this.paymentService.procesarWebhook(webhookDto, 'mock_signature');
    return { success: true, message: 'Pago simulado completado exitosamente' };
  }

  @Public()
  @Get('status')
  @ApiOperation({ summary: 'Estado del servicio de pagos' })
  getStatus(): { message: string; mock: boolean } {
    return {
      message: 'Servicio de pagos activo',
      mock: process.env.ENZONA_MOCK === 'true',
    };
  }

  // ── QR estático del comercio ────────────────────────────────

  @Get('qr/statico/config')
  @ApiOperation({ summary: 'Obtener el QR estático del comercio (admin)' })
  async configuracionQRStatico() {
    return this.paymentService.obtenerConfiguracionQRStatico();
  }

  @Get('qr/statico/pendientes')
  @ApiOperation({ summary: 'Pagos del QR estático sin asignar (admin)' })
  async pendientesQRStatico() {
    const pendientes = await this.staticQrService.listarPendientes();
    return { data: pendientes.map(p => this.pagoQRStaticoDto(p)) };
  }

  @Get('qr/statico/recientes')
  @ApiOperation({ summary: 'Historial reciente de pagos del QR estático (admin)' })
  async recientesQRStatico() {
    const recientes = await this.staticQrService.listarRecientes(50);
    return { data: recientes.map(p => this.pagoQRStaticoDto(p)) };
  }

  @Post('qr/statico/:id/asignar')
  @ApiOperation({ summary: 'Asignar un pago del QR estático a una orden (admin)' })
  async asignarQRStatico(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { orderId?: number; force?: boolean; actor?: string },
  ) {
    const orderId = Number(body?.orderId);
    if (!Number.isFinite(orderId) || orderId <= 0) {
      throw new BadRequestException('orderId es obligatorio y debe ser un número entero positivo');
    }
    return this.staticQrService.asignar(id, orderId, {
      force: body?.force === true,
      actor: body?.actor,
    });
  }

  @Post('qr/statico/:id/ignorar')
  @ApiOperation({ summary: 'Ignorar un pago del QR estático (admin)' })
  async ignorarQRStatico(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { reason?: string; actor?: string },
  ) {
    return this.staticQrService.ignorar(id, {
      reason: body?.reason,
      actor: body?.actor,
    });
  }

  private pagoQRStaticoDto(p: {
    id: number;
    enzonaTransactionId: string;
    vendorIdentityCode: string | null;
    merchantOpId: string | null;
    amount: number | null;
    currency: string;
    status: string;
    paymentId: number | null;
    orderId: number | null;
    receivedAt: Date;
    assignedAt: Date | null;
    assignedBy: string | null;
    notes: string | null;
  }) {
    return {
      id: p.id,
      enzonaTransactionId: p.enzonaTransactionId,
      vendorIdentityCode: p.vendorIdentityCode,
      merchantOpId: p.merchantOpId,
      amount: p.amount,
      currency: p.currency,
      status: p.status,
      paymentId: p.paymentId,
      orderId: p.orderId,
      receivedAt: p.receivedAt,
      assignedAt: p.assignedAt,
      assignedBy: p.assignedBy,
      notes: p.notes,
    };
  }

  // ── Admin endpoints ──────────────────────────────────────────

  @Get('admin/list')
  @ApiOperation({ summary: 'Listar pagos (admin)' })
  async listarPagosAdmin() {
    const pagos = await this.paymentService.obtenerTodos();
    return {
      data: pagos.map(p => ({
        id: p.id,
        orderId: p.orderId,
        userId: p.userId,
        amount: p.amount,
        currency: p.currency,
        method: p.method,
        status: p.status,
        enzonaTransactionId: p.enzonaTransactionId,
        createdAt: p.createdAt,
      })),
    };
  }

  @Post(':id/refund')
  @ApiOperation({ summary: 'Solicita un reembolso de pago (admin)' })
  async refundPago(
    @Param('id', ParseIntPipe) id: number,
    @Body() body?: { reason?: string },
  ) {
    const result = await this.paymentService.refund(id, { reason: body?.reason });
    return {
      paymentId: result.payment.id,
      orderId: result.payment.orderId,
      status: result.payment.status,
      refunded: result.refunded,
      enzonaRefunded: true,
    };
  }

  @Post(':id/refund/manual')
  @ApiOperation({ summary: 'Registra un reembolso manual ya realizado fuera del sistema (admin)' })
  async refundManualPago(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { reference?: string; reason?: string },
    @Headers('x-user-id') userIdHeader?: string,
  ) {
    const userId = Number(userIdHeader);
    const result = await this.paymentService.refundManual(id, {
      reference: body?.reference ?? '',
      reason: body?.reason,
      actor: Number.isFinite(userId) && userId > 0 ? { userId } : undefined,
    });
    return {
      paymentId: result.payment.id,
      orderId: result.payment.orderId,
      status: result.payment.status,
      refunded: result.refunded,
      enzonaRefunded: false,
      manual: true,
    };
  }

  @Get('order/:orderId')
  @ApiOperation({ summary: 'Obtener pago por ID de orden' })
  async obtenerPorOrden(
    @Param('orderId') orderId: string,
    @Headers('x-user-id') userIdHeader: string,
    @Headers('x-user-rol') userRolHeader: string,
  ) {
    const parsedId = parseInt(orderId, 10);
    if (isNaN(parsedId) || parsedId <= 0) {
      throw new BadRequestException(`orderId inválido: "${orderId}" debe ser un número entero positivo`);
    }
    const pago = await this.paymentService.obtenerPorOrden(parsedId);
    if (!pago) return { found: false };

    if (userRolHeader !== 'admin') {
      const userId = parseInt(userIdHeader, 10);
      if (isNaN(userId) || pago.userId !== userId) {
        throw new ForbiddenException('No tiene permisos para acceder a este pago');
      }
    }

    return {
      found: true,
      paymentId: pago.id,
      orderId: pago.orderId,
      amount: pago.amount,
      currency: pago.currency,
      method: pago.method,
      status: pago.status,
      verificationReference: pago.verificationReference,
      verifiedBy: pago.verifiedBy,
      verifiedAt: pago.verifiedAt,
      createdAt: pago.createdAt,
    };
  }

  // ── Reactivación de órdenes canceladas ─────────────────────

  @Post('order/:orderId/reactivate/verify')
  @ApiOperation({ summary: 'Verificar en EnZona si el pago de una orden está pagado (reactivación)' })
  async verificarReactivacion(@Param('orderId') orderId: string) {
    const parsedId = parseInt(orderId, 10);
    if (isNaN(parsedId) || parsedId <= 0) {
      throw new BadRequestException(`orderId inválido: "${orderId}" debe ser un número entero positivo`);
    }
    return this.paymentService.verificarPagoParaReactivacion(parsedId);
  }

  @Post('order/:orderId/reactivate/complete')
  @ApiOperation({ summary: 'Completar pago verificado y publicar payment.completed (reactivación)' })
  async completarReactivacion(
    @Param('orderId') orderId: string,
    @Body()
    body: {
      force?: boolean;
      reason?: string;
      actor?: { userId?: number; userName?: string };
    } = {},
  ) {
    const parsedId = parseInt(orderId, 10);
    if (isNaN(parsedId) || parsedId <= 0) {
      throw new BadRequestException(`orderId inválido: "${orderId}" debe ser un número entero positivo`);
    }
    return this.paymentService.reactivarPago(parsedId, {
      force: body?.force === true,
      reason: typeof body?.reason === 'string' ? body.reason : undefined,
      actor: body?.actor,
    });
  }
}
