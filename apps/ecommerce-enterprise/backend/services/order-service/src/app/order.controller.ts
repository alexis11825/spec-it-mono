import { Controller, Get, Param, Post, Body, Patch, Query, Req, Res, BadRequestException, UnauthorizedException, Headers } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { CrearOrdenCommand } from './commands/crear-orden.command';
import { ActualizarEstadoCommand } from './commands/actualizar-estado.command';
import { ObtenerOrdenQuery } from './queries/obtener-orden.query';
import { ListarOrdenesQuery } from './queries/listar-ordenes.query';
import { CrearOrdenDto } from './dto/crear-orden.dto';
import { ActualizarEstadoOrdenDto } from './dto/actualizar-estado-orden.dto';
import { EnviarOrdenDto } from './dto/enviar-orden.dto';
import { RequiereIdempotencia } from './idempotency.decorator';
import { OrderService } from './order.service';
import { OrderPdfService } from './order-pdf.service';

interface AuthenticatedRequest extends Request {
  user?: { id: number; email?: string; rol?: string };
}

function extraerUserId(request: AuthenticatedRequest): number {
  if (request.user?.id) {
    return request.user.id;
  }
  throw new UnauthorizedException('Token de autorización requerido');
}

function extraerResponsable(request: AuthenticatedRequest): { userId?: number; userName?: string } {
  return { userId: request.user?.id, userName: request.user?.email };
}

/** `YYYY-MM-DD` o un instante ISO; el servicio decide si es un día completo. */
const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

/** Una fecha mal formada llegaría a PostgreSQL y saldría como 500. */
function validarFecha(valor: string | undefined, campo: 'from' | 'to'): string | undefined {
  if (!valor || !valor.trim()) return undefined;
  const limpio = valor.trim();
  if (!FORMATO_FECHA.test(limpio)) {
    throw new BadRequestException(`${campo} debe ser una fecha válida (YYYY-MM-DD o YYYY-MM-DDTHH:mm:ss)`);
  }
  return limpio;
}

@ApiTags('Órdenes')
@Controller('orders')
export class OrderController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly orderService: OrderService,
    private readonly pdfService: OrderPdfService,
  ) {}

  @Get('count')
  @ApiOperation({ summary: 'Obtener cantidad total de órdenes' })
  contar() {
    return this.orderService.count();
  }

  @Get('export/csv')
  @ApiOperation({ summary: 'Exportar órdenes a CSV (ventas, facturas o todos los pedidos)' })
  @ApiQuery({ name: 'tipo', required: false, enum: ['ventas', 'facturas', 'todos'] })
  async exportarCsv(@Query('tipo') tipo: string, @Res() res: Response) {
    const tipoCsv = tipo === 'facturas' ? 'facturas' : tipo === 'todos' ? 'todos' : 'ventas';
    const csv = await this.orderService.exportarCsv(tipoCsv);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ordenes-${tipoCsv}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  }

  @Get()
  @ApiOperation({ summary: 'Listar órdenes del usuario autenticado (admin ve todas)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'from', required: false, type: String })
  @ApiQuery({ name: 'to', required: false, type: String })
  @ApiQuery({ name: 'userId', required: false, type: Number })
  @ApiQuery({ name: 'q', required: false, type: String, description: 'ID de orden, ID de cliente, nombre o email' })
  obtenerTodas(
    @Req() request: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('userId') userIdQuery?: string,
    @Query('q') q?: string,
  ) {
    const userId = extraerUserId(request);
    const esAdmin = request.user?.rol === 'admin';
    const filtros = {
      status: status?.trim() || undefined,
      from: validarFecha(from, 'from'),
      to: validarFecha(to, 'to'),
      q: q?.trim() || undefined,
    };
    // Un admin puede filtrar por cualquier cliente; un customer solo ve lo suyo.
    const userIdFiltro = esAdmin ? (userIdQuery ? +userIdQuery : undefined) : userId;
    return this.queryBus.execute(
      new ListarOrdenesQuery(
        userIdFiltro,
        page ? +page : undefined,
        limit ? +limit : undefined,
        filtros.status,
        filtros.from,
        filtros.to,
        filtros.q,
      ),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener orden por ID (admin ve cualquiera)' })
  obtenerPorId(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    const userId = extraerUserId(request);
    const esAdmin = request.user?.rol === 'admin';
    return this.queryBus.execute(new ObtenerOrdenQuery(+id, esAdmin ? undefined : userId));
  }

  @RequiereIdempotencia()
  @Post()
  @ApiOperation({ summary: 'Crear nueva orden' })
  crear(
    @Body() dto: CrearOrdenDto,
    @Req() request: AuthenticatedRequest,
    @Headers('x-idempotency-key') idempotencyKey?: string,
  ) {
    const userId = extraerUserId(request);
    return this.commandBus.execute(new CrearOrdenCommand(
      dto.items,
      userId,
      dto.direccionEnvio,
      dto.metodoPago,
      dto.notas,
      dto.currency,
      dto.couponCode,
      dto.discountPercent,
      dto.discountAmount,
      dto.freeShipping,
      dto.tipoEnvio,
      dto.puntoRecogidaId,
      dto.shippingCost,
      idempotencyKey,
    ));
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Actualizar estado de una orden' })
  actualizarEstado(@Param('id') id: string, @Body() dto: ActualizarEstadoOrdenDto, @Req() request: AuthenticatedRequest) {
    return this.commandBus.execute(new ActualizarEstadoCommand(+id, dto.status, extraerResponsable(request)));
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancelar una orden' })
  cancelar(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.commandBus.execute(new ActualizarEstadoCommand(+id, 'cancelled', extraerResponsable(request)));
  }

  @Post(':id/ship')
  @ApiOperation({ summary: 'Marcar orden como enviada con datos de logística (tracking, mensajería, costo)' })
  enviar(@Param('id') id: string, @Body() dto: EnviarOrdenDto, @Req() request: AuthenticatedRequest) {
    return this.orderService.enviarOrden(
      +id,
      {
        trackingNumber: dto.trackingNumber,
        carrier: dto.carrier,
        trackingUrl: dto.trackingUrl,
        shippingCost: dto.shippingCost,
      },
      extraerResponsable(request),
    );
  }

  @Post(':id/deliver')
  @ApiOperation({ summary: 'Marcar orden como entregada' })
  entregar(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.orderService.entregarOrden(+id, extraerResponsable(request));
  }

  @Post(':id/reactivate')
  @ApiOperation({ summary: 'Reactivar orden atascada (pago verificado en EnZona u override manual)' })
  reactivar(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: { force?: boolean; reason?: string } = {},
  ) {
    return this.orderService.reactivarOrden(+id, extraerResponsable(request), {
      force: body?.force === true,
      reason: typeof body?.reason === 'string' ? body.reason : undefined,
    });
  }

  @Post(':id/reactivate/rollback')
  @ApiOperation({ summary: 'Revertir una reactivación fallida al estado original (interno)' })
  revertirReactivacion(
    @Param('id') id: string,
    @Body() body: { status?: string },
    @Req() request: AuthenticatedRequest,
  ) {
    const estadoOriginal = typeof body?.status === 'string' ? body.status.trim() : '';
    if (!estadoOriginal) {
      throw new BadRequestException('Falta el estado original para revertir la reactivación');
    }
    return this.orderService.revertirReactivacion(+id, estadoOriginal, extraerResponsable(request));
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Obtener el historial de estados de una orden' })
  historial(@Param('id') id: string) {
    return this.orderService.obtenerHistorial(+id);
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'Descargar orden como PDF' })
  async descargarPdf(@Param('id') id: string, @Req() request: AuthenticatedRequest, @Res() res: Response) {
    const userId = extraerUserId(request);
    const esAdmin = request.user?.rol === 'admin';
    // Un admin puede emitir el recibo de cualquier orden; un customer solo la suya.
    const orden = esAdmin
      ? await this.orderService.obtenerPorId(+id)
      : await this.orderService.obtenerPorIdYUserId(+id, userId);
    const html = this.pdfService.generarHtmlOrden(orden);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="orden-${orden.id}.html"`);
    res.send(html);
  }
}
