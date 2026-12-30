import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { Payment, PaymentStatus } from './payment.entity';
import { WebhookEvent, WebhookEventStatus } from './webhook-event.entity';
import { OutboxService } from '@project/outbox';
import { PaymentVerificationService } from './payment-verification.service';
import { CircuitBreakerService } from './circuit-breaker.service';
import { StaticQrPaymentService } from './static-qr-payment.service';

/** Tiempo máximo antes de que un pago pending se considere stuck (10 minutos) */
const PENDING_TIMEOUT_MS = 10 * 60 * 1000;

/** Tiempo máximo antes de marcar un pago como failed si EnZona confirma que sigue pendiente (60 minutos) */
const FAILED_TIMEOUT_MS = 60 * 60 * 1000;

/** Máximo de intentos de procesamiento de webhook antes de DLQ */
const MAX_WEBHOOK_INTENTOS = 5;

/** Códigos de transacción de EnZona para pagos a comercio por QR. */
const CODIGOS_PAGO_QR = ['1504', '1505'];

/** Tolerancia al comparar montos en CUP (evita falsos negativos por decimales). */
const TOLERANCIA_MONTO = 0.001;

/** Pago devuelto por `GET /payments` (solo los campos usados al conciliar). */
interface EnzonaPagoListadoQR {
  transaction_uuid?: string;
  merchant_op_id?: string;
  transaction_code?: string | number;
  transaction_created_at?: string;
  amount?: { total?: string | number; [key: string]: unknown };
  [key: string]: unknown;
}

@Injectable()
export class PaymentPollingService {
  private readonly logger = new Logger(PaymentPollingService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(WebhookEvent)
    private readonly webhookEventRepo: Repository<WebhookEvent>,
    private readonly outbox: OutboxService,
    private readonly verificationService: PaymentVerificationService,
    private readonly cb: CircuitBreakerService,
    private readonly staticQrService: StaticQrPaymentService,
  ) {}

  /**
   * Cron cada 2 minutos: verifica pagos en estado `pending` que llevan
   * más de PENDING_TIMEOUT_MS sin recibir webhook.
   * Delegación en {@link PaymentVerificationService}: el despacho QR vs Wallet,
   * el flujo GET /payments → POST /complete, la transición atómica, Odoo,
   * Outbox y WebSocket viven en el servicio compartido.
   */
  @Cron('*/2 * * * *')
  async verificarPagosPendientes(): Promise<void> {
    const pagosStuck = await this.paymentRepo.find({
      where: {
        status: In(['pending', 'pending_verification'] as PaymentStatus[]),
      },
    });
    if (pagosStuck.length === 0) return;

    // La antigüedad se calcula en PostgreSQL: `created_at` es timestamp sin
    // zona y la zona de la sesión de BD puede no coincidir con la del proceso
    // Node. Comparar contra un Date de JS marcó failed el pago #90 a los 53 s
    // de crearse con origen `polling_60min_failed`.
    const pendientes = pagosStuck.filter(
      (pago) =>
        pago.status === 'pending' &&
        (pago.enzonaTransactionId || pago.qrCode) &&
        pago.method !== 'enzona_qr_statico',
    );
    const antiguedadPorPago = await this.obtenerAntiguedadMs(pendientes);

    for (const pago of pagosStuck) {
      if (!pago.enzonaTransactionId && !pago.qrCode) continue;
      // El QR estático se reconcilia por monto con GET /payments, no por
      // consulta de estado: su código de comercio no es un recurso de pago.
      if (pago.method === 'enzona_qr_statico') continue;

      // Los pagos que ya quedaron en pending_verification (p. ej. QR creados
      // así o sin webhook) se rechequean en cada pasada de 2 min para detectar
      // la confirmación sin esperar al cron horario.
      if (pago.status === 'pending_verification') {
        try {
          const nuevoStatus = await this.verificationService.verificarEstado(pago);
          if (nuevoStatus && nuevoStatus !== pago.status) {
            await this.verificationService.finalizar(pago, nuevoStatus, {
              source: 'polling_pending_verification',
              items: (pago.metadata as Record<string, unknown> | undefined)?.items,
            });
          }
        } catch (err: any) {
          this.logger.warn(
            `No se pudo recheck estado de EnZona para pago #${pago.id}: ${err.message}`,
          );
        }
        continue;
      }

      const antiguedadMs = antiguedadPorPago.get(pago.id);
      if (antiguedadMs === undefined) continue;

      // Si es mayor a 60 min, decidir si marcar failed o pending_verification
      if (antiguedadMs > FAILED_TIMEOUT_MS) {
        try {
          const nuevoStatus = await this.verificationService.verificarEstado(pago);
          if (nuevoStatus === null) {
            // QR sin status_code → esperar webhook, pasar a pending_verification
            await this.verificationService.finalizar(pago, 'pending_verification', {
              source: 'polling_60min_awaiting_webhook',
              items: (pago.metadata as Record<string, unknown> | undefined)?.items,
            });
          } else if (nuevoStatus !== pago.status) {
            await this.verificationService.finalizar(pago, nuevoStatus, {
              source: 'polling_60min',
              items: (pago.metadata as Record<string, unknown> | undefined)?.items,
            });
          } else {
            // Estado no cambió → marcar failed
            await this.verificationService.finalizar(pago, 'failed', {
              source: 'polling_60min_failed',
              items: (pago.metadata as Record<string, unknown> | undefined)?.items,
            });
          }
        } catch (err: any) {
          await this.verificationService.finalizar(pago, 'failed', {
            source: 'polling_60min_error',
            items: (pago.metadata as Record<string, unknown> | undefined)?.items,
          });
        }
        continue;
      }

      // Si es mayor a 10 min pero menor a 60 min, solo verificar (sin finalizar si null)
      if (antiguedadMs > PENDING_TIMEOUT_MS) {
        try {
          const nuevoStatus = await this.verificationService.verificarEstado(pago);
          if (nuevoStatus && nuevoStatus !== pago.status) {
            await this.verificationService.finalizar(pago, nuevoStatus, {
              source: 'polling_pending',
              items: (pago.metadata as Record<string, unknown> | undefined)?.items,
            });
          }
        } catch (err: any) {
          this.logger.warn(
            `No se pudo consultar estado de EnZona para pago #${pago.id}: ${err.message}`,
          );
        }
      }
    }
  }

  /** Antigüedad en milisegundos de cada pago, calculada por PostgreSQL. */
  private async obtenerAntiguedadMs(pagos: Payment[]): Promise<Map<number, number>> {
    const ids = pagos.map((pago) => pago.id);
    if (ids.length === 0) return new Map();
    const filas: Array<{ id: number; antiguedadMs: string | number }> =
      await this.paymentRepo
        .createQueryBuilder('p')
        .select('p.id', 'id')
        .addSelect('EXTRACT(EPOCH FROM (NOW() - p.created_at)) * 1000', 'antiguedadMs')
        .where('p.id IN (:...ids)', { ids })
        .getRawMany();
    return new Map(
      (filas ?? []).map((fila) => [Number(fila.id), Number(fila.antiguedadMs)]),
    );
  }

  /**
   * Cron cada hora: verifica pagos en estado `pending_verification` que esperan
   * a que EnZona resuelva códigos como 5001, 900900, 4065 o pagos "procesando" (1120/1121).
   * Se ejecuta cada hora (no cada 15 min) según recomienda soporte de EnZona.
   */
  @Cron('0 * * * *')
  async verificarPagosPendientesVerificacion(): Promise<void> {
    const pagosPendientes = await this.paymentRepo.find({
      where: { status: 'pending_verification' as PaymentStatus },
    });

    for (const pago of pagosPendientes) {
      if (!pago.enzonaTransactionId && !pago.qrCode) continue;
      // Sin transaction_uuid no hay nada que consultar en EnZona: lo resuelve
      // la reconciliación por monto o el webhook.
      if (pago.method === 'enzona_qr_statico' && !pago.enzonaTransactionId) continue;

      this.logger.log(
        `Pago #${pago.id} (orderId=${pago.orderId}) en pending_verification — rechequeando estado a EnZona`,
      );

      try {
        const nuevoStatus = await this.verificationService.verificarEstado(pago);
        if (nuevoStatus && nuevoStatus !== pago.status) {
          await this.verificationService.finalizar(pago, nuevoStatus, {
            source: 'polling_pending_verification',
            items: (pago.metadata as Record<string, unknown> | undefined)?.items,
          });
        }
      } catch (err: any) {
        this.logger.warn(
          `No se pudo recheck estado de EnZona para pago #${pago.id}: ${err.message}`,
        );
      }
    }
  }

  /**
   * Cron cada 5 minutos: reconcilia pagos del QR estático que no recibieron
   * webhook. Como el QR del comercio no tiene `notify_url` por transacción, se
   * buscan en `GET /payments` (transaction_code 1504/1505) por monto + ventana;
   * solo se cierra si hay una coincidencia única y no reclamada por otra orden.
   */
  @Cron('*/5 * * * *')
  async reconciliarPagosQRStatico(): Promise<void> {
    const ahora = Date.now();
    const pendientes = await this.paymentRepo.find({
      where: {
        method: 'enzona_qr_statico',
        status: In(['pending', 'pending_verification'] as PaymentStatus[]),
      },
    });

    const objetivo = pendientes.filter(
      (p) => !p.enzonaTransactionId && ahora - p.createdAt.getTime() > 2 * 60_000,
    );
    if (objetivo.length === 0) return;

    const ventanaMin = this.ventanaQRStatico();
    const toDateOnly = (d: Date) => d.toISOString().slice(0, 10);
    const desde = new Date(Math.min(...objetivo.map((p) => p.createdAt.getTime())) - 24 * 60 * 60_000);
    const hasta = new Date(Math.max(...objetivo.map((p) => p.createdAt.getTime())) + 48 * 60 * 60_000);

    const respuesta = await this.cb.listarPagosEnzona({
      limit: 200,
      offset: 0,
      startDate: toDateOnly(desde),
      endDate: toDateOnly(hasta),
    });
    const pagosEnzona = this.extraerPagosDeListado(respuesta);
    if (pagosEnzona.length === 0) return;

    const usadas = new Set(
      (
        await this.paymentRepo.find({
          where: { enzonaTransactionId: Not(IsNull()) },
          select: ['enzonaTransactionId'],
        })
      )
        .map((p) => String(p.enzonaTransactionId ?? ''))
        .filter(Boolean),
    );

    for (const pago of objetivo) {
      const desdePago = pago.createdAt.getTime() - ventanaMin * 60_000;
      const hastaPago = pago.createdAt.getTime() + ventanaMin * 60_000;

      const candidatos = pagosEnzona.filter((c) => {
        const uuid = String(c.transaction_uuid ?? '').trim();
        if (!uuid || usadas.has(uuid)) return false;
        if (!CODIGOS_PAGO_QR.includes(String(c.transaction_code ?? ''))) return false;
        const monto = Number(c.amount?.total ?? 0);
        if (!Number.isFinite(monto) || Math.abs(monto - Number(pago.amount)) >= TOLERANCIA_MONTO) {
          return false;
        }
        const fecha = c.transaction_created_at ? new Date(c.transaction_created_at).getTime() : NaN;
        if (Number.isFinite(fecha) && (fecha < desdePago || fecha > hastaPago)) return false;
        return true;
      });

      if (candidatos.length !== 1) {
        if (candidatos.length > 1) {
          this.logger.warn(
            `QR estático #${pago.id}: ${candidatos.length} pagos candidatos en EnZona — se deja para conciliación manual`,
          );
        }
        continue;
      }

      const match = candidatos[0];
      const uuid = String(match.transaction_uuid).trim();
      if (await this.staticQrService.estaIgnorada(uuid)) continue;

      const claim = await this.paymentRepo
        .createQueryBuilder()
        .update(Payment)
        .set({ enzonaTransactionId: uuid })
        .where('id = :id AND enzona_transaction_id IS NULL', { id: pago.id })
        .execute();
      if ((claim.affected ?? 0) === 0) continue;

      usadas.add(uuid);
      pago.enzonaTransactionId = uuid;

      const estado = await this.verificationService.verificarEstado(pago);
      if (estado === 'completed' || estado === 'failed') {
        await this.verificationService.finalizar(pago, estado, {
          source: 'reconciliacion_qr_statico',
          items: (pago.metadata as Record<string, unknown> | undefined)?.items,
        });
      }

      await this.staticQrService.registrarRecibido({
        transactionId: uuid,
        amount: Number(match.amount?.total ?? pago.amount),
        currency: pago.currency,
        merchantOpId: match.merchant_op_id ? String(match.merchant_op_id) : null,
        rawPayload: match as unknown as Record<string, unknown>,
        status: 'assigned',
        paymentId: pago.id,
        orderId: pago.orderId,
      });

      this.logger.log(
        `QR estático #${pago.id} (orden ${pago.orderId}) reconciliado por monto con tx=${uuid} → ${estado}`,
      );
    }
  }

  /** Ventana (minutos) para correlacionar un pago del QR estático con una orden. */
  private ventanaQRStatico(): number {
    const n = Number(process.env.ENZONA_STATIC_QR_WINDOW_MINUTES ?? 60);
    return Number.isFinite(n) && n > 0 ? n : 60;
  }

  /** Extrae la lista de pagos desde la respuesta de `GET /payments`. */
  private extraerPagosDeListado(respuesta: Record<string, unknown> | null): EnzonaPagoListadoQR[] {
    if (!respuesta) return [];
    if (Array.isArray(respuesta['payments'])) {
      return respuesta['payments'] as EnzonaPagoListadoQR[];
    }
    for (const clave of ['data', 'items', 'results']) {
      const valor = respuesta[clave];
      if (Array.isArray(valor)) return valor as EnzonaPagoListadoQR[];
    }
    return [];
  }

  /**
   * Registra un evento de webhook en la tabla de log.
   * Retorna el evento creado para seguimiento.
   */
  async registrarWebhookEvent(params: {
    transactionId: string;
    status: WebhookEventStatus;
    orderId?: number;
    payload?: Record<string, any>;
    signatureValid?: boolean;
    processingTimeMs?: number;
    errorMessage?: string;
  }): Promise<WebhookEvent> {
    const event = this.webhookEventRepo.create({
      transactionId: params.transactionId,
      status: params.status,
      orderId: params.orderId ?? null,
      payload: params.payload ?? null,
      signatureValid: params.signatureValid ?? false,
      processingTimeMs: params.processingTimeMs ?? null,
      errorMessage: params.errorMessage ?? null,
      intentos: 0,
    });
    await this.webhookEventRepo.save(event);
    return event;
  }

  /**
   * Valida que el webhook llegue dentro de una ventana temporal razonable.
   * Si el pago fue creado hace más de WEBHOOK_WINDOW_MINUTES, se rechaza.
   */
  validarVentanaTemporal(pago: Payment): boolean {
    const WEBHOOK_WINDOW_MINUTES = 60;
    const now = new Date();
    const diffMs = now.getTime() - pago.createdAt.getTime();
    const diffMin = diffMs / 60000;

    if (diffMin > WEBHOOK_WINDOW_MINUTES) {
      this.logger.warn(
        `Webhook fuera de ventana temporal: pago #${pago.id} creado hace ${Math.round(diffMin)} min (máximo ${WEBHOOK_WINDOW_MINUTES} min)`,
      );
      return false;
    }
    return true;
  }

  /**
   * Procesa webhooks fallidos que no han excedido el máximo de intentos.
   * Se ejecuta cada 5 minutos.
   */
  @Cron('*/5 * * * *')
  async reintentarWebhooksFallidos(): Promise<void> {
    const fallidos = await this.webhookEventRepo.find({
      where: { status: 'failed' as WebhookEventStatus },
    });

    for (const event of fallidos) {
      if (event.intentos >= MAX_WEBHOOK_INTENTOS) {
        event.status = 'dead_lettered' as WebhookEventStatus;
        event.deadLetteredAt = new Date();
        await this.webhookEventRepo.save(event);
        this.logger.error(
          `WebhookEvent ${event.id} (txId=${event.transactionId}) movido a DLQ tras ${MAX_WEBHOOK_INTENTOS} intentos`,
        );
        continue;
      }

      event.intentos++;
      await this.webhookEventRepo.save(event);
      this.logger.log(`WebhookEvent ${event.id} reintento ${event.intentos}/${MAX_WEBHOOK_INTENTOS}`);
    }
  }
}
