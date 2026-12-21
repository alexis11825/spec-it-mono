import { Injectable, Logger, InternalServerErrorException, NotFoundException, BadRequestException, ConflictException, BadGatewayException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, MoreThanOrEqual, Not, QueryRunner, Repository } from 'typeorm';
import { CrearPagoDto } from './dto/crear-pago.dto';
import { WebhookPagoDto } from './dto/webhook-pago.dto';
import { CrearPagoResponseDto } from './dto/crear-pago-response.dto';
import { WebhookResponseDto } from './dto/webhook-response.dto';
import { Payment, PaymentStatus } from './payment.entity';
import { CircuitBreakerService } from './circuit-breaker.service';
import { OutboxService } from '@project/outbox';
import { RedisService } from '@project/redis';
import { PaymentPollingService } from './payment-polling.service';
import { PaymentsGateway } from './payments.gateway';
import { PaymentVerificationService } from './payment-verification.service';
import { StaticQrPaymentService } from './static-qr-payment.service';
import { mapEnzonaStatus, mapEnzonaStatusOrDefault } from './payment-status.mapper';

// ── Tipos locales ────────────────────────────────────────────────────

interface OdooRecord {
  id: number;
  [key: string]: unknown;
}

interface EnzonaLink {
  rel?: string;
  method?: string;
  href?: string;
}

/**
 * Respuesta de creación de pago de la Payment API.
 * Wallet, Transfermóvil y QR comparten forma, por eso hay una sola interfaz.
 */
interface EnzonaPagoResponse {
  transaction_uuid?: string;
  status_code?: number;
  status_denom?: string;
  description?: string;
  invoice_number?: string;
  merchant_op_id?: string;
  amount?: { total?: string; details?: Record<string, string> };
  items?: Array<Record<string, unknown>>;
  links?: EnzonaLink[];
  error?: boolean;
  mensaje?: string;
  [key: string]: unknown;
}

/**
 * Elemento devuelto por `GET /payment/v1.0.0/payments`.
 * La Payment API incluye los pagos por QR con transaction_code 1504/1505,
 * aunque el `qr_code` de la QRAPI no funcione como identificador en ella.
 */
interface EnzonaPagoListado {
  transaction_uuid?: string;
  merchant_uuid?: string;
  merchant_op_id?: string;
  transaction_code?: string | number;
  transaction_description?: string;
  status_code?: number | string;
  status_denom?: string;
  refunded_amount?: string | number;
  transaction_created_at?: string;
  amount?: { total?: string | number; [key: string]: unknown };
  links?: EnzonaLink[];
  [key: string]: unknown;
}

// ── EnZona shared helpers ───────────────────────────────────────────

/** Normaliza la moneda al formato que EnZona acepta (CUP, CUC, USD). */
function normalizarMoneda(currency?: string): string {
  const c = (currency ?? 'CUP').toUpperCase();
  if (c === 'MLC' || c === 'USD') return 'USD';
  return c;
}

/** Genera un merchant_op_id de exactamente 12 dígitos (requisito EnZona error 4082). */
function generarMerchantOpId(orderId: number): number {
  const r = crypto.randomInt(100000000, 999999999); // 9 dígitos
  return r * 1000 + (orderId % 1000); // 12 dígitos garantizados
}

/** Elimina caracteres que EnZona rechaza (error 4082): '#' y '-'. */
function sanitizeEnzona(s: string): string {
  return s.replace(/#/g, 'No.').replace(/-/g, ' ');
}

/**
 * Calcula los montos del payload de pago (Wallet/Transfermovil/QR).
 * Ajusta shipping para que la suma items+shipping+tax-discount+tip == total.
 * Todos los valores son >= 0.01 (EnZona rechaza 0).
 */
function calcularMontosPago(dto: CrearPagoDto): {
  total: number;
  tax: number;
  discount: number;
  tip: number;
  shipping: number;
  items: Array<{ name: string; description: string; quantity: number; price: number; tax: number }>;
} {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const total = round2(Number(dto.amount));
  const tax = 0.01;
  const discount = round2(Math.max(0.01, dto.discountAmount ?? 0.01));
  const tip = 0.01;
  const itemTotal = round2(total - 0.01 - tax + discount - tip);

  let items: Array<{ name: string; description: string; quantity: number; price: number; tax: number }>;
  if (dto.items && dto.items.length > 0) {
    const rawSubtotal = round2(dto.items.reduce((s, i) => s + Number(i.price) * Number(i.quantity), 0));
    const scale = rawSubtotal > 0 ? itemTotal / rawSubtotal : 1;
    items = dto.items.map((item) => ({
      name: sanitizeEnzona(item.name ?? `Producto ${item.productId}`),
      description: sanitizeEnzona(item.description ?? `Producto ${item.productId}`),
      quantity: Number(item.quantity),
      price: round2(Number(item.price) * scale),
      tax: 0.01,
    }));
  } else {
    items = [{
      name: `Orden ${dto.orderId}`,
      description: `Pago correspondiente a la orden ${dto.orderId}`,
      quantity: 1,
      price: itemTotal,
      tax: 0.01,
    }];
  }

  const itemsSubtotal = round2(items.reduce((sum, item) => sum + item.price * item.quantity, 0));
  const shipping = round2(Math.max(0.01, total - itemsSubtotal - tax + discount - tip));

  return { total, tax, discount, tip, shipping, items };
}

/** Formatea un número a string con 2 decimales (formato requerido por EnZona). */
function f2(n: number): string {
  return n.toFixed(2);
}

// ── EnZona payload mappers ───────────────────────────────────────────

/**
 * Maps a CrearPagoDto to the exact payload structure the EnZona API expects
 * (POST /payment/v1.0.0/payments). Reutiliza {@link calcularMontosPago},
 * {@link normalizarMoneda}, {@link generarMerchantOpId} y {@link sanitizeEnzona}.
 */
function toEnzonaPayload(dto: CrearPagoDto): Record<string, unknown> {
  const { total, tax, discount, tip, shipping, items } = calcularMontosPago(dto);
  const merchantOpId = generarMerchantOpId(dto.orderId);
  const invoiceNumber = merchantOpId + 1;

  return {
    description: dto.description ?? `Pago orden ${dto.orderId}`,
    currency: normalizarMoneda(dto.currency),
    amount: {
      total: f2(total),
      details: { shipping: f2(shipping), tax: f2(tax), discount: f2(discount), tip: f2(tip) },
    },
    items: items.map(i => ({ ...i, price: f2(i.price), tax: f2(i.tax), quantity: i.quantity })),
    merchant_op_id: merchantOpId,
    invoice_number: invoiceNumber,
    return_url: dto.return_url ?? '',
    cancel_url: dto.cancel_url ?? '',
    notify_url: resolverNotifyUrl(),
    terminal_id: Number(process.env.ENZONA_TERMINAL_ID ?? '12121'),
  };
}

/**
 * URL pública a la que EnZona notifica el resultado del pago (webhook
 * servidor-a-servidor). Sin notify_url EnZona no puede avisar al backend y el
 * pago queda a merced del polling, que a su vez exige la referencia de
 * transacción devuelta al crear el pago.
 *
 * Orden de resolución: PAYMENT_WEBHOOK_URL →
 * BACKEND_URL + /api/v1/payments/webhook (ruta publicada por el API Gateway).
 *
 * En runtime `EnvValidatorService` exige una `PAYMENT_WEBHOOK_URL` pública al
 * arrancar (salvo mock de desarrollo), así que este fallback solo cubre tests y
 * el modo mock: no debe usarse para degradar en silencio en producción.
 */
function resolverNotifyUrl(): string {
  const explicit = (process.env.PAYMENT_WEBHOOK_URL ?? '').trim();
  if (explicit) return explicit;

  const base = (process.env.BACKEND_URL ?? 'http://localhost:3000').trim().replace(/\/+$/, '');
  return `${base}/api/v1/payments/webhook`;
}

/** Payload para la QRAPI de EnZona (`POST /qr/v1.0.0/qr/merchant`). */
function toEnzonaQRPayload(dto: CrearPagoDto): Record<string, unknown> {
  const total = f2(Number(dto.amount));
  const currency = normalizarMoneda(dto.currency);
  const description = dto.description ?? `Pago QR orden ${dto.orderId}`;

  // terminal_id del QR: se reutiliza el de Wallet salvo que exista un terminal
  // dedicado. Antes se enviaba "terminal_ecommerce" (inexistente) y las
  // operaciones fallaban en el panel de EnZona.
  const terminalId =
    process.env.ENZONA_QR_TERMINAL_ID ??
    process.env.ENZONA_TERMINAL_ID ??
    '12121';

  return {
    amount: total,
    currency: currency.toLowerCase(),
    description,
    return_url: dto.return_url ?? '',
    notify_url: resolverNotifyUrl(),
    terminal_id: String(terminalId),
    permanent: 0,
  };
}

// ── Transfermovil payload mapper ─────────────────────────────────────

/**
 * Maps a CrearPagoDto to the exact payload structure the Transfermovil API expects.
 * Transfermovil uses the same WSO2 gateway as EnZona, so the payload structure
 * is identical: same amount/details schema, same merchant_op_id constraints,
 * same redirect flow via links[].
 *
 * Key difference: Transfermovil supports `merchant_uuid`, `valid_time` and
 * `username` fields that EnZona doesn't use.
 */
function toTransfermovilPayload(dto: CrearPagoDto): Record<string, unknown> {
  let currency = dto.currency || 'CUP';
  if (currency === 'MLC' || currency === 'USD') {
    currency = 'USD';
  }

  const { total, tax, discount, tip, shipping, items } = calcularMontosPago(dto);
  const merchantOpId = generarMerchantOpId(dto.orderId);
  const invoiceNumber = merchantOpId + 1;

  const f2 = (n: number) => n.toFixed(2);

  const merchantUuid = process.env.TRANSFERMOVIL_MERCHANT_UUID ?? process.env.ENZONA_MERCHANT_UUID ?? '';

  const payload: Record<string, unknown> = {
    description: dto.description ?? `Pago orden ${dto.orderId}`,
    currency,
    amount: {
      total: f2(total),
      details: { shipping: f2(shipping), tax: f2(tax), discount: f2(discount), tip: f2(tip) },
    },
    items: items.map(i => ({ ...i, price: f2(i.price), tax: f2(i.tax), quantity: i.quantity })),
    merchant_op_id: String(merchantOpId),
    invoice_number: String(invoiceNumber),
    return_url: dto.return_url ?? '',
    cancel_url: dto.cancel_url ?? '',
    terminal_id: String(process.env.TRANSFERMOVIL_TERMINAL_ID ?? '12121'),
  };

  if (merchantUuid) {
    payload.merchant_uuid = merchantUuid;
  }

  return payload;
}

/** TTL de los IDs resueltos de Odoo en caché Redis */
const RESOLVED_IDS_TTL = 3600;

/** Estados finales de un pago — ninguna transición posterior es válida */
const ESTADOS_TERMINALES: PaymentStatus[] = ['completed', 'failed', 'refunded'];

/** Códigos de transacción de EnZona para pagos a comercio por QR. */
const CODIGOS_PAGO_QR = ['1504', '1505'];

/** Tolerancia al comparar montos en CUP (evita falsos negativos por decimales). */
const TOLERANCIA_MONTO = 0.001;

// ── Service ──────────────────────────────────────────────────────────

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    private readonly dataSource: DataSource,
    private readonly cb: CircuitBreakerService,
    private readonly outbox: OutboxService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
    private readonly pollingService: PaymentPollingService,
    private readonly paymentsGateway: PaymentsGateway,
    private readonly verificationService: PaymentVerificationService,
    private readonly staticQrService: StaticQrPaymentService,
  ) {}

  /**
   * Obtiene un ID resuelto de Odoo desde caché Redis.
   * Clave: odoo:resolved:{cacheKey}
   * TTL: 1 hora — se invalida automáticamente y también al fallar creación en Odoo.
   */
  private async getResolvedId(cacheKey: string): Promise<number | null> {
    const cached = await this.redisService.get(`odoo:resolved:${cacheKey}`);
    if (cached) {
      return Number(cached);
    }
    return null;
  }

  private async setResolvedId(cacheKey: string, id: number): Promise<void> {
    await this.redisService.set(`odoo:resolved:${cacheKey}`, String(id), RESOLVED_IDS_TTL);
  }

  /**
   * Invalida todos los IDs resueltos de Odoo (útil cuando falla creación en Odoo).
   */
  private async invalidateResolvedIds(): Promise<void> {
    try {
      const keys = await this.redisService.keys('odoo:resolved:*');
      if (keys.length > 0) {
        await this.redisService.del(...keys);
      }
    } catch (err: any) {
      this.logger.warn(`No se pudieron invalidar resolvedIds en Redis: ${err.message}`);
    }
  }

  /**
   * Resuelve un ID de Odoo válido para un modelo dado.
   * 1. Verifica caché Redis (compartido entre instancias).
   * 2. Verifica si el ID configurado existe en Odoo.
   * 3. Si no existe, busca el primer registro activo usando el dominio fallback.
   * 4. Cachea el resultado en Redis con TTL de 1 hora.
   */
  private async resolveOdooId(
    cacheKey: string,
    model: string,
    configKey: string,
    fallbackDomain: unknown[] = [],
  ): Promise<number> {
    // 1. Verificar caché Redis (compartido entre instancias)
    const cachedId = await this.getResolvedId(cacheKey);
    if (cachedId !== null) {
      return cachedId;
    }

    const configuredId = this.configService.get<number>(configKey, 1);

    // 2. Verificar que el ID configurado existe
    try {
      const results = await this.cb.buscarRegistrosOdoo(model, [
        ['id', '=', configuredId],
      ]);
      const record = (results as OdooRecord[])[0];
      if (record?.id) {
        await this.setResolvedId(cacheKey, record.id);
        this.logger.log(`${cacheKey} resuelto: ${record.id} (configurado)`);
        return record.id;
      }
    } catch {
      this.logger.warn(`${cacheKey}=${configuredId} no encontrado en Odoo (${model}), buscando alternativa...`);
    }

    // 3. Buscar cualquier registro válido con el dominio fallback
    try {
      const records = await this.cb.buscarRegistrosOdoo(model, fallbackDomain) as OdooRecord[];
      if (records.length > 0) {
        await this.setResolvedId(cacheKey, records[0].id);
        this.logger.warn(
          `${cacheKey} configurado (${configuredId}) no existe en ${model}. ` +
          `Usando alternativa: ${records[0].id}`,
        );
        return records[0].id;
      }
    } catch {
      this.logger.error(`No se pudo resolver ${cacheKey} desde Odoo (${model})`);
    }

    // 4. Último recurso: usar el configurado (puede fallar al crear el registro)
    await this.setResolvedId(cacheKey, configuredId);
    this.logger.warn(`No se encontró ${model} válido en Odoo. Usando valor configurado: ${configuredId} (puede fallar)`);
    return configuredId;
  }

  /**
   * Estados que representan una intención de cobro viva. Mientras exista una,
   * la orden no debe generar un pago nuevo: se reutiliza. `failed` y `refunded`
   * quedan fuera a propósito, porque permiten reintentar el cobro.
   */
  private static readonly ESTADOS_PAGO_VIVOS: PaymentStatus[] = [
    'pending',
    'pending_verification',
    'completed',
  ];

  /**
   * Pago vivo de la orden (el más reciente), o null si solo hay pagos fallidos
   * o reembolsados. Es la red de seguridad contra el doble cobro: cubre el doble
   * clic, la recarga del navegador y los clientes que no envían
   * `x-idempotency-key` (el interceptor no protege sin cabecera).
   */
  private async buscarPagoVivoPorOrden(orderId: number | null | undefined): Promise<Payment | null> {
    if (!orderId) return null;
    return this.paymentRepo.findOne({
      where: { orderId, status: In(PaymentService.ESTADOS_PAGO_VIVOS) },
      order: { createdAt: 'DESC' },
    });
  }

  async crearPago(payload: CrearPagoDto): Promise<CrearPagoResponseDto> {
    // Pre-check: si hay idempotencyKey, verificar que no exista un pago previo con la misma clave
    if (payload.idempotencyKey) {
      const existingPayment = await this.paymentRepo.findOneBy({
        idempotencyKey: payload.idempotencyKey,
      });
      if (existingPayment && (existingPayment.status === 'failed' || existingPayment.status === 'refunded')) {
        // La clave es estable por orden: si el intento anterior terminó en fallo
        // o reembolso, hay que liberarla para que el reintento pueda tomarla sin
        // violar el UNIQUE. Se deja rastro en metadata del pago liberado.
        const metadata = (existingPayment.metadata ?? {}) as Record<string, unknown>;
        await this.paymentRepo.update(existingPayment.id, {
          idempotencyKey: null,
          metadata: {
            ...metadata,
            releasedIdempotencyKey: payload.idempotencyKey,
            releasedAt: new Date().toISOString(),
          } as Record<string, any>,
        });
        this.logger.log(
          `idempotencyKey=${payload.idempotencyKey} liberada del pago #${existingPayment.id} ` +
          `(${existingPayment.status}) para permitir un reintento`,
        );
      } else if (existingPayment) {
        this.logger.warn(
          `Pago ya existe con idempotencyKey=${payload.idempotencyKey}, paymentId=${existingPayment.id}`,
        );
        return {
          paymentId: existingPayment.id,
          enzonaTransactionId: existingPayment.enzonaTransactionId,
          redirectUrl: existingPayment.redirectUrl,
          qrCode: existingPayment.qrCode,
          status: existingPayment.status,
        };
      }
    }

    // Guard de orden: una sola intención de cobro viva por orden. Si ya existe
    // un pago pendiente, en verificación o completado, se reutiliza en lugar de
    // crear un segundo cobro en EnZona (que no se podría ni registrar en la BD).
    const pagoVivo = await this.buscarPagoVivoPorOrden(payload.orderId);
    if (pagoVivo) {
      // Intención registrada pero todavía sin destino de cobro: está en vuelo.
      // No se devuelve (el checkout la daría por terminada) ni se crea otra.
      if (pagoVivo.status !== 'completed' && !pagoVivo.redirectUrl && !pagoVivo.qrCode) {
        throw new ConflictException(
          `La orden ${pagoVivo.orderId} tiene el pago #${pagoVivo.id} en proceso. Reintente en unos segundos.`,
        );
      }
      if (Number(pagoVivo.amount) !== Number(payload.amount)) {
        this.logger.warn(
          `Orden ${payload.orderId}: se reutiliza el pago #${pagoVivo.id} por ${pagoVivo.amount} ` +
          `aunque la petición traía ${payload.amount} — no se crea un segundo cobro`,
        );
      }
      this.logger.warn(
        `Orden ${payload.orderId} ya tiene el pago #${pagoVivo.id} en estado ${pagoVivo.status}: ` +
        `se reutiliza en lugar de crear otro`,
      );
      return {
        paymentId: pagoVivo.id,
        enzonaTransactionId: pagoVivo.enzonaTransactionId,
        redirectUrl: pagoVivo.redirectUrl,
        qrCode: pagoVivo.qrCode,
        qrImageUrl: ((pagoVivo.metadata ?? {}) as Record<string, unknown>)['qrImageUrl'] as string | null ?? null,
        status: pagoVivo.status,
        idempotent: true,
      };
    }

    // Si el método es Transfermovil, redirigir al flujo manual
    if (payload.method === 'transfermovil') {
      return this.crearPagoTransfermovil(payload);
    }

    // Si el método es QR estático del comercio (sin QRAPI), flujo propio
    if (payload.method === 'enzona_qr_statico') {
      return this.crearPagoQRStatico(payload);
    }

    // Si el método es QR, redirigir al flujo de QR API
    if (payload.method === 'enzona_qr') {
      return this.crearPagoQR(payload);
    }

    const enzonaPayload = toEnzonaPayload(payload);

    // 1️⃣ Registrar la intención ANTES de llamar a EnZona. Si el proceso muere
    // entre la llamada y el guardado, el pago queda igualmente registrado y la
    // conciliación puede cerrarlo; y si dos peticiones entran a la vez, la
    // segunda choca con el UNIQUE en lugar de generar un segundo cobro.
    const pagoNuevo = this.paymentRepo.create({
      orderId: payload.orderId,
      userId: payload.user_id ?? null,
      amount: payload.amount,
      currency: payload.currency || 'CUP',
      method: payload.method || null,
      status: 'pending',
      idempotencyKey: payload.idempotencyKey || null,
      enzonaTransactionId: null,
      redirectUrl: null,
      qrCode: null,
      // `enzonaPayloadSent` guarda los IDs que EnZona reconoce como propios
      // (merchant_op_id e invoice_number) para la conciliación mensual.
      metadata: {
        ...(payload as unknown as Record<string, unknown>),
        enzonaPayloadSent: {
          merchant_op_id: enzonaPayload.merchant_op_id,
          invoice_number: enzonaPayload.invoice_number,
        },
        creation: { state: 'registrando', startedAt: new Date().toISOString() },
      },
    } as Partial<Payment>);

    let intencion: Payment | null = null;
    let enzonaAcepto = false;

    try {
      const { guardado, duplicado } = await this.guardarPagoConIdempotencia(
        pagoNuevo,
        payload.idempotencyKey || null,
      );
      if (duplicado) {
        // Otra petición con la misma clave está en curso: devolver un pago sin
        // destino de cobro haría que el checkout creyera que terminó.
        if (!guardado.redirectUrl && !guardado.qrCode) {
          throw new ConflictException(
            'Ya hay un pago en proceso para esta solicitud. Reintente en unos segundos.',
          );
        }
        return {
          paymentId: guardado.id,
          enzonaTransactionId: guardado.enzonaTransactionId,
          redirectUrl: guardado.redirectUrl,
          qrCode: guardado.qrCode,
          status: guardado.status,
          idempotent: true,
        };
      }

      const pago = guardado;
      intencion = pago;

      this.logger.log(
        `Creando pago EnZona: orderId=${payload.orderId}, method=${payload.method ?? 'enzona'}, ` +
        `amount=${payload.amount}, merchant_op_id=${enzonaPayload.merchant_op_id}, ` +
        `invoice_number=${enzonaPayload.invoice_number}`,
      );

      const respuestaRaw = await this.cb.crearPagoEnzona(enzonaPayload);
      const respuesta = respuestaRaw as EnzonaPagoResponse;

      if (respuesta?.error) {
        this.logger.warn(
          'Circuit breaker activó fallback para creación de pago',
        );
        await this.marcarIntencionFallida(pago, respuesta?.mensaje ?? 'EnZona no disponible');
        return {
          paymentId: pago.id,
          enzonaTransactionId: null,
          redirectUrl: null,
          qrCode: null,
          status: 'failed',
          error: true,
          message: respuesta?.mensaje ?? 'EnZona no disponible',
        };
      }

      // Extract redirect URL from EnZona links array (rel=confirm, method=REDIRECT)
      const redirectLink = respuesta.links?.find(
        (l) => l.rel === 'confirm' || l.method === 'REDIRECT',
      );
      const redirectUrl = redirectLink?.href ?? null;
      const enzonaTransactionId = respuesta.transaction_uuid ?? null;

      // 1.5️⃣ Chequear el status_code devuelto por EnZona al crear el pago
      const estadoCreacion = Number(respuesta?.status_code ?? (respuesta as Record<string, unknown>)?.statusCode);
      const estadoCreacionDenom = String(respuesta?.status_denom ?? (respuesta as Record<string, unknown>)?.status ?? '');
      const statusInicial: PaymentStatus = this.resolverEstadoCreacionEnzona(estadoCreacion, estadoCreacionDenom);
      this.logger.log(
        `EnZona respondió al crear pago: orderId=${payload.orderId}, transactionId=${enzonaTransactionId}, ` +
        `status_code=${estadoCreacion} (${estadoCreacionDenom}) → ${statusInicial}`,
      );

      if (statusInicial === 'failed') {
        this.logger.error(
          `EnZona rechazó la creación del pago (status_code ${estadoCreacion} ${estadoCreacionDenom}) orderId=${payload.orderId}`,
        );
        await this.marcarIntencionFallida(
          pago,
          `EnZona rechazó la creación del pago (status_code ${estadoCreacion})`,
        );
        await this.outbox.guardar('payment.failed', {
          orderId: payload.orderId,
          status: 'failed',
          transactionId: enzonaTransactionId,
          reason: `EnZona rechazó la creación del pago (status_code ${estadoCreacion})`,
        });
        return {
          paymentId: pago.id,
          enzonaTransactionId: null,
          redirectUrl: null,
          qrCode: null,
          status: 'failed',
          error: true,
          message: `EnZona rechazó el pago (status_code ${estadoCreacion})`,
        };
      }

      // 2️⃣ Completar el registro con la respuesta de EnZona
      enzonaAcepto = true;
      await this.confirmarIntencion(pago, {
        enzonaTransactionId,
        redirectUrl,
        status: statusInicial,
      });
      this.logger.log(`Pago creado: orderId=${pago.orderId}, amount=${pago.amount}, paymentId=${pago.id}`);

      // 3️⃣ Guardar referencia en Odoo (con circuit breaker)
      const [currencyId, providerId, partnerId, paymentMethodId] = await Promise.all([
        this.resolveOdooId('currency_id', 'res.currency', 'ODOO_CURRENCY_ID', [['active', '=', true]]),
        this.resolveOdooId('provider_id', 'payment.provider', 'ODOO_PROVIDER_ID', [['state', '=', 'enabled']]),
        this.resolveOdooId('partner_id', 'res.partner', 'ODOO_PARTNER_ID', [['active', '=', true]]),
        this.resolveOdooId('payment_method_id', 'payment.method', 'ODOO_PAYMENT_METHOD_ID', [['active', '=', true]]),
      ]);
      const odooResult = await this.cb.crearRegistroOdoo('payment.transaction', {
        amount: payload.amount,
        currency_id: currencyId,
        state: 'pending',
        provider_id: payload.providerId ?? providerId,
        partner_id: partnerId,
        payment_method_id: paymentMethodId,
        reference: `order_${payload.orderId}`,
      });

      if (odooResult === null || odooResult === undefined) {
        this.logger.warn(
          `No se pudo crear payment.transaction en Odoo para orderId=${payload.orderId}. ` +
          `El circuit breaker activó el fallback. El pago se registró solo localmente.`,
        );
        // Invalidar caché de IDs Odoo para re-buscar en el próximo intento
        await this.invalidateResolvedIds();
      }

      // 4️⃣ Publicar evento vía Outbox → Redis Streams
      await this.outbox.guardar('payment.created', {
        paymentId: pago.id,
        transactionId: enzonaTransactionId,
        payload,
      });

      if (statusInicial === 'completed') {
        // EnZona aceptó el pago en la propia creación → completar de inmediato
        await this.publicarEventoDePago({
          orderId: pago.orderId,
          status: 'completed',
          transactionId: enzonaTransactionId,
          items: payload.items,
          source: 'creacion_pago',
        });
      }

      return {
        paymentId: pago.id,
        enzonaTransactionId,
        redirectUrl,
        qrCode: null,
        status: pago.status,
      };
    } catch (error) {
      if (error instanceof ConflictException) {
        throw error;
      }
      if (intencion && !enzonaAcepto) {
        await this.marcarIntencionFallida(
          intencion,
          error instanceof Error ? error.message : 'Error desconocido al crear el pago',
        );
      } else if (intencion) {
        this.logger.error(
          `Pago #${intencion.id} (orden ${intencion.orderId}) aceptado por EnZona pero no se pudo ` +
          `persistir la transacción; revisar conciliación por merchant_op_id`,
        );
      }
      this.logger.error('Error al crear pago', error);
      throw new InternalServerErrorException('No se pudo crear el pago');
    }
  }

  /**
   * Vuelca en la intención ya registrada los datos que devolvió EnZona
   * (transaction_uuid, redirect y estado) y la marca como confirmada.
   */
  private async confirmarIntencion(
    pago: Payment,
    datos: {
      enzonaTransactionId: string | null;
      redirectUrl: string | null;
      status: PaymentStatus;
      qrCode?: string | null;
      metadataExtra?: Record<string, unknown>;
    },
  ): Promise<void> {
    const metadata = {
      ...(pago.metadata ?? {}),
      ...(datos.metadataExtra ?? {}),
    } as Record<string, unknown>;
    const creation = (metadata.creation ?? {}) as Record<string, unknown>;
    await this.paymentRepo.update(pago.id, {
      enzonaTransactionId: datos.enzonaTransactionId,
      redirectUrl: datos.redirectUrl,
      status: datos.status,
      ...(datos.qrCode !== undefined ? { qrCode: datos.qrCode } : {}),
      metadata: {
        ...metadata,
        creation: { ...creation, state: 'confirmado', confirmedAt: new Date().toISOString() },
      } as Record<string, any>,
    });
    pago.enzonaTransactionId = datos.enzonaTransactionId;
    pago.redirectUrl = datos.redirectUrl;
    pago.status = datos.status;
    if (datos.qrCode !== undefined) pago.qrCode = datos.qrCode;
  }

  /**
   * Cierra como `failed` una intención registrada que no llegó a EnZona. Sin
   * esto la fila quedaría en `pending` y el guard de orden bloquearía el
   * reintento del usuario.
   */
  private async marcarIntencionFallida(pago: Payment, motivo: string): Promise<void> {
    const metadata = (pago.metadata ?? {}) as Record<string, unknown>;
    const creation = (metadata.creation ?? {}) as Record<string, unknown>;
    try {
      await this.paymentRepo.update(pago.id, {
        status: 'failed',
        metadata: {
          ...metadata,
          creation: { ...creation, state: 'failed', failedAt: new Date().toISOString(), motivo },
        } as Record<string, any>,
      });
      pago.status = 'failed';
      this.logger.warn(
        `Intención de pago #${pago.id} (orden ${pago.orderId}) marcada como failed: ${motivo}`,
      );
    } catch (err: any) {
      this.logger.error(
        `No se pudo marcar como failed la intención #${pago.id}: ${err?.message ?? err}`,
      );
    }
  }

  /**
   * Mapea el status_code devuelto por EnZona al CREAR un pago (Wallet/QR) al
   * estado interno, delegando en el mapper unificado {@link mapEnzonaStatusOrDefault}.
   * Codes: 1111 completed · 1112 failed · 1113 pending · 1116/1120/1121/5001/900900/4065
   * pending_verification · desconocido pending (con warning de diagnóstico).
   */
  private resolverEstadoCreacionEnzona(statusCode: number, statusDenom: string): PaymentStatus {
    const status = mapEnzonaStatusOrDefault(statusCode, statusDenom);
    if (Number.isFinite(statusCode) && statusCode !== 0 && mapEnzonaStatus(statusCode, statusDenom) === null) {
      this.logger.warn(
        `status_code desconocido al crear pago EnZona: ${statusCode} (${statusDenom}) — el pago quedará en pending`,
      );
    }
    return status;
  }

  /** Mapea estado interno al estado válido de Odoo payment.transaction */
  private mapearEstadoOdoo(estado: string): string {
    const mapa: Record<string, string> = {
      pending: 'pending',
      completed: 'done',
      failed: 'error',
      refunded: 'cancel',
    };
    return mapa[estado] ?? estado;
  }

  /**
   * Guarda un pago nuevo protegiendo la race condition sobre idempotencyKey:
   * si dos requests concurrentes pasan el pre-check (findOneBy), el segundo
   * INSERT viola la restricción UNIQUE (PostgreSQL 23505). En ese caso se
   * retorna el pago ya existente en lugar de fallar con 500.
   */
  private async guardarPagoConIdempotencia(
    pago: Payment,
    idempotencyKey: string | null,
  ): Promise<{ guardado: Payment; duplicado: boolean }> {
    try {
      await this.paymentRepo.save(pago);
      return { guardado: pago, duplicado: false };
    } catch (err: any) {
      if (err?.code === '23505') {
        // 1) Colisión de idempotency_key (dos peticiones con la misma clave).
        if (idempotencyKey) {
          const existente = await this.paymentRepo.findOneBy({ idempotencyKey });
          if (existente) {
            this.logger.warn(
              `Race condition en creación de pago: idempotencyKey=${idempotencyKey} ` +
              `ya fue usada por paymentId=${existente.id} — retornando pago existente`,
            );
            return { guardado: existente, duplicado: true };
          }
        }
        // 2) Colisión del índice único parcial `ux_payments_order_vivo` (dos
        // peticiones sin clave para la misma orden). Sin este manejo la
        // segunda terminaba en 500 aunque el cobro ya existía.
        const vivo = await this.buscarPagoVivoPorOrden(pago.orderId);
        if (vivo) {
          this.logger.warn(
            `Race condition en creación de pago para orden ${pago.orderId}: ` +
            `ya existe el pago #${vivo.id} (${vivo.status}) — retornando el existente`,
          );
          return { guardado: vivo, duplicado: true };
        }
      }
      throw err;
    }
  }

  async procesarWebhook(
    dto: WebhookPagoDto,
    signature: string,
  ): Promise<WebhookResponseDto> {
    const startTime = Date.now();
    const { transactionId, status, orderId, qrCode } = dto;

    const valido = await this.cb.validarFirmaEnzona(
      JSON.stringify(dto),
      signature,
    );

    if (!valido) {
      await this.pollingService.registrarWebhookEvent({
        transactionId,
        status: 'failed',
        orderId,
        payload: dto as unknown as Record<string, any>,
        signatureValid: false,
        processingTimeMs: Date.now() - startTime,
        errorMessage: 'Firma HMAC no válida',
      });
      // 401, no 500: la firma inválida es un rechazo de autenticación del
      // webhook, no un fallo del servidor. El 500 confundía a EnZona (reintenta
      // durante horas) y a los sistemas de monitoreo.
      throw new UnauthorizedException(
        'Firma del webhook no válida',
      );
    }

    this.logger.log(
      `Webhook EnZona válido: tx=${transactionId ?? '(sin referencia)'}, ` +
      `status=${status}, orderId=${orderId ?? 'N/A'}`,
    );

    // Doble verificación: confirmar y consultar estado real en EnZona antes de actualizar
    let verifiedStatus = status;
    // Búsqueda por referencia de pasarela y, si no hay coincidencia (p. ej. pagos
    // QR que no lograron guardar referencia), por qrCode y por orderId en estado
    // no terminal. Sin este respaldo el webhook se descartaba como
    // "transacción desconocida".
    let pagoPreliminar = transactionId
      ? await this.paymentRepo.findOneBy({ enzonaTransactionId: transactionId })
      : null;

    // QR estático del comercio: el webhook no trae `qr_code` ni `order_id`,
    // sólo `vendor_identity_code`/`merchant_op_id` y el monto. Se intenta
    // asociar por monto + ventana; si no es inequívoco va a la bandeja.
    if (!pagoPreliminar && this.esWebhookQRStatico(dto)) {
      return this.procesarWebhookQRStatico(dto, startTime);
    }

    if (!pagoPreliminar && qrCode) {
      pagoPreliminar = await this.paymentRepo.findOne({
        where: { qrCode, status: Not(In(ESTADOS_TERMINALES)) },
        order: { createdAt: 'DESC' },
      });
      if (pagoPreliminar) {
        this.logger.warn(
          `Webhook QR ${qrCode} correlacionado con pago #${pagoPreliminar.id} por qrCode`,
        );
      }
    }

    if (!pagoPreliminar && orderId != null) {
      pagoPreliminar = await this.paymentRepo.findOne({
        where: { orderId, status: Not(In(ESTADOS_TERMINALES)) },
        order: { createdAt: 'DESC' },
      });
      if (pagoPreliminar) {
        this.logger.warn(
          `Webhook ${transactionId || '(sin referencia)'} sin coincidencia por referencia — ` +
          `asociado al pago #${pagoPreliminar.id} por orderId=${orderId}`,
        );
      }
    }

    // Si el pago no tenía referencia, persistir la que trae el webhook para que
    // el polling y la verificación en EnZona puedan consultarlo.
    if (pagoPreliminar && !pagoPreliminar.enzonaTransactionId && transactionId) {
      await this.paymentRepo.update(pagoPreliminar.id, { enzonaTransactionId: transactionId });
      pagoPreliminar.enzonaTransactionId = transactionId;
      this.logger.log(
        `Pago #${pagoPreliminar.id} enlazado a la referencia ${transactionId} recibida por webhook`,
      );
    }
    
    // ── Verificación del estado real del pago en EnZona ────────────────
    // Pasarela correcta según soporte de EnZona (NO usar PUT /confirm):
    // Wallet: GET /payments/{id} → si 1116 → POST /payments/{id}/complete.
    // QR:     GET /qr/{qr_code} en la QRAPI (y, si expone transaction_uuid
    //         confirmado, se reutiliza el flujo Wallet).
    // Este despacho QR vs Wallet vive en PaymentVerificationService, compartido
    // con el polling y la verificación bajo demanda.
    if (pagoPreliminar && status !== 'failed') {
      verifiedStatus = await this.verificationService.verificarEstado(pagoPreliminar);
    }

    // Actualizar en base de datos
    const pago = pagoPreliminar;
    if (!pago) {
      // Sin pago local no hay transición verificable: no se publica evento.
      // Antes se publicaba payment.completed igualmente, lo que permitía
      // deducciones de stock de pagos no registrados en este sistema.
      this.logger.warn(
        `Webhook para transacción desconocida: ${transactionId} (orderId=${orderId}) — evento no publicado`,
      );
      await this.pollingService.registrarWebhookEvent({
        transactionId,
        status: 'failed',
        orderId,
        payload: dto as unknown as Record<string, any>,
        signatureValid: true,
        processingTimeMs: Date.now() - startTime,
        errorMessage: 'Pago no encontrado en base de datos',
      });
      return { received: true };
    }

    // Validación de ventana temporal
    if (!this.pollingService.validarVentanaTemporal(pago)) {
      await this.pollingService.registrarWebhookEvent({
        transactionId,
        status: 'rejected_window',
        orderId: pago.orderId,
        payload: dto as unknown as Record<string, any>,
        signatureValid: true,
        processingTimeMs: Date.now() - startTime,
        errorMessage: `Webhook fuera de ventana temporal (pago creado hace ${Math.round((Date.now() - pago.createdAt.getTime()) / 60000)} min)`,
      });
      this.logger.warn(`Webhook rechazado por ventana temporal para pago #${pago.id}`);
      return { received: true };
    }

    // Transición de estado atómica + Outbox en la MISMA transacción: o el pago
    // cambia de estado y el evento queda registrado, o no pasa nada. Así nunca
    // se publica payment.completed sin la transición persistida (ni al revés) y
    // dos webhooks idénticos producen un solo evento.
    const meta = pago.metadata as Record<string, unknown> | undefined;
    const paymentItems = meta?.items
      ?? (meta?.payload as Record<string, unknown> | undefined)?.items;

    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    let aplicado = false;
    try {
      const resultado = await qr.manager
        .createQueryBuilder()
        .update(Payment)
        .set({
          status: verifiedStatus as PaymentStatus,
          webhookReceivedAt: new Date(),
          metadata: { ...pago.metadata, webhookRaw: dto } as Record<string, any>,
        })
        .where('id = :id AND status NOT IN (:...terminales)', {
          id: pago.id,
          terminales: ESTADOS_TERMINALES,
        })
        .execute();

      aplicado = (resultado.affected ?? 0) > 0;
      if (aplicado) {
        await this.guardarEventoDePagoTransaccional(qr, {
          orderId,
          status: verifiedStatus,
          transactionId,
          items: paymentItems,
        });
      }
      await qr.commitTransaction();
    } catch (err) {
      await qr.rollbackTransaction();
      throw err;
    } finally {
      await qr.release();
    }

    if (!aplicado) {
      this.logger.warn(
        `Pago #${pago.id} (txId=${transactionId}) ya estaba en estado terminal — webhook duplicado ignorado`,
      );
      await this.pollingService.registrarWebhookEvent({
        transactionId,
        status: 'duplicate',
        orderId: pago.orderId,
        payload: dto as unknown as Record<string, any>,
        signatureValid: true,
        processingTimeMs: Date.now() - startTime,
        errorMessage: 'Webhook duplicado: pago ya en estado terminal',
      });
      return { received: true };
    }

    // Reflejar el nuevo estado en memoria para los pasos siguientes
    pago.status = verifiedStatus as PaymentStatus;
    pago.metadata = { ...pago.metadata, webhookRaw: dto as unknown as Record<string, unknown> };

    // Actualizar en Odoo: buscar transaction por reference y actualizar estado
    try {
      const odooState = this.mapearEstadoOdoo(status);
      const ref = `order_${orderId}`;
      const txResults = await this.cb.buscarRegistrosOdoo('payment.transaction', [
        ['reference', '=', ref],
      ]) as OdooRecord[];
      const tx = txResults[0];
      if (tx?.id) {
        await this.cb.actualizarRegistroOdoo('payment.transaction', tx.id, {
          state: odooState,
        });
        this.logger.log(`Odoo payment.transaction ${tx.id} actualizado a state=${odooState} (interno: ${status})`);
      } else {
        this.logger.warn(`No se encontró payment.transaction con reference=${ref} en Odoo`);
      }
    } catch (err) {
      this.logger.warn('No se pudo actualizar payment.transaction en Odoo', err);
    }

    // Notificar al frontend vía WebSocket en tiempo real
    if (verifiedStatus === 'completed' || verifiedStatus === 'failed') {
      try {
        this.paymentsGateway.notificarPagoCompletado(pago?.orderId ?? orderId, verifiedStatus);
      } catch (err) {
        this.logger.warn(`No se pudo emitir WebSocket para orderId=${pago?.orderId ?? orderId}: ${err instanceof Error ? err.message : err}`);
      }
    }

    // Registrar evento de webhook exitoso
    await this.pollingService.registrarWebhookEvent({
      transactionId,
      status: 'processed',
      orderId: pago?.orderId ?? orderId,
      payload: dto as unknown as Record<string, any>,
      signatureValid: true,
      processingTimeMs: Date.now() - startTime,
    });

    this.logger.log(
      `Webhook procesado: paymentId=${pago?.id ?? 'N/A'}, orderId=${pago?.orderId ?? orderId}, ` +
      `tx=${transactionId}, status=${status} → ${verifiedStatus}`,
    );
    return { received: true };
  }

  // ── QR estático del comercio (sin QRAPI) ───────────────────────────

  /**
   * ¿El webhook corresponde al QR estático del comercio?
   *
   * El QR dinámico (QRAPI) siempre trae `qr_code`, así que se descarta. El
   * estático se reconoce por `vendor_identity_code` y, si está configurado,
   * por coincidir con `ENZONA_STATIC_QR_VENDOR_ID`.
   */
  private esWebhookQRStatico(dto: WebhookPagoDto): boolean {
    const raw = (dto.rawPayload ?? {}) as Record<string, unknown>;
    const vendor = String(raw.vendor_identity_code ?? '').trim();
    const merchantOp = String(raw.merchant_op_id ?? '').trim();
    const qrCodeRaw = String(raw.qr_code ?? '').trim();
    const configurado = (process.env.ENZONA_STATIC_QR_VENDOR_ID ?? '').trim();

    if (qrCodeRaw) return false;
    if (configurado && (vendor === configurado || merchantOp === configurado)) return true;
    return !!vendor;
  }

  /**
   * Busca el pago pendiente del QR estático que corresponde al monto recibido.
   * Solo devuelve una coincidencia cuando es inequívoca (exactamente una).
   * El QR estático no lleva `order_id`, así que monto + ventana temporal es la
   * única correlación automática posible.
   */
  private async resolverPagoQRStatico(
    monto: number | null,
    moneda: string | null,
  ): Promise<Payment | null> {
    if (monto == null || !Number.isFinite(monto) || monto <= 0) return null;

    const ventanaConfig = Number(process.env.ENZONA_STATIC_QR_WINDOW_MINUTES ?? 60);
    const ventanaMin = Number.isFinite(ventanaConfig) && ventanaConfig > 0 ? ventanaConfig : 60;
    const desde = new Date(Date.now() - ventanaMin * 60_000);

    const candidatos = await this.paymentRepo.find({
      where: {
        method: 'enzona_qr_statico',
        status: In(['pending', 'pending_verification']),
        enzonaTransactionId: IsNull(),
        createdAt: MoreThanOrEqual(desde),
      },
      order: { createdAt: 'DESC' },
    });

    const coincidencias = candidatos.filter((p) => {
      if (Math.abs(Number(p.amount) - monto) >= TOLERANCIA_MONTO) return false;
      if (moneda && normalizarMoneda(p.currency) !== moneda) return false;
      return true;
    });

    if (coincidencias.length === 1) return coincidencias[0];
    if (coincidencias.length > 1) {
      this.logger.warn(
        `Webhook QR estático: ${coincidencias.length} órdenes pendientes por ${monto} ${moneda ?? ''} — no se puede asociar automáticamente`,
      );
    }
    return null;
  }

  /**
   * Procesa un webhook del QR estático: asocia la transacción al pago de la
   * orden (claim atómico), verifica en EnZona y finaliza con el flujo
   * compartido. Si no hay coincidencia inequívoca, lo deja en la bandeja de
   * conciliación para asignación manual.
   */
  private async procesarWebhookQRStatico(
    dto: WebhookPagoDto,
    startTime: number,
  ): Promise<WebhookResponseDto> {
    const raw = (dto.rawPayload ?? {}) as Record<string, unknown>;
    const transactionId = String(dto.transactionId ?? '').trim();
    const vendorIdentityCode = String(raw.vendor_identity_code ?? '').trim() || null;
    const merchantOpId = String(raw.merchant_op_id ?? '').trim() || null;
    const montoWebhook = dto.amount != null && Number.isFinite(Number(dto.amount))
      ? Number(dto.amount)
      : null;
    const moneda = raw.currency != null ? normalizarMoneda(String(raw.currency)) : null;

    if (!transactionId) {
      this.logger.warn('Webhook QR estático sin transaction_id — no se puede registrar');
      await this.pollingService.registrarWebhookEvent({
        transactionId: '',
        status: 'failed',
        payload: raw,
        signatureValid: true,
        processingTimeMs: Date.now() - startTime,
        errorMessage: 'Webhook QR estático sin transaction_id',
      });
      return { received: true };
    }

    const pago = await this.resolverPagoQRStatico(montoWebhook, moneda);

    if (!pago) {
      await this.staticQrService.registrarRecibido({
        transactionId,
        amount: montoWebhook,
        currency: moneda ?? 'CUP',
        vendorIdentityCode,
        merchantOpId,
        rawPayload: raw,
      });
      this.logger.warn(
        `Webhook QR estático ${transactionId} (monto ${montoWebhook ?? 'desconocido'}) sin coincidencia única — enviado a la bandeja de conciliación`,
      );
      await this.pollingService.registrarWebhookEvent({
        transactionId,
        status: 'processed',
        payload: raw,
        signatureValid: true,
        processingTimeMs: Date.now() - startTime,
        errorMessage: 'QR estático sin coincidencia: en bandeja de conciliación',
      });
      return { received: true };
    }

    // Claim atómico: solo un webhook puede quedarse con el pago pendiente.
    const claim = await this.paymentRepo
      .createQueryBuilder()
      .update(Payment)
      .set({ enzonaTransactionId: transactionId, webhookReceivedAt: new Date() })
      .where('id = :id AND enzona_transaction_id IS NULL', { id: pago.id })
      .execute();

    if ((claim.affected ?? 0) === 0) {
      await this.staticQrService.registrarRecibido({
        transactionId,
        amount: montoWebhook,
        currency: moneda ?? pago.currency,
        vendorIdentityCode,
        merchantOpId,
        rawPayload: raw,
      });
      this.logger.warn(
        `Webhook QR estático ${transactionId}: el pago #${pago.id} ya fue reclamado por otra transacción`,
      );
      return { received: true };
    }

    pago.enzonaTransactionId = transactionId;

    const verificado = await this.verificationService.verificarEstado(pago);
    const statusFinal: PaymentStatus =
      verificado === 'completed' || verificado === 'failed' ? verificado : 'pending_verification';

    if (statusFinal !== 'pending_verification') {
      await this.verificationService.finalizar(pago, statusFinal, {
        source: 'webhook_qr_statico',
        items: (pago.metadata as Record<string, unknown> | undefined)?.['items'],
      });
    }

    await this.staticQrService.registrarRecibido({
      transactionId,
      amount: montoWebhook,
      currency: moneda ?? pago.currency,
      vendorIdentityCode,
      merchantOpId,
      rawPayload: raw,
      status: 'assigned',
      paymentId: pago.id,
      orderId: pago.orderId,
    });

    await this.pollingService.registrarWebhookEvent({
      transactionId,
      status: 'processed',
      orderId: pago.orderId,
      payload: raw,
      signatureValid: true,
      processingTimeMs: Date.now() - startTime,
    });

    this.logger.log(
      `Webhook QR estático ${transactionId} asociado a la orden ${pago.orderId} (pago #${pago.id}) → ${statusFinal}`,
    );
    return { received: true };
  }

  private static readonly QR_STATICO_CACHE_KEY = 'enzona:qr:statico:config';
  private static readonly QR_STATICO_CACHE_TTL = 86400;

  /**
   * Obtiene (y cachea) el QR estático del comercio. Es el mismo código para
   * todas las ventas: el cliente introduce el monto en la app EnZona.
   */
  private async obtenerConfigQRStatico(forzar = false): Promise<{
    qrCodeData: string | null;
    qrImageUrl: string | null;
    vendorIdentityCode: string | null;
  }> {
    if (!forzar) {
      const cacheado = await this.redisService.get(PaymentService.QR_STATICO_CACHE_KEY);
      if (cacheado) {
        try {
          const config = JSON.parse(cacheado);
          if (config?.qrCodeData || config?.qrImageUrl) return config;
        } catch {
          this.logger.warn('Caché del QR estático corrupta — se regenera');
        }
      }
    }

    const fundingSourceUuid = (process.env.ENZONA_FUNDING_SOURCE_UUID ?? '').trim();
    const vendorIdentityCodeEnv = (process.env.ENZONA_STATIC_QR_VENDOR_ID ?? '').trim();
    if (!fundingSourceUuid) {
      // El QR impreso del comercio ya existe: su contenido es el
      // vendor_identity_code, así que se sirve sin consultar a EnZona.
      if (vendorIdentityCodeEnv) {
        this.logger.log(
          'ENZONA_FUNDING_SOURCE_UUID no configurada — se usa el QR del comercio de ENZONA_STATIC_QR_VENDOR_ID',
        );
        return {
          qrCodeData: vendorIdentityCodeEnv,
          qrImageUrl: null,
          vendorIdentityCode: vendorIdentityCodeEnv,
        };
      }
      throw new ServiceUnavailableException(
        'QR estático no configurado: falta ENZONA_FUNDING_SOURCE_UUID (o ENZONA_STATIC_QR_VENDOR_ID)',
      );
    }

    const respuesta = await this.cb.obtenerQRComercioEnzona({
      fundingSourceUuid,
      vendorIdentityCode: process.env.ENZONA_STATIC_QR_VENDOR_ID || undefined,
      description: process.env.ENZONA_STATIC_QR_DESCRIPTION ?? 'Venta por QR estático',
      currency: process.env.ENZONA_STATIC_QR_CURRENCY ?? 'CUP',
      paymentPassword: process.env.ENZONA_STATIC_QR_PASSWORD || undefined,
    });

    if (!respuesta || respuesta['error']) {
      const detalle = typeof respuesta?.['detalle'] === 'string' ? respuesta['detalle'] : null;
      throw new ServiceUnavailableException(
        detalle
          ? `EnZona no devolvió el QR estático del comercio: ${detalle}`
          : 'EnZona no devolvió el QR estático del comercio (circuito abierto o respuesta inválida)',
      );
    }

    const config = {
      qrCodeData: (respuesta['qrCodeData'] ?? respuesta['qr_code_data'] ?? respuesta['qr_code'] ?? null) as string | null,
      qrImageUrl: (respuesta['qrImageUrl'] ?? respuesta['qr_image_url'] ?? null) as string | null,
      vendorIdentityCode: (respuesta['vendorIdentityCode'] ?? respuesta['vendor_identity_code'] ?? null) as string | null,
    };

    if (!config.qrCodeData && !config.qrImageUrl) {
      throw new InternalServerErrorException(
        'EnZona no devolvió ni el código ni la imagen del QR estático del comercio',
      );
    }

    await this.redisService.set(
      PaymentService.QR_STATICO_CACHE_KEY,
      JSON.stringify(config),
      PaymentService.QR_STATICO_CACHE_TTL,
    );
    return config;
  }

  /** Configuración pública (admin) del QR estático para imprimir en el local. */
  async obtenerConfiguracionQRStatico(): Promise<{
    qrCodeData: string | null;
    qrImageUrl: string | null;
    vendorIdentityCode: string | null;
  }> {
    return this.obtenerConfigQRStatico();
  }

  /**
   * Publica el evento de pago en el canal correcto según el estado verificado:
   * - 'completed' → payment.completed (la orden transiciona a pagada)
   * - 'failed'    → payment.failed (la orden se cancela y se libera el stock)
   * - otros       → sin evento de orden (estados que no definen el destino de la orden)
   */
  private async publicarEventoDePago(params: {
    orderId: number;
    status: string;
    transactionId: string | null;
    items?: unknown;
    source?: string;
  }): Promise<void> {
    const payload: Record<string, unknown> = {
      orderId: params.orderId,
      status: params.status,
      transactionId: params.transactionId,
      items: params.items,
    };
    if (params.source) payload.source = params.source;

    if (params.status === 'completed') {
      await this.outbox.guardar('payment.completed', payload);
    } else if (params.status === 'failed') {
      await this.outbox.guardar('payment.failed', {
        ...payload,
        reason: 'Pago reportado como fallido por la pasarela',
      });
    } else {
      this.logger.warn(
        `Pago ${params.transactionId} en estado "${params.status}" — no se publica evento de orden`,
      );
    }
  }

  /**
   * Igual que {@link publicarEventoDePago}, pero escribe el mensaje en el
   * Outbox dentro de la transacción que cambia el estado del pago. Es la
   * garantía de "exactamente un evento por transición" del webhook.
   */
  private async guardarEventoDePagoTransaccional(
    qr: QueryRunner,
    params: {
      orderId: number;
      status: string;
      transactionId: string | null;
      items?: unknown;
    },
  ): Promise<void> {
    const payload: Record<string, unknown> = {
      orderId: params.orderId,
      status: params.status,
      transactionId: params.transactionId,
      items: params.items,
    };

    if (params.status === 'completed') {
      await this.outbox.guardarTransaccional(qr, 'payment.completed', payload);
    } else if (params.status === 'failed') {
      await this.outbox.guardarTransaccional(qr, 'payment.failed', {
        ...payload,
        reason: 'Pago reportado como fallido por la pasarela',
      });
    } else {
      this.logger.warn(
        `Pago ${params.transactionId} en estado "${params.status}" — sin evento de orden`,
      );
    }
  }

  /**
   * Transición `completed → refunded` + `payment.refunded` en una sola
   * transacción. El reembolso real en EnZona ya ocurrió antes de llamar aquí,
   * así que un fallo a mitad no puede dejar el dinero devuelto sin evento: o se
   * registran ambos o ninguno (y el operador puede reintentar el reflejo).
   */
  private async transicionarAReembolsadoYPublicar(
    paymentId: number,
    cambios: Partial<Payment>,
    payload: Record<string, unknown>,
  ): Promise<void> {
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    let aplicado = false;
    try {
      const resultado = await qr.manager
        .createQueryBuilder()
        .update(Payment)
        .set(cambios as Record<string, unknown>)
        .where('id = :id AND status = :status', { id: paymentId, status: 'completed' })
        .execute();

      aplicado = (resultado.affected ?? 0) > 0;
      if (aplicado) {
        await this.outbox.guardarTransaccional(qr, 'payment.refunded', payload);
      }
      await qr.commitTransaction();
    } catch (err) {
      await qr.rollbackTransaction();
      throw err;
    } finally {
      await qr.release();
    }

    if (!aplicado) {
      throw new ConflictException(
        'El pago cambió de estado mientras se procesaba el reembolso. Verifica el estado actual antes de reintentar.',
      );
    }
  }

  /**
   * Verifica en EnZona si el pago de una orden está realmente pagado.
   * Solo lectura: no cambia ningún estado. Lo usa el gateway antes de
   * reactivar una orden cancelada.
   */
  async verificarPagoParaReactivacion(orderId: number): Promise<{
    verified: boolean;
    paymentStatus: PaymentStatus | null;
    alreadyPaid: boolean;
    reason: string | null;
  }> {
    // Lectura directa: la verificación de reactivación NO debe disparar la
    // verificación bajo demanda de obtenerPorOrden (que puede finalizar el pago
    // y publicar eventos antes de que el admin confirme la reactivación).
    const pago = await this.paymentRepo.findOneBy({ orderId });
    if (!pago) {
      throw new NotFoundException(`No existe pago asociado a la orden ${orderId}`);
    }
    if (pago.status === 'completed') {
      return { verified: true, paymentStatus: 'completed', alreadyPaid: true, reason: null };
    }

    const estado = await this.verificationService.verificarEstado(pago);
    if (estado === 'completed') {
      return { verified: true, paymentStatus: 'completed', alreadyPaid: false, reason: null };
    }

    const reason = estado === null
      ? 'EnZona no pudo confirmar el pago (QR sin status_code). No se puede reactivar automáticamente.'
      : `EnZona reporta el pago como "${estado}". Solo se reactiva si está pagado.`;
    return { verified: false, paymentStatus: estado, alreadyPaid: false, reason };
  }

  /**
   * Completa un pago verificado en EnZona (o forzado manualmente por un admin)
   * y publica payment.completed para que inventory-service re-deduzca stock
   * (local + Odoo) y el saga de órdenes complete confirmed → paid. Si el pago
   * ya estaba completado solo re-publica el evento: inventory deduplica por
   * orderId:transactionId.
   *
   * `force` omite la verificación en EnZona: lo usa el panel cuando soporte de
   * EnZona confirmó un pago que la API no refleja. Queda auditado en metadata.
   */
  async reactivarPago(
    orderId: number,
    opciones?: {
      force?: boolean;
      reason?: string;
      actor?: { userId?: number; userName?: string };
    },
  ): Promise<{ paymentId: number; orderId: number; status: PaymentStatus }> {
    const force = opciones?.force === true;
    // Lectura directa: obtenerPorOrden dispara verificación bajo demanda y puede
    // publicar payment.completed/failed antes de que este flujo decida y guarde.
    const pago = await this.paymentRepo.findOneBy({ orderId });
    if (!pago) {
      throw new NotFoundException(`No existe pago asociado a la orden ${orderId}`);
    }

    if (pago.status !== 'completed') {
      if (!force) {
        // Re-verificación en el momento de la mutación: no confiar solo en la
        // verificación previa hecha por el gateway.
        const estado = await this.verificationService.verificarEstado(pago);
        if (estado !== 'completed') {
          throw new ConflictException(
            estado === null
              ? 'EnZona no pudo confirmar el pago (QR sin status_code). No se puede reactivar.'
              : `EnZona reporta el pago como "${estado}". No se puede reactivar.`,
          );
        }
      } else {
        this.logger.warn(
          `Pago #${pago.id} (orderId=${orderId}) forzado a completed por ` +
            `${opciones?.actor?.userName ?? opciones?.actor?.userId ?? 'admin'} — motivo: ${opciones?.reason ?? 'sin motivo'}`,
        );
      }

      pago.status = 'completed';
      pago.metadata = {
        ...(pago.metadata ?? {}),
        lastVerification: force
          ? {
              source: 'admin_manual_override',
              at: new Date().toISOString(),
              reason: opciones?.reason ?? null,
              actor: opciones?.actor ?? null,
            }
          : { source: 'admin_reactivation', at: new Date().toISOString() },
      };
      await this.paymentRepo.save(pago);
      this.logger.log(`Pago #${pago.id} reactivado (orderId=${orderId}): estado → completed`);
    }

    const source = force ? 'admin_manual_override' : 'admin_reactivation';
    const items = this.extraerItemsDePago(pago);
    await this.publicarEventoDePago({
      orderId,
      status: 'completed',
      transactionId: pago.enzonaTransactionId,
      items,
      source,
    });
    this.paymentsGateway.notificarPagoCompletado(orderId, 'completed');

    return { paymentId: pago.id, orderId, status: 'completed' };
  }

  /**
   * Obtiene el pago de una orden. Si está en un estado NO terminal
   * (`pending` / `pending_verification`), dispara una verificación bajo demanda
   * contra EnZona (Wallet o QR) para no depender únicamente del webhook o del cron.
   * El throttle Redis del servicio de verificación evita ráfagas si el usuario
   * refresca la página repetidamente.
   */
  async obtenerPorOrden(orderId: number): Promise<Payment | null> {
    const pago = await this.paymentRepo.findOneBy({ orderId });
    if (!pago) return null;

    if (pago.status === 'pending' || pago.status === 'pending_verification') {
      try {
        const nuevoStatus = await this.verificationService.verificarEstado(pago);
        if (nuevoStatus !== pago.status) {
          const { transitionApplied } = await this.verificationService.finalizar(pago, nuevoStatus, {
            source: 'on_demand_verification',
            items: (pago.metadata as Record<string, unknown> | undefined)?.items,
          });
          if (transitionApplied) {
            pago.status = nuevoStatus;
          } else {
            return this.paymentRepo.findOneBy({ orderId });
          }
        }
      } catch (err) {
        this.logger.warn(
          `Verificación bajo demanda falló para orden ${orderId}: ${err instanceof Error ? err.message : err}`,
        );
      }
    }

    return pago;
  }

  // ── Reembolso / Refund ──────────────────────────────────────

  /**
   * Solicita un reembolso de pago en EnZona (POST /payments/{transaction_uuid}/refund).
   *
   * Reglas:
   * - Solo se reembolsan pagos en estado 'completed'.
   * - EnZona necesita el `transaction_uuid` que devolvió al crear el pago;
   *   nunca el id local de la base de datos.
   * - Los pagos por QR también se reembolsan con la Payment API: la QRAPI no
   *   expone devoluciones, pero el pago QR sí aparece en `GET /payments` con su
   *   propio `transaction_uuid` (transaction_code 1504). Si el pago local no lo
   *   tiene guardado, se reconcilia contra EnZona antes de reembolsar.
   * - Si EnZona rechaza o falla el reembolso, el pago local NO cambia y se
   *   devuelve un error para que el administrador pueda reintentar.
   * - El cambio a 'refunded' es atómico: `WHERE status = 'completed'` exige
   *   que siga completado (protege contra dobles reembolsos y carreras con
   *   webhooks tardíos).
   */
  async refund(
    paymentId: number,
    options?: { reason?: string },
  ): Promise<{ payment: Payment; refunded: boolean }> {
    const pago = await this.paymentRepo.findOneBy({ id: paymentId });
    if (!pago) {
      throw new NotFoundException(`Pago #${paymentId} no encontrado`);
    }
    if (pago.status === 'refunded') {
      throw new ConflictException('El pago ya fue reembolsado');
    }
    if (pago.status !== 'completed') {
      throw new BadRequestException(
        `No se puede reembolsar un pago en estado "${pago.status}" — solo se permite reembolsos de pagos completados`,
      );
    }

    const metodo = (pago.method ?? '').toLowerCase();
    if (metodo && !metodo.startsWith('enzona')) {
      throw new ConflictException(
        `El pago se realizó con "${pago.method}"; solo los pagos de EnZona se reembolsan automáticamente a través de esta pasarela.`,
      );
    }

    let transactionId = pago.enzonaTransactionId?.trim() || null;
    if (!transactionId && metodo.startsWith('enzona_qr')) {
      transactionId = await this.resolverTransactionUuidQR(pago);
      if (!transactionId) {
        throw new ConflictException(
          'No se pudo localizar el transaction_uuid del pago QR en EnZona. ' +
            'Verifica el pago en el panel de EnZona o registra la devolución manualmente.',
        );
      }
    }
    if (!transactionId) {
      throw new ConflictException(
        'El pago no tiene un identificador de transacción de EnZona (transaction_uuid). No se puede solicitar el reembolso a la pasarela.',
      );
    }

    // Verificación previa (solo lectura): que EnZona reconozca la transacción,
    // que pertenezca a este comercio, que esté aceptada/confirmada y que aún
    // no esté reembolsada. Evita mover dinero sobre una referencia equivocada.
    await this.validarPagoReembolsableEnzona(transactionId, pago);

    // 1️⃣ Solicitar el reembolso real a EnZona. Si falla, no se toca el pago.
    let respuesta: Record<string, unknown>;
    try {
      respuesta = await this.cb.refund(transactionId);
    } catch (err) {
      this.logger.error(
        `EnZona no pudo procesar el reembolso del pago #${paymentId} (tx=${transactionId}): ${err instanceof Error ? err.message : err}`,
      );
      throw new BadGatewayException(
        'EnZona no pudo procesar el reembolso. El pago no fue modificado; inténtalo de nuevo más tarde.',
      );
    }
    if (respuesta?.error) {
      this.logger.warn(
        `Reembolso EnZona rechazado para pago #${paymentId} (tx=${transactionId}): ${respuesta?.mensaje ?? 'unknown error'}`,
      );
      throw new BadGatewayException(
        `EnZona no pudo procesar el reembolso: ${String(respuesta?.mensaje ?? respuesta?.message ?? 'servicio no disponible')}. El pago no fue modificado.`,
      );
    }

    // 2️⃣ Marcar como 'refunded' y publicar payment.refunded en una sola
    // transacción. Si el proceso muere entre ambas cosas, el dinero ya devuelto
    // quedaría sin reposición de stock: el evento y el estado van juntos.
    await this.transicionarAReembolsadoYPublicar(
      paymentId,
      { status: 'refunded' },
      {
        paymentId,
        orderId: pago.orderId,
        amount: pago.amount,
        currency: pago.currency,
        transactionId,
        enzonaRefundId: (respuesta?.refund_uuid as string | undefined) ?? null,
        reason: options?.reason?.trim() || 'Reembolso solicitado por administrador',
        items: this.extraerItemsDePago(pago),
      },
    );

    // 3️⃣ Reflejar el reembolso en Odoo (mejor esfuerzo: no revierte el reembolso).
    await this.cancelarTransaccionOdoo(pago);

    const refundResult = await this.obtenerPorId(paymentId);
    this.logger.log(`Pago #${paymentId} reembolsado (orden #${pago.orderId}, tx EnZona=${transactionId})`);

    return { payment: refundResult, refunded: true };
  }

  /**
   * Registra un reembolso gestionado manualmente en EnZona o en el banco
   * (Transfermovil, QR sin UUID localizable, etc.). El dinero ya fue devuelto
   * por fuera del sistema; este método solo refleja el hecho en el e-commerce:
   * marca el pago como `refunded`, cancela la transacción en Odoo y publica
   * `payment.refunded` para que inventario reponga stock y la orden pase a
   * "Reembolsada".
   *
   * `reference` es obligatorio: es el identificador de la devolución en la
   * pasarela o el comprobante bancario, y queda auditado en el pago.
   */
  async refundManual(
    paymentId: number,
    options: {
      reference: string;
      reason?: string;
      actor?: { userId?: number; userName?: string };
    },
  ): Promise<{ payment: Payment; refunded: boolean }> {
    const pago = await this.paymentRepo.findOneBy({ id: paymentId });
    if (!pago) {
      throw new NotFoundException(`Pago #${paymentId} no encontrado`);
    }
    if (pago.status === 'refunded') {
      throw new ConflictException('El pago ya fue reembolsado');
    }
    if (pago.status !== 'completed') {
      throw new BadRequestException(
        `No se puede reembolsar un pago en estado "${pago.status}" — solo se permite reembolsos de pagos completados`,
      );
    }

    const reference = (options?.reference ?? '').trim();
    if (!reference) {
      throw new BadRequestException(
        'Debes indicar la referencia de la devolución realizada en EnZona o el banco.',
      );
    }
    if (reference.length > 200) {
      throw new BadRequestException('La referencia de la devolución no puede superar los 200 caracteres.');
    }

    const metadata = {
      ...((pago.metadata ?? {}) as Record<string, any>),
      manualRefund: {
        reference,
        reason: options?.reason?.trim() || null,
        actor: options?.actor ?? null,
        at: new Date().toISOString(),
      },
    };

    await this.transicionarAReembolsadoYPublicar(
      paymentId,
      { status: 'refunded', metadata: metadata as any },
      {
        paymentId,
        orderId: pago.orderId,
        amount: pago.amount,
        currency: pago.currency,
        transactionId: pago.enzonaTransactionId,
        enzonaRefundId: null,
        manual: true,
        externalReference: reference,
        reason: options?.reason?.trim() || 'Reembolso registrado manualmente por administrador',
        items: this.extraerItemsDePago(pago),
      },
    );

    await this.cancelarTransaccionOdoo(pago);

    const refundResult = await this.obtenerPorId(paymentId);
    this.logger.log(
      `Pago #${paymentId} reembolsado manualmente (orden #${pago.orderId}, referencia=${reference})`,
    );

    return { payment: refundResult, refunded: true };
  }

  /**
   * Resuelve el `transaction_uuid` real de un pago QR consultando
   * `GET /payments` y lo persiste en el pago local.
   *
   * La QRAPI no devuelve el UUID al crear el código y, una vez usado, el
   * QR no se puede consultar (error 4078). La Payment API sí lista el pago con
   * `transaction_code` 1504/1505, así que se correlaciona por descripción,
   * monto y fecha. Devuelve null si no hay una coincidencia inequívoca.
   */
  private async resolverTransactionUuidQR(pago: Payment): Promise<string | null> {
    const metadata = (pago.metadata ?? {}) as Record<string, unknown>;
    const payload = (metadata['payload'] ?? {}) as Record<string, unknown>;
    const descripcion = String(metadata['description'] ?? payload['description'] ?? '').trim();

    const creado = new Date(pago.createdAt);
    if (Number.isNaN(creado.getTime())) {
      this.logger.warn(`Pago #${pago.id} sin fecha de creación válida — no se puede reconciliar el QR`);
      return null;
    }
    const toDateOnly = (d: Date) => d.toISOString().slice(0, 10);
    const desde = toDateOnly(new Date(creado.getTime() - 24 * 60 * 60 * 1000));
    const hasta = toDateOnly(new Date(creado.getTime() + 48 * 60 * 60 * 1000));
    const montoPago = Number(pago.amount);

    const respuesta = await this.cb.listarPagosEnzona({
      limit: 200,
      offset: 0,
      startDate: desde,
      endDate: hasta,
    });
    const pagos = this.extraerPagosDeListado(respuesta);

    const candidatos = pagos.filter((p) => {
      const codigo = String(p.transaction_code ?? '');
      const monto = Number(p.amount?.total ?? 0);
      return (
        CODIGOS_PAGO_QR.includes(codigo) &&
        !!p.transaction_uuid &&
        Number.isFinite(monto) &&
        Math.abs(monto - montoPago) < TOLERANCIA_MONTO
      );
    });

    let coincidencia = descripcion
      ? candidatos.find((p) => String(p.transaction_description ?? '').trim() === descripcion)
      : undefined;
    if (!coincidencia && descripcion) {
      coincidencia = candidatos.find((p) =>
        String(p.transaction_description ?? '').includes(descripcion),
      );
    }
    if (!coincidencia) {
      const patron = new RegExp(`\\b${pago.orderId}\\b`);
      coincidencia = candidatos.find((p) => patron.test(String(p.transaction_description ?? '')));
    }
    if (!coincidencia && candidatos.length === 1) {
      coincidencia = candidatos[0];
    }

    if (!coincidencia) {
      this.logger.warn(
        `No se pudo reconciliar el transaction_uuid del pago QR #${pago.id} (orden ${pago.orderId}, ` +
          `${candidatos.length} candidatos por monto/fecha en EnZona)`,
      );
      return null;
    }

    const uuid = String(coincidencia.transaction_uuid).trim();
    const metadataActualizada = {
      ...metadata,
      enzonaReconciliation: {
        at: new Date().toISOString(),
        transactionUuid: uuid,
        transactionCode: String(coincidencia.transaction_code ?? ''),
        merchantOpId: coincidencia.merchant_op_id ?? null,
      },
    };

    await this.paymentRepo.update(pago.id, {
      enzonaTransactionId: uuid,
      metadata: metadataActualizada as Record<string, any>,
    });
    pago.enzonaTransactionId = uuid;
    pago.metadata = metadataActualizada as Record<string, any>;

    this.logger.log(
      `Pago QR #${pago.id} (orden ${pago.orderId}) reconciliado con EnZona: transaction_uuid=${uuid} ` +
        `(code ${coincidencia.transaction_code}, op ${coincidencia.merchant_op_id})`,
    );
    return uuid;
  }

  /** Extrae la lista de pagos desde la respuesta de `GET /payments`. */
  private extraerPagosDeListado(respuesta: Record<string, unknown> | null): EnzonaPagoListado[] {
    if (!respuesta) return [];
    if (Array.isArray((respuesta as Record<string, unknown>)['payments'])) {
      return (respuesta as Record<string, unknown>)['payments'] as EnzonaPagoListado[];
    }
    for (const clave of ['data', 'items', 'results']) {
      const valor = (respuesta as Record<string, unknown>)[clave];
      if (Array.isArray(valor)) return valor as EnzonaPagoListado[];
    }
    return [];
  }

  /**
   * Verificación previa (solo lectura) antes de mover dinero: confirma que
   * EnZona reconoce la transacción, que pertenece a este comercio, que está
   * aceptada/confirmada, que no está reembolsada y que expone el link de
   * devolución. Si la respuesta no trae un campo (mock o variantes de la API),
   * ese chequeo se omite.
   */
  private async validarPagoReembolsableEnzona(transactionId: string, pago: Payment): Promise<void> {
    const detalle = await this.cb.consultarEstadoEnzona(transactionId);
    if (!detalle) {
      throw new BadGatewayException(
        'No se pudo verificar la transacción en EnZona antes de reembolsar. El pago no fue modificado.',
      );
    }

    const merchantEsperado = (process.env.ENZONA_MERCHANT_UUID ?? '').trim();
    const merchantDetalle = String(detalle.merchant_uuid ?? '').trim();
    if (merchantEsperado && merchantDetalle && merchantDetalle !== merchantEsperado) {
      throw new ConflictException(
        'La transacción no pertenece al comercio configurado; no se solicita el reembolso.',
      );
    }

    const statusCode = Number(detalle.status_code ?? detalle.statusCode);
    if (![1111, 1116].includes(statusCode)) {
      throw new ConflictException(
        `EnZona reporta la transacción en estado ${Number.isFinite(statusCode) ? statusCode : 'desconocido'}; ` +
          'solo se reembolsan pagos aceptados o confirmados.',
      );
    }

    const reembolsado = Number(detalle.refunded_amount ?? 0);
    if (Number.isFinite(reembolsado) && reembolsado >= Number(pago.amount)) {
      throw new ConflictException('EnZona ya registra esta transacción como reembolsada.');
    }

    const links = Array.isArray(detalle.links) ? (detalle.links as EnzonaLink[]) : [];
    if (links.length > 0 && !links.some((l) => l?.rel === 'refund')) {
      throw new ConflictException('EnZona no expone la operación de devolución para esta transacción.');
    }
  }

  /**
   * Cancela la `payment.transaction` de Odoo asociada al pago. Busca por el
   * id guardado en metadata y, si no está, por ambas referencias posibles:
   * `order_N` (Wallet/Transfermovil) y `QR_order_N` (QR).
   */
  private async cancelarTransaccionOdoo(pago: Payment): Promise<void> {
    const referencias = [`order_${pago.orderId}`, `QR_order_${pago.orderId}`];
    try {
      const metadata = (pago.metadata ?? {}) as Record<string, unknown>;
      let txId = Number(metadata['odooTransactionId'] ?? metadata['odoo_transaction_id'] ?? 0);
      if (!txId) {
        const resultados = (await this.cb.buscarRegistrosOdoo('payment.transaction', [
          ['reference', 'in', referencias],
        ])) as OdooRecord[];
        txId = resultados[0]?.id ?? 0;
      }
      if (txId) {
        await this.cb.actualizarRegistroOdoo('payment.transaction', txId, { state: 'cancel' });
        this.logger.log(`Odoo payment.transaction ${txId} actualizado a state=cancel (reembolso)`);
      } else {
        this.logger.warn(
          `No se encontró payment.transaction en Odoo para ${referencias.join(' / ')} (pago #${pago.id})`,
        );
      }
    } catch (err) {
      this.logger.warn(
        `No se pudo actualizar payment.transaction en Odoo por reembolso (pago #${pago.id})`,
        err,
      );
    }
  }

  /**
   * Extrae los items del pago desde `metadata.items` (creación directa) o
   * `metadata.payload.items` (payload original del webhook/checkout).
   */
  private extraerItemsDePago(pago: Payment): Array<Record<string, unknown>> | undefined {
    const meta = (pago.metadata ?? {}) as Record<string, unknown>;
    const metaPayload = (meta['payload'] ?? {}) as Record<string, unknown>;
    const itemsRaw = meta['items'] ?? metaPayload['items'];
    return Array.isArray(itemsRaw) ? (itemsRaw as Array<Record<string, unknown>>) : undefined;
  }

  /** Obtiene un pago por ID local (para endpoints admin). */
  async obtenerPorId(id: number): Promise<Payment> {
    const pago = await this.paymentRepo.findOneBy({ id });
    if (!pago) throw new NotFoundException(`Pago #${id} no encontrado`);
    return pago;
  }

  /** Lista todos los pagos (admin). */
  async obtenerTodos(): Promise<Payment[]> {
    return this.paymentRepo.find({
      order: { createdAt: 'DESC' },
      take: 500,
    });
  }

  // ── Pago por QR ─────────────────────────────────────────────────

  /**
   * Crea un pago usando la QRAPI de EnZona (`POST /qr/v1.0.0/qr/merchant`).
   * Genera un código QR que el usuario escanea con la app EnZona para pagar.
   * El pago queda en estado `pending` hasta que EnZona notifique vía webhook.
   */
  async crearPagoQR(payload: CrearPagoDto): Promise<CrearPagoResponseDto> {
    if (payload.idempotencyKey) {
      const existingPayment = await this.paymentRepo.findOneBy({
        idempotencyKey: payload.idempotencyKey,
      });
      if (existingPayment) {
        this.logger.warn(
          `Pago QR ya existe con idempotencyKey=${payload.idempotencyKey}, paymentId=${existingPayment.id}`,
        );
        return {
          paymentId: existingPayment.id,
          enzonaTransactionId: existingPayment.enzonaTransactionId,
          redirectUrl: existingPayment.redirectUrl,
          qrCode: existingPayment.qrCode,
          status: existingPayment.status,
        };
      }
    }

    const total = Number(payload.amount);
    const currency = payload.currency || 'CUP';
    const qrPayload = toEnzonaQRPayload(payload);

    // 1️⃣ Registrar la intención ANTES de pedir el QR a EnZona: si la llamada
    // falla o el proceso muere, el pago queda registrado y la conciliación
    // puede cerrarlo; y dos peticiones simultáneas no generan dos QR.
    const pagoNuevo = this.paymentRepo.create({
      orderId: payload.orderId,
      userId: payload.user_id ?? null,
      amount: payload.amount,
      currency,
      method: 'enzona_qr',
      status: 'pending',
      idempotencyKey: payload.idempotencyKey || null,
      enzonaTransactionId: null,
      redirectUrl: null,
      qrCode: null,
      metadata: {
        ...payload as unknown as Record<string, unknown>,
        paymentMethod: 'enzona_qr',
        creation: { state: 'registrando', startedAt: new Date().toISOString() },
      },
    } as Partial<Payment>);

    let intencion: Payment | null = null;
    let enzonaAcepto = false;

    try {
      const { guardado, duplicado } = await this.guardarPagoConIdempotencia(
        pagoNuevo,
        payload.idempotencyKey || null,
      );
      if (duplicado) {
        if (!guardado.qrCode && !guardado.redirectUrl) {
          throw new ConflictException(
            'Ya hay un pago QR en proceso para esta solicitud. Reintente en unos segundos.',
          );
        }
        return {
          paymentId: guardado.id,
          enzonaTransactionId: guardado.enzonaTransactionId,
          redirectUrl: guardado.redirectUrl,
          qrCode: guardado.qrCode,
          status: guardado.status,
          idempotent: true,
        };
      }
      const pago = guardado;
      intencion = pago;

      this.logger.log(`Creando pago QR EnZona para orderId=${payload.orderId}, monto=${total}`);

      const respuestaRaw = await this.cb.crearPagoQREnzona(qrPayload);
      const respuesta = respuestaRaw as Record<string, unknown>;

      if (respuesta?.error) {
        this.logger.warn('Circuit breaker activó fallback para creación de pago QR');
        await this.marcarIntencionFallida(pago, (respuesta?.mensaje as string) ?? 'EnZona QR no disponible');
        return {
          paymentId: pago.id,
          enzonaTransactionId: null,
          redirectUrl: null,
          qrCode: null,
          status: 'failed',
          error: true,
          message: (respuesta?.mensaje as string) ?? 'EnZona QR no disponible',
        };
      }

      const qrCode = (respuesta.qr_code ?? respuesta.qr_code_url ?? null) as string | null;
      const qrImageUrl = (respuesta.qr_image_url ?? null) as string | null;
      // La QRAPI puede devolver la referencia de la transacción con distintos
      // nombres. Sin referencia el polling no puede consultar el estado real en
      // EnZona, así que se registra cuál se usó (o si no vino ninguna).
      const candidatosReferencia: Array<[string, unknown]> = [
        ['transaction_id', respuesta.transaction_id],
        ['transaction_uuid', respuesta.transaction_uuid],
        ['id', respuesta.id],
        ['qr_id', respuesta.qr_id],
      ];
      const referenciaElegida = candidatosReferencia.find(
        ([, valor]) => valor !== undefined && valor !== null && valor !== '',
      );
      const enzonaTransactionId = referenciaElegida ? String(referenciaElegida[1]) : null;
      this.logger.log(
        `Pago QR orderId=${payload.orderId} — referencia de transacción: ` +
        (referenciaElegida
          ? `${referenciaElegida[0]}=${enzonaTransactionId}`
          : 'ninguna (el polling no podrá verificar el pago en EnZona)'),
      );

      // Chequear el status_code devuelto por EnZona al crear el pago QR
      const estadoCreacion = Number(respuesta.status_code ?? respuesta.statusCode);
      const estadoCreacionDenom = String(respuesta.status_denom ?? respuesta.status ?? '');
      const statusInicial: PaymentStatus = this.resolverEstadoCreacionEnzona(estadoCreacion, estadoCreacionDenom);
      this.logger.log(
        `Pago QR orderId=${payload.orderId} — status_code EnZona ${estadoCreacion} (${estadoCreacionDenom}) → ${statusInicial}`,
      );

      if (statusInicial === 'failed') {
        this.logger.error(
          `EnZona rechazó la creación del pago QR (status_code ${estadoCreacion} ${estadoCreacionDenom}) orderId=${payload.orderId}`,
        );
        await this.marcarIntencionFallida(
          pago,
          `EnZona rechazó la creación del pago QR (status_code ${estadoCreacion})`,
        );
        await this.outbox.guardar('payment.failed', {
          orderId: payload.orderId,
          status: 'failed',
          transactionId: enzonaTransactionId,
          reason: `EnZona rechazó la creación del pago QR (status_code ${estadoCreacion})`,
        });
        return {
          paymentId: pago.id,
          enzonaTransactionId: null,
          redirectUrl: null,
          qrCode: null,
          status: 'failed',
          error: true,
          message: `EnZona rechazó el pago QR (status_code ${estadoCreacion})`,
        };
      }

      // 2️⃣ Completar el registro con el QR y la referencia de EnZona
      enzonaAcepto = true;
      await this.confirmarIntencion(pago, {
        enzonaTransactionId,
        redirectUrl: null,
        status: statusInicial,
        qrCode,
        metadataExtra: { qrImageUrl },
      });
      this.logger.log(`Pago QR creado: orderId=${pago.orderId}, amount=${pago.amount}, paymentId=${pago.id}, qrCode=${qrCode ? 'presente' : 'ausente'}`);

      const [currencyId, providerId, partnerId, paymentMethodId] = await Promise.all([
        this.resolveOdooId('currency_id', 'res.currency', 'ODOO_CURRENCY_ID', [['active', '=', true]]),
        this.resolveOdooId('provider_id', 'payment.provider', 'ODOO_PROVIDER_ID', [['state', '=', 'enabled']]),
        this.resolveOdooId('partner_id', 'res.partner', 'ODOO_PARTNER_ID', [['active', '=', true]]),
        this.resolveOdooId('payment_method_id', 'payment.method', 'ODOO_PAYMENT_METHOD_ID', [['active', '=', true]]),
      ]);
      const odooResult = await this.cb.crearRegistroOdoo('payment.transaction', {
        amount: payload.amount,
        currency_id: currencyId,
        state: 'pending',
        provider_id: payload.providerId ?? providerId,
        partner_id: partnerId,
        payment_method_id: paymentMethodId,
        reference: `QR_order_${payload.orderId}`,
      });

      if (odooResult === null || odooResult === undefined) {
        this.logger.warn(
          `No se pudo crear payment.transaction en Odoo para QR orderId=${payload.orderId}. El pago se registró solo localmente.`,
        );
        await this.invalidateResolvedIds();
      }

      await this.outbox.guardar('payment.created', {
        paymentId: pago.id,
        transactionId: enzonaTransactionId,
        method: 'enzona_qr',
        payload,
      });

      if (statusInicial === 'completed') {
        // EnZona aceptó el pago en la propia creación → completar de inmediato
        await this.publicarEventoDePago({
          orderId: pago.orderId,
          status: 'completed',
          transactionId: enzonaTransactionId,
          items: payload.items,
          source: 'creacion_pago_qr',
        });
      }

      return {
        paymentId: pago.id,
        enzonaTransactionId,
        redirectUrl: null,
        qrCode,
        status: pago.status,
      };
    } catch (error) {
      if (error instanceof ConflictException) {
        throw error;
      }
      if (intencion && !enzonaAcepto) {
        await this.marcarIntencionFallida(
          intencion,
          error instanceof Error ? error.message : 'Error desconocido al crear el pago QR',
        );
      } else if (intencion) {
        this.logger.error(
          `Pago QR #${intencion.id} (orden ${intencion.orderId}) aceptado por EnZona pero no se pudo ` +
          `persistir la transacción; revisar conciliación por merchant_op_id`,
        );
      }
      this.logger.error('Error al crear pago QR', error);
      throw new InternalServerErrorException('No se pudo crear el pago QR');
    }
  }

  /**
   * Crea un pago con el QR estático del comercio (Payment API, sin QRAPI).
   *
   * El QR es único y reutilizable: no lleva el monto ni la orden. Se crea un
   * `Payment` en `pending_verification` a la espera del webhook; la asociación
   * con esta orden se hace por monto + ventana temporal o, si no es
   * inequívoca, desde la bandeja de conciliación del panel admin.
   */
  async crearPagoQRStatico(payload: CrearPagoDto): Promise<CrearPagoResponseDto> {
    if (payload.idempotencyKey) {
      const existingPayment = await this.paymentRepo.findOneBy({
        idempotencyKey: payload.idempotencyKey,
      });
      if (existingPayment) {
        this.logger.warn(
          `Pago QR estático ya existe con idempotencyKey=${payload.idempotencyKey}, paymentId=${existingPayment.id}`,
        );
        return {
          paymentId: existingPayment.id,
          enzonaTransactionId: existingPayment.enzonaTransactionId,
          redirectUrl: existingPayment.redirectUrl,
          qrCode: existingPayment.qrCode,
          qrImageUrl: ((existingPayment.metadata ?? {}) as Record<string, unknown>)['qrImageUrl'] as string | null ?? null,
          status: existingPayment.status,
        };
      }
    }

    try {
      const config = await this.obtenerConfigQRStatico();
      const currency = normalizarMoneda(payload.currency);

      const pagoNuevo = this.paymentRepo.create({
        orderId: payload.orderId,
        userId: payload.user_id ?? null,
        amount: payload.amount,
        currency,
        method: 'enzona_qr_statico',
        status: 'pending_verification',
        idempotencyKey: payload.idempotencyKey || null,
        enzonaTransactionId: null,
        redirectUrl: null,
        qrCode: config.qrCodeData ?? config.vendorIdentityCode,
        metadata: {
          ...(payload as unknown as Record<string, unknown>),
          qrImageUrl: config.qrImageUrl,
          vendorIdentityCode: config.vendorIdentityCode,
          paymentMethod: 'enzona_qr_statico',
          staticQr: true,
        },
      } as Partial<Payment>);

      const { guardado: pago, duplicado } = await this.guardarPagoConIdempotencia(
        pagoNuevo,
        payload.idempotencyKey || null,
      );
      if (duplicado) {
        return {
          paymentId: pago.id,
          enzonaTransactionId: pago.enzonaTransactionId,
          redirectUrl: pago.redirectUrl,
          qrCode: pago.qrCode,
          qrImageUrl: ((pago.metadata ?? {}) as Record<string, unknown>)['qrImageUrl'] as string | null ?? null,
          status: pago.status,
        };
      }

      this.logger.log(
        `Pago QR estático creado: orderId=${pago.orderId}, amount=${pago.amount}, paymentId=${pago.id}`,
      );

      const [currencyId, providerId, partnerId, paymentMethodId] = await Promise.all([
        this.resolveOdooId('currency_id', 'res.currency', 'ODOO_CURRENCY_ID', [['active', '=', true]]),
        this.resolveOdooId('provider_id', 'payment.provider', 'ODOO_PROVIDER_ID', [['state', '=', 'enabled']]),
        this.resolveOdooId('partner_id', 'res.partner', 'ODOO_PARTNER_ID', [['active', '=', true]]),
        this.resolveOdooId('payment_method_id', 'payment.method', 'ODOO_PAYMENT_METHOD_ID', [['active', '=', true]]),
      ]);
      // Misma referencia que usa PaymentVerificationService.actualizarOdooSiAplica
      // para encontrar y actualizar la transacción al confirmarse el pago.
      const odooResult = await this.cb.crearRegistroOdoo('payment.transaction', {
        amount: payload.amount,
        currency_id: currencyId,
        state: 'pending',
        provider_id: payload.providerId ?? providerId,
        partner_id: partnerId,
        payment_method_id: paymentMethodId,
        reference: `order_${payload.orderId}`,
      });

      if (odooResult === null || odooResult === undefined) {
        this.logger.warn(
          `No se pudo crear payment.transaction en Odoo para QR estático orderId=${payload.orderId}. El pago se registró solo localmente.`,
        );
        await this.invalidateResolvedIds();
      }

      await this.outbox.guardar('payment.created', {
        paymentId: pago.id,
        transactionId: null,
        method: 'enzona_qr_statico',
        payload,
      });

      return {
        paymentId: pago.id,
        enzonaTransactionId: null,
        redirectUrl: null,
        qrCode: pago.qrCode,
        qrImageUrl: config.qrImageUrl,
        status: pago.status,
      };
    } catch (error) {
      this.logger.error('Error al crear pago QR estático', error);
      throw new InternalServerErrorException('No se pudo crear el pago con el QR estático');
    }
  }

  // ── Transfermovil ─────────────────────────────────────────────────

  /**
   * Crea un pago con método Transfermovil usando la API real.
   * Llama a POST /transfermovil/v1.0.0/payments y obtiene una URL de redirect
   * donde el usuario completa el pago. El flujo es idéntico al de EnZona Wallet.
   */
  async crearPagoTransfermovil(payload: CrearPagoDto): Promise<CrearPagoResponseDto> {
    if (payload.idempotencyKey) {
      const existingPayment = await this.paymentRepo.findOneBy({
        idempotencyKey: payload.idempotencyKey,
      });
      if (existingPayment) {
        this.logger.warn(
          `Pago Transfermovil ya existe con idempotencyKey=${payload.idempotencyKey}, paymentId=${existingPayment.id}`,
        );
        return {
          paymentId: existingPayment.id,
          enzonaTransactionId: existingPayment.enzonaTransactionId,
          redirectUrl: existingPayment.redirectUrl,
          qrCode: existingPayment.qrCode,
          status: existingPayment.status,
        };
      }
    }

    // 1️⃣ Registrar la intención ANTES de llamar a Transfermovil: si la pasarela
    // falla o el proceso muere, el pago queda registrado y conciliable; y dos
    // peticiones simultáneas chocan con el UNIQUE en lugar de abrir dos pagos.
    const tmPayload = toTransfermovilPayload(payload);
    const pagoNuevo = this.paymentRepo.create({
      orderId: payload.orderId,
      userId: payload.user_id ?? null,
      amount: payload.amount,
      currency: payload.currency || 'CUP',
      method: 'transfermovil',
      status: 'pending',
      idempotencyKey: payload.idempotencyKey || null,
      enzonaTransactionId: null,
      redirectUrl: null,
      qrCode: null,
      senderPhone: payload.senderPhone || null,
      metadata: {
        ...payload as unknown as Record<string, unknown>,
        paymentMethod: 'transfermovil',
        merchant_op_id: tmPayload.merchant_op_id,
        items: payload.items ?? (payload.metadata as Record<string, unknown>)?.items,
        enzonaPayloadSent: {
          merchant_op_id: tmPayload.merchant_op_id,
          invoice_number: tmPayload.invoice_number,
        },
        creation: { state: 'registrando', startedAt: new Date().toISOString() },
      },
    } as Partial<Payment>);

    let intencion: Payment | null = null;
    let enzonaAcepto = false;

    try {
      const { guardado, duplicado } = await this.guardarPagoConIdempotencia(
        pagoNuevo,
        payload.idempotencyKey || null,
      );
      if (duplicado) {
        if (!guardado.redirectUrl && !guardado.qrCode) {
          throw new ConflictException(
            'Ya hay un pago Transfermovil en proceso para esta solicitud. Reintente en unos segundos.',
          );
        }
        return {
          paymentId: guardado.id,
          enzonaTransactionId: guardado.enzonaTransactionId,
          redirectUrl: guardado.redirectUrl,
          qrCode: guardado.qrCode,
          status: guardado.status,
          idempotent: true,
        };
      }
      const pago = guardado;
      intencion = pago;

      // 2️⃣ Enviar solicitud a Transfermovil API (con circuit breaker)
      const respuestaRaw = await this.cb.crearPagoTransfermovil(tmPayload);
      const respuesta = respuestaRaw as EnzonaPagoResponse;

      if (respuesta?.error) {
        this.logger.warn('Circuit breaker activó fallback para creación de pago Transfermovil');
        await this.marcarIntencionFallida(pago, respuesta?.mensaje ?? 'Transfermovil no disponible');
        return {
          paymentId: pago.id,
          enzonaTransactionId: null,
          redirectUrl: null,
          qrCode: null,
          status: 'failed',
          error: true,
          message: respuesta?.mensaje ?? 'Transfermovil no disponible',
        };
      }

      // Extract redirect URL from Transfermovil links array
      const redirectLink = respuesta.links?.find(
        (l) => l.rel === 'confirm' || l.method === 'REDIRECT',
      );
      const redirectUrl = redirectLink?.href ?? null;
      const transactionUuid = respuesta.transaction_uuid ?? null;

      // 3️⃣ Completar el registro con la referencia y el redirect
      enzonaAcepto = true;
      await this.confirmarIntencion(pago, {
        enzonaTransactionId: transactionUuid,
        redirectUrl,
        status: 'pending',
      });
      this.logger.log(`Pago Transfermovil creado: orderId=${pago.orderId}, amount=${pago.amount}, paymentId=${pago.id}, redirectUrl=${redirectUrl ? 'presente' : 'ausente'}`);

      // 3️⃣ Guardar referencia en Odoo (con circuit breaker)
      const [currencyId, providerId, partnerId, paymentMethodId] = await Promise.all([
        this.resolveOdooId('currency_id', 'res.currency', 'ODOO_CURRENCY_ID', [['active', '=', true]]),
        this.resolveOdooId('provider_id', 'payment.provider', 'ODOO_PROVIDER_ID', [['state', '=', 'enabled']]),
        this.resolveOdooId('partner_id', 'res.partner', 'ODOO_PARTNER_ID', [['active', '=', true]]),
        this.resolveOdooId('payment_method_id', 'payment.method', 'ODOO_PAYMENT_METHOD_ID', [['active', '=', true]]),
      ]);
      const odooResult = await this.cb.crearRegistroOdoo('payment.transaction', {
        amount: payload.amount,
        currency_id: currencyId,
        state: 'pending',
        provider_id: payload.providerId ?? providerId,
        partner_id: partnerId,
        payment_method_id: paymentMethodId,
        reference: `TM_order_${payload.orderId}`,
      });

      if (odooResult === null || odooResult === undefined) {
        this.logger.warn(
          `No se pudo crear payment.transaction en Odoo para Transfermovil orderId=${payload.orderId}. El pago se registró solo localmente.`,
        );
        await this.invalidateResolvedIds();
      }

      // 4️⃣ Publicar evento vía Outbox → Redis Streams
      await this.outbox.guardar('payment.created', {
        paymentId: pago.id,
        transactionId: transactionUuid,
        method: 'transfermovil',
        payload,
      });

      return {
        paymentId: pago.id,
        enzonaTransactionId: transactionUuid,
        redirectUrl,
        qrCode: null,
        status: pago.status,
      };
    } catch (error) {
      if (error instanceof ConflictException) {
        throw error;
      }
      if (intencion && !enzonaAcepto) {
        await this.marcarIntencionFallida(
          intencion,
          error instanceof Error ? error.message : 'Error desconocido al crear el pago Transfermovil',
        );
      } else if (intencion) {
        this.logger.error(
          `Pago Transfermovil #${intencion.id} (orden ${intencion.orderId}) aceptado por la pasarela ` +
          `pero no se pudo persistir la transacción; revisar conciliación por merchant_op_id`,
        );
      }
      this.logger.error('Error al crear pago Transfermovil', error);
      throw new InternalServerErrorException('No se pudo crear el pago Transfermovil');
    }
  }

  /**
   * Procesa un webhook de notificación de Transfermovil.
   * Similar a procesarWebhook pero usa los circuit breakers de Transfermovil.
   * La API de Transfermovil usa el mismo gateway WSO2 que EnZona,
   * por lo que la estructura del webhook es idéntica.
   */
  async procesarWebhookTransfermovil(
    dto: WebhookPagoDto,
    signature: string,
  ): Promise<WebhookResponseDto> {
    const startTime = Date.now();
    const { transactionId, status, orderId } = dto;

    const valido = await this.cb.validarFirmaTransfermovil(
      JSON.stringify(dto),
      signature,
    );

    if (!valido) {
      await this.pollingService.registrarWebhookEvent({
        transactionId,
        status: 'failed',
        orderId,
        payload: dto as unknown as Record<string, any>,
        signatureValid: false,
        processingTimeMs: Date.now() - startTime,
        errorMessage: 'Firma HMAC Transfermovil no válida',
      });
      throw new UnauthorizedException('Firma del webhook Transfermovil no válida');
    }

    // Doble verificación: consultar estado real en Transfermovil
    let verifiedStatus = status;
    const pagoPreliminar = await this.paymentRepo.findOneBy({ enzonaTransactionId: transactionId });
    if (pagoPreliminar?.enzonaTransactionId && status !== 'failed') {
      try {
        // Buscar el merchant_op_id desde metadata para consultar estado
        const metadata = pagoPreliminar.metadata as Record<string, unknown> | null;
        const payloadData = metadata?.payload as Record<string, unknown> | undefined;
        const merchantOpId = (metadata?.merchant_op_id ?? payloadData?.merchant_op_id ?? payloadData?.merchant_op_id) as string | undefined;

        if (merchantOpId) {
          const tmEstado = await this.cb.consultarEstadoTransfermovil(merchantOpId);
          if (tmEstado) {
            const tmStatusCode = tmEstado.status_code ?? tmEstado.statusCode;
            if (tmStatusCode === 1111 || tmStatusCode === 1116 || tmEstado.status === 'completed' || tmEstado.status === 'paid') {
              verifiedStatus = 'completed';
              this.logger.log(`Doble verificación TM OK para ${transactionId}: estado confirmado`);
            } else if (tmStatusCode === 1112 || tmEstado.status === 'failed') {
              verifiedStatus = 'failed';
              this.logger.warn(`Doble verificación TM: pago ${transactionId} reportado como fallido`);
            }
          }
        }
      } catch (err) {
        this.logger.warn(`Doble verificación TM falló para ${transactionId}, usando status del webhook: ${err instanceof Error ? err.message : err}`);
      }
    }

    // Actualizar en base de datos
    const pago = pagoPreliminar;
    if (!pago) {
      this.logger.warn(
        `Webhook Transfermovil para transacción desconocida: ${transactionId} (orderId=${orderId}) — evento no publicado`,
      );
      await this.pollingService.registrarWebhookEvent({
        transactionId,
        status: 'failed',
        orderId,
        payload: dto as unknown as Record<string, any>,
        signatureValid: true,
        processingTimeMs: Date.now() - startTime,
        errorMessage: 'Pago no encontrado en base de datos',
      });
      return { received: true };
    }

    if (!this.pollingService.validarVentanaTemporal(pago)) {
      await this.pollingService.registrarWebhookEvent({
        transactionId,
        status: 'rejected_window',
        orderId: pago.orderId,
        payload: dto as unknown as Record<string, any>,
        signatureValid: true,
        processingTimeMs: Date.now() - startTime,
        errorMessage: `Webhook TM fuera de ventana temporal`,
      });
      return { received: true };
    }

    // Transición de estado atómica (misma protección que procesarWebhook)
    const resultado = await this.paymentRepo
      .createQueryBuilder()
      .update(Payment)
      .set({
        status: verifiedStatus as PaymentStatus,
        webhookReceivedAt: new Date(),
        metadata: { ...pago.metadata, webhookRaw: dto } as Record<string, any>,
      })
      .where('id = :id AND status NOT IN (:...terminales)', {
        id: pago.id,
        terminales: ESTADOS_TERMINALES,
      })
      .execute();

    if ((resultado.affected ?? 0) === 0) {
      this.logger.warn(
        `Pago #${pago.id} (txId TM=${transactionId}) ya estaba en estado terminal — webhook duplicado ignorado`,
      );
      await this.pollingService.registrarWebhookEvent({
        transactionId,
        status: 'duplicate',
        orderId: pago.orderId,
        payload: dto as unknown as Record<string, any>,
        signatureValid: true,
        processingTimeMs: Date.now() - startTime,
        errorMessage: 'Webhook TM duplicado: pago ya en estado terminal',
      });
      return { received: true };
    }

    pago.status = verifiedStatus as PaymentStatus;
    pago.metadata = { ...pago.metadata, webhookRaw: dto as unknown as Record<string, unknown> };

    // Actualizar en Odoo
    try {
      const odooState = this.mapearEstadoOdoo(status);
      const ref = `TM_order_${orderId}`;
      const txResults = await this.cb.buscarRegistrosOdoo('payment.transaction', [
        ['reference', '=', ref],
      ]) as OdooRecord[];
      const tx = txResults[0];
      if (tx?.id) {
        await this.cb.actualizarRegistroOdoo('payment.transaction', tx.id, { state: odooState });
      }
    } catch (err) {
      this.logger.warn('No se pudo actualizar payment.transaction en Odoo (Transfermovil)', err);
    }

    // Publicar evento vía Outbox (mismo enrutamiento por estado que EnZona)
    const meta = pago?.metadata as Record<string, unknown> | undefined;
    const paymentItems = meta?.items
      ?? (meta?.payload as Record<string, unknown> | undefined)?.items;
    await this.publicarEventoDePago({
      orderId,
      status: verifiedStatus,
      transactionId,
      items: paymentItems,
    });

    // Notificar al frontend vía WebSocket
    if (verifiedStatus === 'completed' || verifiedStatus === 'failed') {
      try {
        this.paymentsGateway.notificarPagoCompletado(pago?.orderId ?? orderId, verifiedStatus);
      } catch (err) {
        this.logger.warn(`No se pudo emitir WebSocket TM para orderId=${pago?.orderId ?? orderId}`);
      }
    }

    await this.pollingService.registrarWebhookEvent({
      transactionId,
      status: 'processed',
      orderId: pago?.orderId ?? orderId,
      payload: dto as unknown as Record<string, any>,
      signatureValid: true,
      processingTimeMs: Date.now() - startTime,
    });

    this.logger.log(`Pago Transfermovil ${transactionId} con estado ${status} procesado`);
    return { received: true };
  }

}
