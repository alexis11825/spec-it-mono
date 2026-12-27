import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, LessThan, Repository } from 'typeorm';
import { OdooService } from '@project/odoo-client';
import { RedisService, EventChannels, StreamMessage } from '@project/redis';
import { Order } from '../order.entity';
import { ComprobanteContable, ComprobanteEstado, ComprobanteTipo } from './comprobante-contable.entity';

type DiarioTipo = 'bank' | 'cash';
type DiarioClase = 'sale' | 'misc' | 'bank' | 'cash';

interface LineaFacturaPayload {
  nombre: string;
  productOdooId: number | null;
  quantity: number;
  priceUnit: number;
}

interface PayloadFactura {
  base: number;
  impuesto: number;
  total: number;
  lineas: LineaFacturaPayload[];
}

interface PayloadCobro {
  monto: number;
  diario: DiarioTipo;
  referencia: string | null;
}

interface PayloadEnvio {
  monto: number;
  diario: DiarioTipo;
}

interface PayloadNotaCredito {
  base: number;
  motivo: string;
}

interface ResultadoOdoo {
  model: string;
  odooId: number | null;
  ref: string;
}

const MAX_INTENTOS = 5;
const PRIORIDAD_TIPOS: ComprobanteTipo[] = [
  'factura_venta',
  'cobro',
  'ingreso_envio',
  'costo_venta',
  'nota_credito',
  'reembolso_pago',
  'reverso_envio',
  'reverso_costo_venta',
];

/**
 * Emite los comprobantes contables de una orden en Odoo por JSON-RPC.
 *
 * Odoo es el libro contable; esta clase mantiene en `comprobantes_contables`
 * un registro ligero (estado, odoo_id, reintentos) para idempotencia y
 * auditoría. El stock sigue siendo responsabilidad exclusiva de
 * inventory-service: aquí solo se crean factura, cobro, ingreso de envío,
 * costo de ventas y sus reversos.
 */
@Injectable()
export class ContabilidadSyncService implements OnModuleInit {
  private readonly logger = new Logger(ContabilidadSyncService.name);
  private readonly cache = new Map<string, Promise<any>>();
  private readonly partnerCache = new Map<number, number>();

  constructor(
    @InjectRepository(ComprobanteContable)
    private readonly comprobanteRepo: Repository<ComprobanteContable>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly dataSource: DataSource,
    private readonly odoo: OdooService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.redisService.subscribeStream(
      EventChannels.PAYMENT_COMPLETED,
      'contabilidad-sync',
      (msg) => this.handleStreamMessage('payment.completed', msg),
    );
    await this.redisService.subscribeStream(
      EventChannels.PAYMENT_REFUNDED,
      'contabilidad-sync',
      (msg) => this.handleStreamMessage('payment.refunded', msg),
    );
  }

  // ─── API de consulta / reintento manual ────────────────────────────

  async listarPorOrden(orderId: number): Promise<ComprobanteContable[]> {
    return this.comprobanteRepo.find({
      where: { orderId },
      order: { id: 'ASC' },
    });
  }

  async reintentar(orderId: number, comprobanteId: number): Promise<ComprobanteContable> {
    const fila = await this.comprobanteRepo.findOneBy({ id: comprobanteId });
    if (!fila || fila.orderId !== orderId) {
      throw new NotFoundException(`Comprobante #${comprobanteId} no encontrado para la orden #${orderId}`);
    }
    if (fila.estado === 'sincronizado') {
      return fila;
    }
    await this.comprobanteRepo.update(fila.id, { estado: 'pendiente', intentos: 0, ultimoError: null });
    await this.sincronizarFila({ ...fila, estado: 'pendiente', intentos: 0 });
    return (await this.comprobanteRepo.findOneBy({ id: comprobanteId })) ?? fila;
  }

  /**
   * Estado global de la contabilidad para el panel: conteos por estado y tipo,
   * cobertura de facturas sobre órdenes pagadas y los comprobantes atascados.
   */
  async resumen(): Promise<{
    porEstado: Record<ComprobanteEstado, number>;
    porTipo: Array<{ tipo: string; estado: string; total: number }>;
    ordenesPagadas: number;
    facturasSincronizadas: number;
    ordenesPagadasSinFactura: number[];
    problematicos: Array<{
      id: number;
      orderId: number;
      tipo: string;
      estado: string;
      intentos: number;
      ultimoError: string | null;
      updatedAt: string | null;
    }>;
    ultimaSincronizacion: string | null;
  }> {
    const porEstadoFilas = await this.dataSource.query(
      `SELECT estado, COUNT(*)::int AS total FROM comprobantes_contables GROUP BY estado`,
    );
    const porEstado: Record<ComprobanteEstado, number> = {
      pendiente: 0,
      sincronizado: 0,
      error: 0,
      fallido: 0,
    };
    for (const fila of porEstadoFilas ?? []) {
      if (fila.estado in porEstado) {
        porEstado[fila.estado as ComprobanteEstado] = Number(fila.total ?? 0);
      }
    }

    const porTipoFilas = await this.dataSource.query(
      `SELECT tipo, estado, COUNT(*)::int AS total
         FROM comprobantes_contables
        GROUP BY tipo, estado
        ORDER BY tipo, estado`,
    );

    const [pagadasRow] = await this.dataSource.query(
      `SELECT COUNT(DISTINCT o.id)::int AS total
         FROM orders o
         JOIN payments p ON p.order_id = o.id AND p.status = 'completed'
        WHERE (COALESCE(o.subtotal, 0) - COALESCE(o.discount_amount, 0)) > 0`,
    );

    const [facturasRow] = await this.dataSource.query(
      `SELECT COUNT(DISTINCT c.order_id)::int AS total
         FROM comprobantes_contables c
         JOIN payments p ON p.order_id = c.order_id AND p.status = 'completed'
         JOIN orders o ON o.id = c.order_id
        WHERE c.tipo = 'factura_venta'
          AND c.estado = 'sincronizado'
          AND (COALESCE(o.subtotal, 0) - COALESCE(o.discount_amount, 0)) > 0`,
    );

    const sinFacturaFilas = await this.dataSource.query(
      `SELECT DISTINCT o.id
         FROM orders o
         JOIN payments p ON p.order_id = o.id AND p.status = 'completed'
        WHERE (COALESCE(o.subtotal, 0) - COALESCE(o.discount_amount, 0)) > 0
          AND NOT EXISTS (
            SELECT 1 FROM comprobantes_contables c
             WHERE c.order_id = o.id AND c.tipo = 'factura_venta'
          )
        ORDER BY o.id DESC
        LIMIT 50`,
    );

    const problematicosFilas = await this.dataSource.query(
      `SELECT id, order_id AS "orderId", tipo, estado, intentos,
              ultimo_error AS "ultimoError", updated_at AS "updatedAt"
         FROM comprobantes_contables
        WHERE estado IN ('pendiente', 'error', 'fallido')
        ORDER BY updated_at DESC
        LIMIT 50`,
    );

    const [ultimaRow] = await this.dataSource.query(
      `SELECT MAX(updated_at) AS ultima
         FROM comprobantes_contables
        WHERE estado = 'sincronizado'`,
    );

    return {
      porEstado,
      porTipo: (porTipoFilas ?? []).map((f: any) => ({
        tipo: f.tipo,
        estado: f.estado,
        total: Number(f.total ?? 0),
      })),
      ordenesPagadas: Number(pagadasRow?.total ?? 0),
      facturasSincronizadas: Number(facturasRow?.total ?? 0),
      ordenesPagadasSinFactura: (sinFacturaFilas ?? []).map((f: any) => Number(f.id)),
      problematicos: (problematicosFilas ?? []).map((f: any) => ({
        id: Number(f.id),
        orderId: Number(f.orderId),
        tipo: f.tipo,
        estado: f.estado,
        intentos: Number(f.intentos ?? 0),
        ultimoError: f.ultimoError ?? null,
        updatedAt: f.updatedAt instanceof Date ? f.updatedAt.toISOString() : (f.updatedAt ?? null),
      })),
      ultimaSincronizacion: ultimaRow?.ultima
        ? ultimaRow.ultima instanceof Date
          ? ultimaRow.ultima.toISOString()
          : String(ultimaRow.ultima)
        : null,
    };
  }

  // ─── Eventos ───────────────────────────────────────────────────────

  private async handleStreamMessage(canal: string, msg: StreamMessage): Promise<void> {
    const payload = JSON.parse(msg.payload);
    const orderId = Number(payload.orderId ?? payload.ordenId);
    if (!orderId) {
      this.logger.warn(`${canal} recibido sin orderId — se ignora`);
      return;
    }
    if (canal === 'payment.completed') {
      await this.procesarVenta(orderId, payload);
    } else {
      await this.procesarReembolso(orderId, payload);
    }
  }

  /** Orden pagada: factura de venta, cobro, ingreso de envío y costo de ventas. */
  private async procesarVenta(orderId: number, payload: Record<string, any>): Promise<void> {
    const order = await this.orderRepo.findOne({ where: { id: orderId }, relations: ['items'] });
    if (!order) {
      this.logger.warn(`Orden #${orderId} no encontrada — no se emiten comprobantes`);
      return;
    }

    const pago = await this.obtenerPagoCompletado(orderId);
    const metodo = pago?.method ?? order.metodoPago ?? '';
    const diario = this.diarioDeMetodo(metodo);
    const productos = await this.cargarProductos((order.items ?? []).map((i) => i.productId));

    const base = this.redondear(Number(order.subtotal ?? 0) - Number(order.discountAmount ?? 0));
    const impuesto = this.redondear(base * (this.tasaItbis() / 100));
    const lineas = this.calcularLineasFactura(order, base, productos);
    const envio = this.redondear(Number(order.shippingCost ?? 0));
    const cogs = this.calcularCogs(order, productos);
    const paymentId = pago?.id ?? null;
    const moneda = order.currency || 'CUP';

    const filas: ComprobanteContable[] = [];

    if (base > 0 && lineas.length > 0) {
      const payloadFactura: PayloadFactura = { base, impuesto, total: this.redondear(base + impuesto), lineas };
      filas.push(
        await this.asegurarComprobante(orderId, null, 'factura_venta', base, moneda, payloadFactura),
      );
      if (pago) {
        const payloadCobro: PayloadCobro = {
          monto: base,
          diario,
          referencia: pago.enzona_transaction_id ?? payload.transactionId ?? null,
        };
        filas.push(
          await this.asegurarComprobante(orderId, paymentId, 'cobro', base, moneda, payloadCobro),
        );
      }
    }

    if (envio > 0) {
      filas.push(
        await this.asegurarComprobante(orderId, paymentId, 'ingreso_envio', envio, moneda, {
          monto: envio,
          diario,
        } satisfies PayloadEnvio),
      );
    }

    if (cogs > 0) {
      filas.push(
        await this.asegurarComprobante(orderId, null, 'costo_venta', cogs, moneda, { monto: cogs }),
      );
    }

    for (const fila of this.ordenarFilas(filas)) {
      await this.sincronizarFila(fila);
    }
  }

  /** Pago reembolsado: nota de crédito, reembolso y reversos de envío/COGS. */
  private async procesarReembolso(orderId: number, payload: Record<string, any>): Promise<void> {
    const order = await this.orderRepo.findOne({ where: { id: orderId }, relations: ['items'] });
    if (!order) {
      this.logger.warn(`Orden #${orderId} no encontrada — no se emiten comprobantes de reembolso`);
      return;
    }

    const paymentId = payload.paymentId ? Number(payload.paymentId) : null;
    const pago = paymentId
      ? await this.obtenerPagoPorId(paymentId)
      : await this.obtenerPagoReembolsado(orderId);
    const idPago = pago?.id ?? paymentId;
    const diario = this.diarioDeMetodo(pago?.method ?? order.metodoPago ?? '');
    const productos = await this.cargarProductos((order.items ?? []).map((i) => i.productId));

    const base = this.redondear(Number(order.subtotal ?? 0) - Number(order.discountAmount ?? 0));
    const envio = this.redondear(Number(order.shippingCost ?? 0));
    const cogs = this.calcularCogs(order, productos);
    const moneda = order.currency || 'CUP';
    const motivo = String(payload.reason ?? `Reembolso orden #${orderId}`);

    const filas: ComprobanteContable[] = [];

    const factura = await this.comprobanteRepo.findOneBy({ orderId, tipo: 'factura_venta' });
    if (factura || base > 0) {
      filas.push(
        await this.asegurarComprobante(orderId, idPago, 'nota_credito', base, moneda, {
          base,
          motivo,
        } satisfies PayloadNotaCredito),
      );
    }

    if (base > 0) {
      filas.push(
        await this.asegurarComprobante(orderId, idPago, 'reembolso_pago', base, moneda, {
          monto: base,
          diario,
          referencia: pago?.enzona_transaction_id ?? payload.transactionId ?? null,
        } satisfies PayloadCobro),
      );
    }

    if (envio > 0) {
      filas.push(
        await this.asegurarComprobante(orderId, idPago, 'reverso_envio', envio, moneda, {
          monto: envio,
          diario,
        } satisfies PayloadEnvio),
      );
    }

    if (cogs > 0) {
      filas.push(
        await this.asegurarComprobante(orderId, idPago, 'reverso_costo_venta', cogs, moneda, {
          monto: cogs,
        }),
      );
    }

    for (const fila of this.ordenarFilas(filas)) {
      await this.sincronizarFila(fila);
    }
  }

  // ─── Persistencia de comprobantes (idempotente) ────────────────────

  private async asegurarComprobante(
    orderId: number,
    paymentId: number | null,
    tipo: ComprobanteTipo,
    monto: number,
    moneda: string,
    payload: Record<string, any>,
  ): Promise<ComprobanteContable> {
    await this.dataSource.query(
      `INSERT INTO comprobantes_contables
         (order_id, payment_id, tipo, estado, monto, moneda, payload)
       VALUES ($1, $2, $3, 'pendiente', $4, $5, $6)
       ON CONFLICT DO NOTHING`,
      [orderId, paymentId, tipo, this.redondear(monto), moneda, JSON.stringify(payload)],
    );
    const fila = await this.comprobanteRepo.findOneBy({
      orderId,
      paymentId: paymentId === null ? IsNull() : paymentId,
      tipo,
    });
    if (!fila) {
      throw new Error(`No se pudo registrar el comprobante ${tipo} de la orden #${orderId}`);
    }
    return fila;
  }

  private ordenarFilas(filas: ComprobanteContable[]): ComprobanteContable[] {
    return [...filas].sort((a, b) => {
      const pa = PRIORIDAD_TIPOS.indexOf(a.tipo);
      const pb = PRIORIDAD_TIPOS.indexOf(b.tipo);
      return pa !== pb ? pa - pb : a.id - b.id;
    });
  }

  private async sincronizarFila(fila: ComprobanteContable): Promise<void> {
    if (fila.estado === 'sincronizado') return;

    // La fila en BD puede haber cambiado desde que se leyó (p. ej. otro
    // reintento) — se refresca antes de decidir.
    const actual = (await this.comprobanteRepo.findOneBy({ id: fila.id })) ?? fila;
    if (actual.estado === 'sincronizado') return;

    try {
      const resultado = await this.ejecutarComprobante(actual);
      await this.comprobanteRepo.update(actual.id, {
        estado: 'sincronizado',
        odooModel: resultado.model,
        odooId: resultado.odooId,
        odooRef: resultado.ref,
        ultimoError: null,
      });
      this.logger.log(
        `Comprobante ${actual.tipo} de orden #${actual.orderId} sincronizado en Odoo ` +
          `(${resultado.model} id=${resultado.odooId ?? 'n/a'}, ref=${resultado.ref})`,
      );
    } catch (error: any) {
      const intentos = actual.intentos + 1;
      const estado = intentos >= MAX_INTENTOS ? 'fallido' : 'error';
      const mensaje = String(error?.message ?? error).slice(0, 2000);
      await this.comprobanteRepo.update(actual.id, { estado, intentos, ultimoError: mensaje });
      this.logger.error(
        `Fallo sincronizando comprobante ${actual.tipo} de orden #${actual.orderId} ` +
          `(intento ${intentos}/${MAX_INTENTOS}): ${mensaje}`,
      );
    }
  }

  /** Reintenta los comprobantes pendientes o en error cada 5 minutos. */
  @Cron('*/5 * * * *')
  async reintentarPendientes(): Promise<void> {
    try {
      const filas = await this.comprobanteRepo.find({
        where: { estado: In(['pendiente', 'error']), intentos: LessThan(MAX_INTENTOS) },
        order: { id: 'ASC' },
        take: 200,
      });
      for (const fila of this.ordenarFilas(filas)) {
        await this.sincronizarFila(fila);
      }
    } catch (error: any) {
      this.logger.error(`Error reintentando comprobantes contables: ${error.message}`);
    }
  }

  // ─── Ejecución por tipo ────────────────────────────────────────────

  private async ejecutarComprobante(fila: ComprobanteContable): Promise<ResultadoOdoo> {
    switch (fila.tipo) {
      case 'factura_venta':
        return this.emitirFactura(fila);
      case 'cobro':
        return this.registrarCobro(fila);
      case 'ingreso_envio':
        return this.registrarIngresoEnvio(fila);
      case 'costo_venta':
        return this.registrarCostoVenta(fila);
      case 'nota_credito':
        return this.emitirNotaCredito(fila);
      case 'reembolso_pago':
        return this.registrarReembolso(fila);
      case 'reverso_envio':
        return this.reversarIngresoEnvio(fila);
      case 'reverso_costo_venta':
        return this.reversarCostoVenta(fila);
      default:
        throw new Error(`Tipo de comprobante desconocido: ${fila.tipo}`);
    }
  }

  private async emitirFactura(fila: ComprobanteContable): Promise<ResultadoOdoo> {
    const payload = fila.payload as unknown as PayloadFactura;
    const ref = `ECOMP-FACT-${fila.orderId}`;
    const companyId = await this.resolverCompanyId();
    const ctx = await this.contextoOdoo();

    const existente = await this.odoo.searchRead(
      'account.move',
      [['ref', '=', ref], ['move_type', '=', 'out_invoice'], ['company_id', '=', companyId]],
      ['id', 'state'],
      1,
    );
    if (existente?.length) {
      if (existente[0].state === 'draft') {
        await this.odoo.executeMethod('account.move', 'action_post', [existente[0].id], undefined, ctx);
      }
      return { model: 'account.move', odooId: existente[0].id, ref };
    }

    const order = await this.orderRepo.findOneBy({ id: fila.orderId });
    if (!order) throw new Error(`Orden #${fila.orderId} no encontrada`);

    const partnerId = await this.resolverPartner(order);
    const journalId = await this.resolverDiario('sale');
    const cuentaIngreso = await this.resolverCuenta('7100', 'ODOO_ACCOUNT_INCOME');
    const impuestoId = await this.resolverImpuestoItbisVenta();

    const invoiceLineIds = payload.lineas.map((linea) => [
      0,
      0,
      {
        name: linea.nombre,
        ...(linea.productOdooId ? { product_id: linea.productOdooId } : {}),
        quantity: linea.quantity,
        price_unit: linea.priceUnit,
        account_id: cuentaIngreso,
        tax_ids: [[6, 0, [impuestoId]]],
      },
    ]);

    const creado = await this.odoo.createRecord('account.move', {
      move_type: 'out_invoice',
      partner_id: partnerId,
      invoice_date: this.fechaHoy(),
      journal_id: journalId,
      ref,
      invoice_origin: `ECOM-${fila.orderId}`,
      invoice_line_ids: invoiceLineIds,
    }, ctx);
    await this.odoo.executeMethod('account.move', 'action_post', [creado.id], undefined, ctx);
    return { model: 'account.move', odooId: creado.id, ref };
  }

  private async registrarCobro(fila: ComprobanteContable): Promise<ResultadoOdoo> {
    const payload = fila.payload as unknown as PayloadCobro;
    const facturaId = await this.resolverFacturaId(fila.orderId);
    const memo = `ECOMP-PAY-${fila.orderId}-${fila.paymentId ?? 0}`;
    const companyId = await this.resolverCompanyId();
    const ctx = await this.contextoOdoo({
      active_model: 'account.move',
      active_ids: [facturaId],
      active_id: facturaId,
    });

    const existente = await this.odoo.searchRead(
      'account.payment',
      [['memo', '=', memo], ['company_id', '=', companyId]],
      ['id'],
      1,
    );
    if (existente?.length) {
      return { model: 'account.payment', odooId: existente[0].id, ref: memo };
    }

    const journalId = await this.resolverDiario(payload.diario === 'cash' ? 'cash' : 'bank');
    const wizard = await this.odoo.createRecord(
      'account.payment.register',
      {
        journal_id: journalId,
        amount: payload.monto,
        payment_date: this.fechaHoy(),
        communication: memo,
      },
      ctx,
    );
    await this.odoo.executeMethod('account.payment.register', 'action_create_payments', [wizard.id], undefined, ctx);

    const pago = await this.odoo.searchRead(
      'account.payment',
      [['memo', '=', memo], ['company_id', '=', companyId]],
      ['id'],
      1,
    );
    if (!pago?.length) {
      throw new Error(`No se pudo localizar el cobro ${memo} en Odoo tras registrarlo`);
    }
    return { model: 'account.payment', odooId: pago[0].id, ref: memo };
  }

  private async registrarIngresoEnvio(fila: ComprobanteContable): Promise<ResultadoOdoo> {
    const payload = fila.payload as unknown as PayloadEnvio;
    const ref = `ECOMP-ENVIO-${fila.orderId}`;
    const companyId = await this.resolverCompanyId();
    const ctx = await this.contextoOdoo();

    const existente = await this.odoo.searchRead(
      'account.move',
      [['ref', '=', ref], ['move_type', '=', 'entry'], ['company_id', '=', companyId]],
      ['id', 'state'],
      1,
    );
    if (existente?.length) {
      if (existente[0].state === 'draft') {
        await this.odoo.executeMethod('account.move', 'action_post', [existente[0].id], undefined, ctx);
      }
      return { model: 'account.move', odooId: existente[0].id, ref };
    }

    const journalId = await this.resolverDiario('misc');
    const cuentaDinero = payload.diario === 'cash'
      ? await this.resolverCuenta('1100', 'ODOO_ACCOUNT_CASH')
      : await this.resolverCuenta('1110', 'ODOO_ACCOUNT_BANK');
    const cuentaOtrosIngresos = await this.resolverCuenta('7900', 'ODOO_ACCOUNT_SHIPPING_INCOME');

    const creado = await this.odoo.createRecord('account.move', {
      move_type: 'entry',
      journal_id: journalId,
      date: this.fechaHoy(),
      ref,
      line_ids: [
        [0, 0, {
          name: `Cobro de envío orden #${fila.orderId}`,
          account_id: cuentaDinero,
          debit: payload.monto,
          credit: 0,
        }],
        [0, 0, {
          name: `Ingreso por envío orden #${fila.orderId}`,
          account_id: cuentaOtrosIngresos,
          debit: 0,
          credit: payload.monto,
        }],
      ],
    }, ctx);
    await this.odoo.executeMethod('account.move', 'action_post', [creado.id], undefined, ctx);
    return { model: 'account.move', odooId: creado.id, ref };
  }

  private async registrarCostoVenta(fila: ComprobanteContable): Promise<ResultadoOdoo> {
    return this.crearAsientoSimple(
      fila,
      `ECOMP-COGS-${fila.orderId}`,
      (Number(fila.payload?.monto ?? 0)),
      '5100',
      'ODOO_ACCOUNT_COGS',
      '1300',
      'ODOO_ACCOUNT_INVENTORY',
      `Costo de ventas orden #${fila.orderId}`,
    );
  }

  private async emitirNotaCredito(fila: ComprobanteContable): Promise<ResultadoOdoo> {
    const payload = fila.payload as unknown as PayloadNotaCredito;
    const facturaId = await this.resolverFacturaId(fila.orderId);
    const companyId = await this.resolverCompanyId();
    const ctx = await this.contextoOdoo({
      active_model: 'account.move',
      active_ids: [facturaId],
      active_id: facturaId,
    });

    const existente = await this.odoo.searchRead(
      'account.move',
      [
        ['move_type', '=', 'out_refund'],
        ['company_id', '=', companyId],
        '|',
        ['reversed_entry_id', '=', facturaId],
        ['ref', 'ilike', `ECOMP-FACT-${fila.orderId}`],
      ],
      ['id', 'state'],
      1,
    );
    if (existente?.length) {
      if (existente[0].state === 'draft') {
        await this.odoo.executeMethod('account.move', 'action_post', [existente[0].id], undefined, ctx);
      }
      return { model: 'account.move', odooId: existente[0].id, ref: 'nota_credito' };
    }

    const journalId = await this.resolverDiario('sale');
    const wizard = await this.odoo.createRecord(
      'account.move.reversal',
      {
        journal_id: journalId,
        reason: payload.motivo,
        date: this.fechaHoy(),
        move_ids: [[6, 0, [facturaId]]],
      },
      ctx,
    );
    await this.odoo.executeMethod('account.move.reversal', 'refund_moves', [wizard.id], undefined, ctx);

    const creada = await this.odoo.searchRead(
      'account.move',
      [
        ['move_type', '=', 'out_refund'],
        ['company_id', '=', companyId],
        '|',
        ['reversed_entry_id', '=', facturaId],
        ['ref', 'ilike', `ECOMP-FACT-${fila.orderId}`],
      ],
      ['id', 'state'],
      1,
    );
    if (!creada?.length) {
      throw new Error(`No se pudo localizar la nota de crédito de la orden #${fila.orderId} en Odoo`);
    }
    if (creada[0].state === 'draft') {
      await this.odoo.executeMethod('account.move', 'action_post', [creada[0].id], undefined, ctx);
    }
    return { model: 'account.move', odooId: creada[0].id, ref: 'nota_credito' };
  }

  private async registrarReembolso(fila: ComprobanteContable): Promise<ResultadoOdoo> {
    const payload = fila.payload as unknown as PayloadCobro;
    const companyId = await this.resolverCompanyId();
    const notaCredito = await this.comprobanteRepo.findOneBy({
      orderId: fila.orderId,
      paymentId: fila.paymentId === null ? IsNull() : fila.paymentId,
      tipo: 'nota_credito',
    });
    let notaId = notaCredito?.estado === 'sincronizado' ? notaCredito.odooId : null;
    if (!notaId) {
      const facturaId = await this.resolverFacturaId(fila.orderId);
      const nc = await this.odoo.searchRead(
        'account.move',
        [
          ['move_type', '=', 'out_refund'],
          ['company_id', '=', companyId],
          '|',
          ['reversed_entry_id', '=', facturaId],
          ['ref', 'ilike', `ECOMP-FACT-${fila.orderId}`],
        ],
        ['id'],
        1,
      );
      if (!nc?.length) throw new Error('La nota de crédito aún no está emitida en Odoo');
      notaId = nc[0].id;
    }

    const memo = `ECOMP-REFUND-${fila.orderId}-${fila.paymentId ?? 0}`;
    const ctx = await this.contextoOdoo({
      active_model: 'account.move',
      active_ids: [notaId],
      active_id: notaId,
    });

    const existente = await this.odoo.searchRead(
      'account.payment',
      [['memo', '=', memo], ['company_id', '=', companyId]],
      ['id'],
      1,
    );
    if (existente?.length) {
      return { model: 'account.payment', odooId: existente[0].id, ref: memo };
    }

    const journalId = await this.resolverDiario(payload.diario === 'cash' ? 'cash' : 'bank');
    const wizard = await this.odoo.createRecord(
      'account.payment.register',
      {
        journal_id: journalId,
        amount: payload.monto,
        payment_date: this.fechaHoy(),
        communication: memo,
      },
      ctx,
    );
    await this.odoo.executeMethod('account.payment.register', 'action_create_payments', [wizard.id], undefined, ctx);

    const pago = await this.odoo.searchRead(
      'account.payment',
      [['memo', '=', memo], ['company_id', '=', companyId]],
      ['id'],
      1,
    );
    if (!pago?.length) {
      throw new Error(`No se pudo localizar el reembolso ${memo} en Odoo tras registrarlo`);
    }
    return { model: 'account.payment', odooId: pago[0].id, ref: memo };
  }

  private async reversarIngresoEnvio(fila: ComprobanteContable): Promise<ResultadoOdoo> {
    const payload = fila.payload as unknown as PayloadEnvio;
    const ref = `ECOMP-ENVIO-REV-${fila.orderId}-${fila.paymentId ?? 0}`;
    const companyId = await this.resolverCompanyId();
    const ctx = await this.contextoOdoo();

    const existente = await this.odoo.searchRead(
      'account.move',
      [['ref', '=', ref], ['move_type', '=', 'entry'], ['company_id', '=', companyId]],
      ['id', 'state'],
      1,
    );
    if (existente?.length) {
      if (existente[0].state === 'draft') {
        await this.odoo.executeMethod('account.move', 'action_post', [existente[0].id], undefined, ctx);
      }
      return { model: 'account.move', odooId: existente[0].id, ref };
    }

    const journalId = await this.resolverDiario('misc');
    const cuentaDinero = payload.diario === 'cash'
      ? await this.resolverCuenta('1100', 'ODOO_ACCOUNT_CASH')
      : await this.resolverCuenta('1110', 'ODOO_ACCOUNT_BANK');
    const cuentaOtrosIngresos = await this.resolverCuenta('7900', 'ODOO_ACCOUNT_SHIPPING_INCOME');

    const creado = await this.odoo.createRecord('account.move', {
      move_type: 'entry',
      journal_id: journalId,
      date: this.fechaHoy(),
      ref,
      line_ids: [
        [0, 0, {
          name: `Reverso ingreso por envío orden #${fila.orderId}`,
          account_id: cuentaOtrosIngresos,
          debit: payload.monto,
          credit: 0,
        }],
        [0, 0, {
          name: `Devolución de envío orden #${fila.orderId}`,
          account_id: cuentaDinero,
          debit: 0,
          credit: payload.monto,
        }],
      ],
    }, ctx);
    await this.odoo.executeMethod('account.move', 'action_post', [creado.id], undefined, ctx);
    return { model: 'account.move', odooId: creado.id, ref };
  }

  private async reversarCostoVenta(fila: ComprobanteContable): Promise<ResultadoOdoo> {
    const ref = `ECOMP-COGS-REV-${fila.orderId}-${fila.paymentId ?? 0}`;
    return this.crearAsientoSimple(
      fila,
      ref,
      Number(fila.payload?.monto ?? 0),
      '1300',
      'ODOO_ACCOUNT_INVENTORY',
      '5100',
      'ODOO_ACCOUNT_COGS',
      `Reverso costo de ventas orden #${fila.orderId}`,
    );
  }

  private async crearAsientoSimple(
    fila: ComprobanteContable,
    ref: string,
    monto: number,
    codigoDebito: string,
    envDebito: string,
    codigoCredito: string,
    envCredito: string,
    nombre: string,
  ): Promise<ResultadoOdoo> {
    const companyId = await this.resolverCompanyId();
    const ctx = await this.contextoOdoo();

    const existente = await this.odoo.searchRead(
      'account.move',
      [['ref', '=', ref], ['move_type', '=', 'entry'], ['company_id', '=', companyId]],
      ['id', 'state'],
      1,
    );
    if (existente?.length) {
      if (existente[0].state === 'draft') {
        await this.odoo.executeMethod('account.move', 'action_post', [existente[0].id], undefined, ctx);
      }
      return { model: 'account.move', odooId: existente[0].id, ref };
    }

    const journalId = await this.resolverDiario('misc');
    const cuentaDebito = await this.resolverCuenta(codigoDebito, envDebito);
    const cuentaCredito = await this.resolverCuenta(codigoCredito, envCredito);

    const creado = await this.odoo.createRecord('account.move', {
      move_type: 'entry',
      journal_id: journalId,
      date: this.fechaHoy(),
      ref,
      line_ids: [
        [0, 0, { name: nombre, account_id: cuentaDebito, debit: monto, credit: 0 }],
        [0, 0, { name: nombre, account_id: cuentaCredito, debit: 0, credit: monto }],
      ],
    }, ctx);
    await this.odoo.executeMethod('account.move', 'action_post', [creado.id], undefined, ctx);
    return { model: 'account.move', odooId: creado.id, ref };
  }

  // ─── Datos locales ─────────────────────────────────────────────────

  private async obtenerPagoCompletado(orderId: number): Promise<any | null> {
    const filas = await this.dataSource.query(
      `SELECT id, method, enzona_transaction_id
         FROM payments
        WHERE order_id = $1 AND status = 'completed'
        ORDER BY id DESC
        LIMIT 1`,
      [orderId],
    );
    return filas?.[0] ?? null;
  }

  private async obtenerPagoReembolsado(orderId: number): Promise<any | null> {
    const filas = await this.dataSource.query(
      `SELECT id, method, enzona_transaction_id
         FROM payments
        WHERE order_id = $1 AND status = 'refunded'
        ORDER BY id DESC
        LIMIT 1`,
      [orderId],
    );
    return filas?.[0] ?? null;
  }

  private async obtenerPagoPorId(paymentId: number): Promise<any | null> {
    const filas = await this.dataSource.query(
      `SELECT id, method, enzona_transaction_id, status FROM payments WHERE id = $1`,
      [paymentId],
    );
    return filas?.[0] ?? null;
  }

  private async cargarProductos(
    ids: number[],
  ): Promise<Map<number, { odooId: number | null; costo: number }>> {
    const unicos = [...new Set(ids.filter((id) => Number.isFinite(Number(id))))];
    if (!unicos.length) return new Map();
    const filas = await this.dataSource.query(
      `SELECT id, odoo_id, cost_price FROM products WHERE id = ANY($1)`,
      [unicos],
    );
    return new Map(
      (filas ?? []).map((f: any) => [
        Number(f.id),
        { odooId: f.odoo_id ?? null, costo: Number(f.cost_price ?? 0) },
      ]),
    );
  }

  private async cargarUsuario(userId: number): Promise<any | null> {
    const filas = await this.dataSource.query(
      `SELECT id, nombre, apellido, email, telefono FROM users WHERE id = $1`,
      [userId],
    );
    return filas?.[0] ?? null;
  }

  private calcularLineasFactura(
    order: Order,
    base: number,
    productos: Map<number, { odooId: number | null; costo: number }>,
  ): LineaFacturaPayload[] {
    const items = order.items ?? [];
    if (!items.length || base <= 0) return [];

    const subtotal = items.reduce((s, i) => s + Number(i.price) * Number(i.quantity), 0);
    if (subtotal <= 0) return [];

    let acumulado = 0;
    return items.map((item, idx) => {
      const bruto = Number(item.price) * Number(item.quantity);
      const netoLinea =
        idx === items.length - 1
          ? this.redondear(base - acumulado)
          : this.redondear(bruto * (base / subtotal));
      acumulado = this.redondear(acumulado + netoLinea);
      const quantity = Number(item.quantity);
      const priceUnit = quantity > 0 ? this.redondear6(netoLinea / quantity) : Number(item.price);
      return {
        nombre: item.nombre || `Producto #${item.productId}`,
        productOdooId: productos.get(item.productId)?.odooId ?? null,
        quantity,
        priceUnit,
      };
    });
  }

  private calcularCogs(
    order: Order,
    productos: Map<number, { odooId: number | null; costo: number }>,
  ): number {
    const total = (order.items ?? []).reduce((sum, item) => {
      const costo = productos.get(item.productId)?.costo ?? 0;
      return sum + Number(item.quantity) * costo;
    }, 0);
    return this.redondear(total);
  }

  private diarioDeMetodo(metodo: string): DiarioTipo {
    const m = (metodo ?? '').toLowerCase();
    if (m.startsWith('enzona') || m.startsWith('transfermovil')) return 'bank';
    return 'cash';
  }

  private tasaItbis(): number {
    const raw = this.configService.get<string>('ODOO_ITBIS_RATE', '10');
    if (raw === '' || raw === null || raw === undefined) return 10;
    const tasa = Number(raw);
    return Number.isFinite(tasa) && tasa >= 0 ? tasa : 10;
  }

  private fechaHoy(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private redondear(n: number): number {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  private redondear6(n: number): number {
    return Math.round((Number(n) + Number.EPSILON) * 1e6) / 1e6;
  }

  // ─── Resolución de configuración en Odoo (cacheada) ────────────────

  private cacheado<T>(clave: string, fn: () => Promise<T>): Promise<T> {
    if (!this.cache.has(clave)) {
      const promesa = fn().catch((err) => {
        this.cache.delete(clave);
        throw err;
      });
      this.cache.set(clave, promesa);
    }
    return this.cache.get(clave) as Promise<T>;
  }

  private async resolverPartner(order: Order): Promise<number> {
    const enCache = this.partnerCache.get(order.userId);
    if (enCache) return enCache;

    const usuario = await this.cargarUsuario(order.userId);
    const dir = (order.direccionEnvio ?? {}) as Record<string, any>;
    const nombre =
      [usuario?.nombre, usuario?.apellido].filter(Boolean).join(' ').trim() ||
      dir.nombreDestinatario ||
      `Cliente #${order.userId}`;
    const email: string | null = usuario?.email ?? null;
    const telefono: string | null = dir.telefono || usuario?.telefono || null;
    const vat: string | null = dir.carnetIdentidad || null;

    let encontrado: any[] = [];
    if (email) {
      encontrado = await this.odoo.searchRead('res.partner', [['email', '=', email]], ['id'], 1);
    }
    if (!encontrado.length && vat) {
      encontrado = await this.odoo.searchRead('res.partner', [['vat', '=', vat]], ['id'], 1);
    }
    if (encontrado.length) {
      this.partnerCache.set(order.userId, encontrado[0].id);
      return encontrado[0].id;
    }

    let countryId: number | undefined;
    try {
      const paises = await this.resolverPaisCu();
      if (paises) countryId = paises;
    } catch {
      // El país es opcional; no bloquea la facturación.
    }

    const creado = await this.odoo.createRecord('res.partner', {
      name: nombre,
      ...(email ? { email } : {}),
      ...(telefono ? { phone: telefono } : {}),
      ...(vat ? { vat } : {}),
      ...(countryId ? { country_id: countryId } : {}),
    });
    this.partnerCache.set(order.userId, creado.id);
    return creado.id;
  }

  private resolverPaisCu(): Promise<number | null> {
    return this.cacheado('pais:CU', async () => {
      const paises = await this.odoo.searchRead('res.country', [['code', '=', 'CU']], ['id'], 1);
      return paises?.[0]?.id ?? null;
    });
  }

  private async resolverFacturaId(orderId: number): Promise<number> {
    const factura = await this.comprobanteRepo.findOneBy({ orderId, tipo: 'factura_venta' });
    if (factura?.estado === 'sincronizado' && factura.odooId) return factura.odooId;

    const companyId = await this.resolverCompanyId();
    const encontrada = await this.odoo.searchRead(
      'account.move',
      [['ref', '=', `ECOMP-FACT-${orderId}`], ['move_type', '=', 'out_invoice'], ['company_id', '=', companyId]],
      ['id', 'state'],
      1,
    );
    if (!encontrada?.length) {
      throw new Error(`La factura de la orden #${orderId} aún no está emitida en Odoo`);
    }
    if (encontrada[0].state === 'draft') {
      await this.odoo.executeMethod('account.move', 'action_post', [encontrada[0].id], undefined, await this.contextoOdoo());
    }
    return encontrada[0].id;
  }

  private resolverCuenta(codigo: string, envKey: string): Promise<number> {
    return this.cacheado(`cuenta:${codigo}`, async () => {
      const override = Number(this.configService.get<string>(envKey, '') || 0);
      if (override > 0) return override;
      const companyId = await this.resolverCompanyId();
      const cuentas = await this.odoo.searchRead(
        'account.account',
        [['code', '=', codigo], ['company_ids', 'in', [companyId]]],
        ['id'],
        1,
      );
      if (!cuentas?.length) {
        throw new Error(`Cuenta contable ${codigo} no encontrada en Odoo (compañía ${companyId})`);
      }
      return cuentas[0].id;
    });
  }

  private resolverDiario(clase: DiarioClase): Promise<number> {
    return this.cacheado(`diario:${clase}`, async () => {
      const envKeys: Record<DiarioClase, string> = {
        sale: 'ODOO_JOURNAL_SALE_ID',
        misc: 'ODOO_JOURNAL_MISC_ID',
        bank: 'ODOO_JOURNAL_BANK_ID',
        cash: 'ODOO_JOURNAL_CASH_ID',
      };
      const override = Number(this.configService.get<string>(envKeys[clase], '') || 0);
      if (override > 0) return override;

      const companyId = await this.resolverCompanyId();
      const tipoOdoo = clase === 'misc' ? 'general' : clase;

      // En Odoo hay varios diarios generales por compañía (CABA, EXCH, STJ, MISC):
      // el de asientos manuales es el de código MISC.
      if (clase === 'misc') {
        const misc = await this.odoo.searchRead(
          'account.journal',
          [['company_id', '=', companyId], ['type', '=', 'general'], ['code', '=', 'MISC']],
          ['id'],
          1,
        );
        if (misc?.length) return misc[0].id;
      }

      const diarios = await this.odoo.searchRead(
        'account.journal',
        [['company_id', '=', companyId], ['type', '=', tipoOdoo]],
        ['id'],
        1,
      );
      if (diarios?.length) return diarios[0].id;

      if (clase === 'cash') {
        // Sin diario de caja configurado se usa el banco como cobro electrónico.
        return this.resolverDiario('bank');
      }
      throw new Error(`No hay diario de tipo "${tipoOdoo}" en la compañía ${companyId} de Odoo`);
    });
  }

  /**
   * Compañía sobre la que se contabiliza: la del país fiscal CU (l10n_cu) salvo
   * que ODOO_COMPANY_ID la fije. Odoo puede tener más compañías (p. ej. USD)
   * cuyos diarios se listan antes en search_read, así que no se toma la primera.
   */
  private resolverCompanyId(): Promise<number> {
    return this.cacheado('company', async () => {
      const override = Number(this.configService.get<string>('ODOO_COMPANY_ID', '') || 0);
      if (override > 0) return override;

      const paisCu = await this.resolverPaisCu();
      if (paisCu) {
        const companies = await this.odoo.searchRead(
          'res.company',
          [['account_fiscal_country_id', '=', paisCu]],
          ['id'],
          1,
        );
        if (companies?.length) return companies[0].id;
      }

      const companies = await this.odoo.searchRead('res.company', [], ['id'], 1);
      if (!companies?.length) throw new Error('No hay compañía configurada en Odoo');
      return companies[0].id;
    });
  }

  private async contextoOdoo(extra: Record<string, any> = {}): Promise<Record<string, any>> {
    const companyId = await this.resolverCompanyId();
    return { allowed_company_ids: [companyId], ...extra };
  }

  private resolverImpuestoItbisVenta(): Promise<number> {
    return this.cacheado('impuesto:itbis_sale', async () => {
      const override = Number(this.configService.get<string>('ODOO_TAX_ITBIS_SALE_ID', '') || 0);
      if (override > 0) return override;

      const companyId = await this.resolverCompanyId();
      const companies = await this.odoo.searchRead(
        'res.company',
        [['id', '=', companyId]],
        ['id', 'account_sale_tax_id'],
        1,
      );
      const saleTax = companies?.[0]?.account_sale_tax_id;
      const saleTaxId = Array.isArray(saleTax) ? saleTax[0] : saleTax;
      if (saleTaxId) return Number(saleTaxId);

      const impuestos = await this.odoo.searchRead(
        'account.tax',
        [['company_id', '=', companyId], ['type_tax_use', '=', 'sale'], ['amount', '=', this.tasaItbis()]],
        ['id'],
        1,
      );
      if (!impuestos?.length) {
        throw new Error(`Impuesto ITBIS ${this.tasaItbis()}% de venta no encontrado en Odoo`);
      }
      return impuestos[0].id;
    });
  }
}
