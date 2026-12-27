import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  PayloadTooLargeException,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';
import { ShippingZonesService } from '../shipping/shipping-zones.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Permission } from '../auth/permission.decorator';
import { Response } from 'express';

@ApiTags('Órdenes')
@Controller('orders')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrderProxyController {
  constructor(
    private readonly proxy: HttpProxyService,
    private readonly shippingZones: ShippingZonesService,
  ) {}

  @Get('count')
  @Permission('pedidos', 'ver')
  @ApiOperation({ summary: 'Obtener cantidad total de órdenes (panel)' })
  contar() {
    return this.proxy.forward('orders', 'orders/count', 'GET');
  }

  @Get('export/csv')
  @Permission('pedidos', 'exportar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Exportar órdenes a CSV (panel)' })
  async exportarCsv(@Query('tipo') tipo: string, @Res() res: Response) {
    const csv = await this.proxy.forward('orders', 'orders/export/csv', 'GET', undefined, undefined,
      tipo ? { tipo } : undefined) as string;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ordenes-${tipo ?? 'ventas'}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  }

  @Get()
  @ApiOperation({ summary: 'Listar órdenes con filtros opcionales' })
  listar(
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('userId') userId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('q') q?: string,
  ) {
    const query: Record<string, string> = {};
    if (status) query.status = status;
    if (from) query.from = from;
    if (to) query.to = to;
    if (userId) query.userId = userId;
    if (page) query.page = page;
    if (limit) query.limit = limit;
    if (q) query.q = q;
    return this.proxy.forward('orders', 'orders', 'GET', undefined, undefined, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener orden por ID' })
  obtener(@Param('id') id: string) {
    return this.proxy.forward('orders', `orders/${id}`, 'GET');
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Obtener el historial de estados de una orden' })
  historial(@Param('id') id: string) {
    return this.proxy.forward('orders', `orders/${id}/history`, 'GET');
  }

  @Post()
  @ApiOperation({ summary: 'Crear orden' })
  async crear(
    @Body() body: Record<string, unknown>,
    @Headers('authorization') authHeader?: string,
  ) {
    const extraHeaders = authHeader ? { Authorization: authHeader } : undefined;
    const payload = await this.reCotizarEnvio(body);
    return this.proxy.forward('orders', 'orders', 'POST', payload, extraHeaders);
  }

  /**
   * El valor de envío no se confía en el cliente: si la zona coincide, la API
   * de zonas (la misma que usa el checkout) es la que manda. Si no hay zona o
   * no es CUP, se conserva el valor recibido.
   */
  private async reCotizarEnvio(body: Record<string, unknown>): Promise<Record<string, unknown>> {
    const direccion = body['direccionEnvio'] as Record<string, unknown> | undefined;
    const provincia = typeof direccion?.['provincia'] === 'string' ? direccion['provincia'].trim() : '';
    // El municipio también puede ser un pueblo con tarifa propia (localidad).
    const municipio = typeof direccion?.['municipio'] === 'string' ? direccion['municipio'].trim() : '';
    if (!provincia || body['tipoEnvio'] === 'recogida' || (body['currency'] ?? 'CUP') !== 'CUP') {
      return body;
    }

    const items = Array.isArray(body['items']) ? (body['items'] as Record<string, unknown>[]) : [];
    const subtotal = items.reduce(
      (sum, item) => sum + Number(item['price'] ?? 0) * Number(item['quantity'] ?? 0),
      0,
    );

    try {
      const cotizacion = await this.shippingZones.cotizar(provincia, subtotal, 0, municipio || undefined);
      if (!cotizacion.zona) return body;
      return { ...body, shippingCost: cotizacion.costo };
    } catch {
      // Nunca bloquear la creación de la orden por un fallo al cotizar.
      return body;
    }
  }

  @Patch(':id/status')
  @Permission('pedidos', 'editar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar estado de orden (panel)' })
  actualizarEstado(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    // "refunded" no es una transición manual: exige reembolsar el pago en la
    // pasarela desde el detalle de la orden (payment-service).
    if (body?.['status'] === 'refunded') {
      throw new ConflictException(
        'El estado "Reembolsada" solo se aplica desde el reembolso del pago en el detalle de la orden.',
      );
    }
    return this.proxy.forward('orders', `orders/${id}/status`, 'PATCH', body);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancelar orden' })
  cancelar(@Param('id') id: string) {
    return this.proxy.forward('orders', `orders/${id}/cancel`, 'POST');
  }

  @Post(':id/ship')
  @Permission('pedidos', 'editar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Marcar orden como enviada con datos de logística (panel)' })
  enviar(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.proxy.forward('orders', `orders/${id}/ship`, 'POST', body);
  }

  @Post(':id/deliver')
  @Permission('pedidos', 'editar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Marcar orden como entregada (panel)' })
  entregar(@Param('id') id: string) {
    return this.proxy.forward('orders', `orders/${id}/deliver`, 'POST');
  }

  /**
   * Reactiva una orden atascada (pending / pending_verification / confirmed /
   * cancelled). Flujo:
   * 1) se captura el estado original (para poder revertir exactamente a él)
   * 2) payment-service verifica el pago en EnZona (solo lectura)
   * 3) si EnZona no confirma y el admin no forzó (`force`), responde 409
   * 4) order-service pasa la orden a confirmed (con historial)
   * 5) payment-service completa el pago y publica payment.completed
   *    (deducción de stock + saga → paid); si falla, se revierte al estado original
   *
   * `force: true` permite el override manual auditado cuando soporte de EnZona
   * confirmó un pago que la API no refleja.
   */
  @Post(':id/reactivate')
  @Permission('pedidos', 'editar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reactivar orden atascada con pago verificado en EnZona o override (panel)' })
  async reactivar(
    @Param('id') id: string,
    @Body() body: { force?: boolean; reason?: string } = {},
    @Req() req: any,
  ) {
    const force = body?.force === true;
    const actor = req?.user
      ? { userId: req.user.id, userName: req.user.email ?? req.user.nombre ?? undefined }
      : undefined;

    // Estado original: el rollback debe volver a él, no siempre a cancelled.
    const ordenOriginal = await this.proxy.forward('orders', `orders/${id}`, 'GET') as { status?: string };
    const estadoOriginal = String(ordenOriginal?.status ?? 'cancelled');

    const verificacion = await this.proxy.forward(
      'payments',
      `payments/order/${id}/reactivate/verify`,
      'POST',
    ) as { verified: boolean; reason?: string | null };

    if (!verificacion?.verified && !force) {
      throw new ConflictException(
        verificacion?.reason ?? 'El pago no está confirmado en EnZona. No se puede reactivar la orden.',
      );
    }

    const opciones = { force, reason: body?.reason, actor };

    await this.proxy.forward('orders', `orders/${id}/reactivate`, 'POST', opciones);

    try {
      await this.proxy.forward('payments', `payments/order/${id}/reactivate/complete`, 'POST', opciones);
    } catch (error) {
      // No dejar la orden en "confirmed" a medias si el paso de pagos falla.
      await this.proxy
        .forward('orders', `orders/${id}/reactivate/rollback`, 'POST', {
          status: estadoOriginal,
          actor,
        })
        .catch(() => undefined);
      throw error;
    }

    // El saga (payment.completed → confirmed → paid) corre por Redis Streams
    // en milisegundos; se espera un breve lapso para devolver el estado final.
    let estadoFinal = 'confirmed';
    for (let intento = 0; intento < 5; intento++) {
      await new Promise(res => setTimeout(res, 400));
      const orden = await this.proxy.forward('orders', `orders/${id}`, 'GET') as { status?: string };
      estadoFinal = orden?.status ?? estadoFinal;
      if (estadoFinal === 'paid') break;
    }

    return {
      orderId: Number(id),
      status: estadoFinal,
      paymentStatus: 'completed',
      overridden: force && !verificacion?.verified,
    };
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'Descargar orden como PDF' })
  async descargarPdf(@Param('id') id: string, @Headers('authorization') authHeader?: string, @Res() res?: Response) {
    const extraHeaders = authHeader ? { Authorization: authHeader } : undefined;
    const html = await this.proxy.forward('orders', `orders/${id}/pdf`, 'GET', undefined, extraHeaders) as string;
    if (res) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', `inline; filename="orden-${id}.html"`);
      res.send(html);
    }
  }

  // ── Documentos (papeles) de la orden ─────────────────────────────

  @Post(':id/documents')
  @Permission('pedidos', 'editar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Subir un documento (papel) a la orden (panel)' })
  async subirDocumento(@Param('id') id: string, @Req() req: any) {
    const contentType = String(req.headers?.['content-type'] ?? '');
    if (!contentType.startsWith('multipart/form-data')) {
      throw new BadRequestException('Debe enviar el archivo como multipart/form-data');
    }
    const body = await this.leerCuerpoCrudo(req);
    return this.proxy.forward('orders', `orders/${id}/documents`, 'POST', body, {
      'Content-Type': contentType,
    });
  }

  @Post(':id/documents/generar')
  @Permission('pedidos', 'editar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generar un documento (papel) de la orden con sus datos (panel)' })
  generarDocumento(@Param('id') id: string, @Body() body: { tipo?: string }) {
    return this.proxy.forward('orders', `orders/${id}/documents/generar`, 'POST', body);
  }

  @Get(':id/documents')
  @ApiOperation({ summary: 'Listar los documentos de la orden (dueño o admin)' })
  listarDocumentos(@Param('id') id: string) {
    return this.proxy.forward('orders', `orders/${id}/documents`, 'GET');
  }

  @Get(':id/documents/:docId/download')
  @ApiOperation({ summary: 'Descargar un documento de la orden (dueño o admin)' })
  async descargarDocumento(
    @Param('id') id: string,
    @Param('docId') docId: string,
    @Res() res: Response,
  ): Promise<void> {
    const documentos = await this.proxy.forward(
      'orders',
      `orders/${id}/documents`,
      'GET',
    ) as Array<{ id: string; nombre: string; mime: string }>;
    const documento = documentos.find(d => d.id === docId);
    if (!documento) {
      throw new NotFoundException('Documento no encontrado');
    }
    const contenido = await this.proxy.forward(
      'orders',
      `orders/${id}/documents/${docId}/download`,
      'GET',
    ) as Buffer | string;
    res.setHeader('Content-Type', documento.mime);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(documento.nombre)}"`,
    );
    res.send(contenido);
  }

  @Delete(':id/documents/:docId')
  @Permission('pedidos', 'editar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Eliminar un documento de la orden (panel)' })
  eliminarDocumento(@Param('id') id: string, @Param('docId') docId: string) {
    return this.proxy.forward('orders', `orders/${id}/documents/${docId}`, 'DELETE');
  }

  // ── Comprobantes contables ───────────────────────────────────────

  @Get(':id/comprobantes')
  @Permission('pedidos', 'ver')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar los comprobantes contables de la orden (panel)' })
  listarComprobantes(@Param('id') id: string) {
    return this.proxy.forward('orders', `orders/${id}/comprobantes`, 'GET');
  }

  @Post(':id/comprobantes/:comprobanteId/reintentar')
  @Permission('pedidos', 'editar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reintentar la sincronización de un comprobante contable con Odoo (panel)' })
  reintentarComprobante(@Param('id') id: string, @Param('comprobanteId') comprobanteId: string) {
    return this.proxy.forward('orders', `orders/${id}/comprobantes/${comprobanteId}/reintentar`, 'POST');
  }

  /**
   * Lee el cuerpo binario (multipart) tal cual y lo devuelve como Buffer para
   * reenviarlo al microservicio sin reserializar el archivo.
   */
  private leerCuerpoCrudo(req: any): Promise<Buffer> {
    const MAX = 6 * 1024 * 1024;
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let total = 0;
      req.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > MAX) {
          reject(new PayloadTooLargeException('El documento no puede superar 5 MB'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
  }
}
