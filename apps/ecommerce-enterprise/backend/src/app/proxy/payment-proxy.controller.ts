import { Controller, Get, Post, Body, Headers, UseGuards, Param, Req, ParseIntPipe, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';

@ApiTags('Pagos')
@Controller('payments')
export class PaymentProxyController {
  constructor(private readonly proxy: HttpProxyService) {}

  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('create')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Crear pago' })
  crearPago(@Body() body: Record<string, unknown>, @Req() req: any) {
    if (req.user?.id) {
      body = { ...body, user_id: req.user.id };
    }
    return this.proxy.forward('payments', 'payments/create', 'POST', body);
  }

  @Throttle({ default: { ttl: 60000, limit: 3 } })
  @Post('mock-complete')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Simular completación de pago (solo admin en modo mock)' })
  mockComplete(@Body() body: Record<string, unknown>) {
    return this.proxy.forward('payments', 'payments/mock-complete', 'POST', body);
  }

  @Get('status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Estado del servicio de pagos' })
  estado() {
    return this.proxy.forward('payments', 'payments/status', 'GET');
  }

  @Post('webhook/transfermovil')
  @Public()
  @ApiOperation({ summary: 'Webhook de notificación de Transfermovil' })
  webhookTransfermovil(@Body() body: Record<string, unknown>, @Headers('x-signature') signature: string) {
    const headers: Record<string, string> = {};
    if (signature) headers['x-signature'] = signature;
    return this.proxy.forward('payments', 'payments/webhook/transfermovil', 'POST', body, headers);
  }

  @Post('webhook')
  @Public()
  @ApiOperation({ summary: 'Webhook de notificación de EnZona' })
  webhook(@Body() body: Record<string, unknown>, @Headers('x-signature') signature: string) {
    const headers: Record<string, string> = {};
    if (signature) headers['x-signature'] = signature;
    return this.proxy.forward('payments', 'payments/webhook', 'POST', body, headers);
  }

  // ── QR estático del comercio (admin) ────────────────────────

  @Get('qr/statico/config')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener el QR estático del comercio (admin)' })
  configuracionQRStatico() {
    return this.proxy.forward('payments', 'payments/qr/statico/config', 'GET');
  }

  @Get('qr/statico/pendientes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Pagos del QR estático sin asignar (admin)' })
  pendientesQRStatico() {
    return this.proxy.forward('payments', 'payments/qr/statico/pendientes', 'GET');
  }

  @Get('qr/statico/recientes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Historial reciente de pagos del QR estático (admin)' })
  recientesQRStatico() {
    return this.proxy.forward('payments', 'payments/qr/statico/recientes', 'GET');
  }

  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('qr/statico/:id/asignar')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Asignar un pago del QR estático a una orden (admin)' })
  asignarQRStatico(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { orderId?: number; force?: boolean },
    @Req() req: any,
  ) {
    const actor = req?.user
      ? { userId: req.user.id, userName: req.user.email ?? req.user.nombre ?? undefined }
      : null;
    return this.proxy.forward('payments', `payments/qr/statico/${id}/asignar`, 'POST', {
      orderId: Number(body?.orderId),
      force: body?.force === true,
      actor: actor?.userName ?? (actor?.userId != null ? String(actor.userId) : undefined),
    });
  }

  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('qr/statico/:id/ignorar')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ignorar un pago del QR estático (admin)' })
  ignorarQRStatico(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { reason?: string },
    @Req() req: any,
  ) {
    return this.proxy.forward('payments', `payments/qr/statico/${id}/ignorar`, 'POST', {
      reason: body?.reason,
      actor: req?.user?.email ?? (req?.user?.id != null ? String(req.user.id) : undefined),
    });
  }

  @Get('order/:orderId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener pago por ID de orden' })
  obtenerPorOrden(@Param('orderId', ParseIntPipe) orderId: number, @Req() req: any) {
    return this.proxy.forward('payments', `payments/order/${orderId}`, 'GET', undefined, {
      'x-user-id': String(req.user?.id ?? ''),
      'x-user-rol': String(req.user?.rol ?? ''),
    });
  }

  @Get('admin/list')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar pagos (admin)' })
  async listarPagosAdmin() {
    return this.proxy.forward('payments', 'payments/admin/list', 'GET');
  }

  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post(':id/refund')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Solicita un reembolso de pago (admin)' })
  async reembolsoPago(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { reason?: string },
  ) {
    return this.proxy.forward('payments', `payments/${id}/refund`, 'POST', {
      reason: body?.reason,
    });
  }

  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post(':id/refund/manual')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registra un reembolso manual ya realizado fuera del sistema (admin)' })
  async reembolsoManualPago(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { reference?: string; reason?: string },
    @Req() req: any,
  ) {
    return this.proxy.forward(
      'payments',
      `payments/${id}/refund/manual`,
      'POST',
      { reference: body?.reference, reason: body?.reason },
      { 'x-user-id': String(req.user?.id ?? '') },
    );
  }
}
