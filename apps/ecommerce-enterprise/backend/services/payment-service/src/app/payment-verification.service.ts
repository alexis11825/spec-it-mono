import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryRunner, Repository } from 'typeorm';
import { RedisService } from '@project/redis';
import { OutboxService } from '@project/outbox';
import { CircuitBreakerService } from './circuit-breaker.service';
import { Payment, PaymentStatus } from './payment.entity';
import { mapEnzonaStatusOrDefault } from './payment-status.mapper';
import { PaymentsGateway } from './payments.gateway';

const ESTADOS_TERMINALES: PaymentStatus[] = ['completed', 'failed', 'refunded', 'pending_verification'];
const VERIFY_THROTTLE_TTL = 15;

interface VerificationResult {
  newStatus: PaymentStatus;
  transitionApplied: boolean;
}

interface FinalizeOptions {
  source?: string;
  items?: unknown;
  signatureValid?: boolean;
}

/**
 * Servicio compartido de verificación y finalización de pagos.
 * Evita duplicación entre PaymentService (creación/webhook) y
 * PaymentPollingService (cron). Centraliza:
 * - Dispatch QR vs Wallet
 * - Transición atómica + Odoo + Outbox + WebSocket
 * - Throttle Redis para verificación bajo demanda
 */
@Injectable()
export class PaymentVerificationService {
  private readonly logger = new Logger(PaymentVerificationService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    private readonly dataSource: DataSource,
    private readonly cb: CircuitBreakerService,
    private readonly outbox: OutboxService,
    private readonly redisService: RedisService,
    private readonly paymentsGateway: PaymentsGateway,
  ) {}

  /**
   * Verifica el estado real del pago en EnZona (Wallet o QR) y devuelve
   * el nuevo estado interno sin persistir.
   */
  async verificarEstado(pago: Payment): Promise<PaymentStatus | null> {
    // QR estático del comercio: sin transaction_uuid no hay nada que consultar
    // (el código del comercio no es un recurso de pago). Devolver el estado
    // actual evita que la verificación bajo demanda lo revierta a `pending`.
    if (pago.method === 'enzona_qr_statico') {
      if (!pago.enzonaTransactionId) return pago.status;
      return this.verificarEstadoWallet(pago.enzonaTransactionId);
    }

    // Los pagos QR se verifican contra la QRAPI (GET /qr/{qr_code}); puede
    // ocurrir que sólo tengamos qrCode y no enzonaTransactionId.
    if (pago.method === 'enzona_qr' && pago.qrCode) {
      return this.verificarEstadoQR(pago);
    }

    if (!pago.enzonaTransactionId) {
      this.logger.warn(`Pago #${pago.id} sin enzonaTransactionId ni qrCode — no se puede verificar`);
      return 'pending';
    }

    return this.verificarEstadoWallet(pago.enzonaTransactionId);
  }

  /**
   * Verifica un pago QR: consulta la QRAPI (GET /qr/{qr_code}).
   * Si la respuesta expone un `transaction_uuid` del pago real y está en
   * 1116 (confirmado), reutiliza la verificación Wallet (GET /payments + POST /complete).
   * En otro caso, mapea directamente el estado del QR.
   */
  private async verificarEstadoQR(pago: Payment): Promise<PaymentStatus | null> {
    const qrCode = pago.qrCode!;
    const logPrefix = `[QR VERIFY] pago #${pago.id} qrCode=${qrCode}`;

    try {
      this.logger.log(`${logPrefix} consultando QRAPI...`);
      const estadoQR = await this.cb.consultarEstadoQREnzona(qrCode);
      this.logger.log(`${logPrefix} respuesta QRAPI: ${JSON.stringify(estadoQR)}`);

      const qrStatusCodeRaw = estadoQR?.status_code ?? estadoQR?.statusCode;
      const qrStatusCode = Number(qrStatusCodeRaw);
      const qrStatusDenom = String(estadoQR?.status_denom ?? estadoQR?.status ?? '');
      const qrTxUuid = estadoQR?.transaction_uuid;

      // Sin status_code: no podemos verificar vía QR. Dependemos del webhook.
      // Devolvemos null para que el caller NO finalice el pago y lo deje pending.
      if (Number.isNaN(qrStatusCode) || qrStatusCodeRaw === undefined || qrStatusCodeRaw === null) {
        this.logger.warn(`${logPrefix} QRAPI sin status_code → no verificable vía QR; esperando webhook`);
        return null;
      }

      // Si la QRAPI expone la referencia del pago real (transaction_uuid) y está
      // en 1116 (confirmado), usamos la verificación Wallet completa (GET + POST /complete).
      if (qrTxUuid && qrStatusCode === 1116) {
        const txId = String(qrTxUuid);
        this.logger.log(`${logPrefix} QRAPI expone transaction_uuid=${txId} con 1116 → verificando con flujo Wallet...`);
        const walletStatus = await this.verificarEstadoWallet(txId);
        if (walletStatus === 'completed' || walletStatus === 'failed') {
          return walletStatus;
        }
      }

      // Mapear directamente el estado del QR
      const status = mapEnzonaStatusOrDefault(qrStatusCode, qrStatusDenom);
      this.logger.log(`${logPrefix} mapeo QR status_code=${qrStatusCode} (${qrStatusDenom}) → ${status}`);
      return status;
    } catch (err) {
      this.logger.warn(`${logPrefix} error en QRAPI: ${err instanceof Error ? err.message : err} → pending`);
      return 'pending';
    }
  }

  /**
   * Verifica un pago Wallet por su transaction_id.
   * Flujo: GET /payments/{id} → si 1116 → POST /payments/{id}/complete → mapear resultado.
   */
  private async verificarEstadoWallet(transactionId: string): Promise<PaymentStatus> {
    const MAX_INTENTOS_PROCESANDO = 3;
    const DELAY_PROCESANDO_MS = 20_000;
    const PROCESANDO: number[] = [1120, 1121];
    const PENDIENTES: number[] = [5001, 900900, 4065];

    try {
      // Paso 1: GET /payments/{id}
      const estado = await this.cb.consultarEstadoEnzona(transactionId);
      const statusCode = Number(estado?.status_code ?? estado?.statusCode);

      // Estados terminales claros
      if (statusCode === 1111 || estado?.status === 'completed' || estado?.status === 'paid') return 'completed';
      if (statusCode === 1112 || estado?.status === 'failed') return 'failed';
      if (statusCode === 1113) return 'pending';
      if (PENDIENTES.includes(statusCode)) return 'pending_verification';

      // 1116 → POST /payments/{id}/complete
      if (statusCode === 1116 || estado?.status === 'confirmed') {
        for (let intento = 0; intento < MAX_INTENTOS_PROCESANDO; intento++) {
          const complete = await this.cb.completarPagoEnzona(transactionId);
          const completeCode = Number(complete?.status_code ?? complete?.statusCode);

          if (completeCode === 1111) return 'completed';
          if (completeCode === 1112) return 'failed';
          if (PROCESANDO.includes(completeCode)) {
            if (intento < MAX_INTENTOS_PROCESANDO - 1) {
              await new Promise((r) => setTimeout(r, DELAY_PROCESANDO_MS));
              continue;
            }
            return 'pending_verification';
          }
          if (PENDIENTES.includes(completeCode)) return 'pending_verification';

          this.logger.warn(`Código /complete inesperado: ${completeCode} para ${transactionId}`);
          return 'pending_verification';
        }
      }

      return 'pending';
    } catch (err) {
      this.logger.warn(`Error verificando Wallet ${transactionId}: ${err instanceof Error ? err.message : err} → pending`);
      return 'pending';
    }
  }

  /**
   * Ejecuta la transición atómica del pago al nuevo estado, actualiza Odoo,
   * publica en Outbox y notifica por WebSocket.
   * Retorna si la transición se aplicó (solo uno gana ante race con webhook).
   */
  async finalizar(
    pago: Payment,
    newStatus: PaymentStatus,
    options: FinalizeOptions = {},
  ): Promise<VerificationResult> {
    const { source = 'verification', items, signatureValid = true } = options;

    if (ESTADOS_TERMINALES.includes(pago.status) && pago.status !== 'pending_verification') {
      this.logger.warn(`Pago #${pago.id} ya en estado terminal ${pago.status} — no se finaliza`);
      return { newStatus: pago.status, transitionApplied: false };
    }

    // Throttle: si ya hubo verificación reciente (<15s), saltar
    const throttleKey = `pay:verify:${pago.id}`;
    const throttleSet = await this.redisService.setNx(throttleKey, '1', VERIFY_THROTTLE_TTL);
    if (!throttleSet) {
      this.logger.log(`Pago #${pago.id} throttle activo — omitiendo verificación bajo demanda`);
      return { newStatus: pago.status, transitionApplied: false };
    }

    // Transición atómica + Outbox en la misma transacción: si el proceso cae
    // entre el UPDATE y el evento, no queda ni pago finalizado sin evento ni
    // evento sin transición. Dos verificaciones concurrentes → un solo evento.
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    let aplicado = false;
    try {
      const resultado = await qr.manager
        .createQueryBuilder()
        .update(Payment)
        .set({
          status: newStatus,
          webhookReceivedAt: new Date(),
          metadata: {
            ...(pago.metadata as Record<string, any> | undefined),
            lastVerification: { status: newStatus, at: new Date().toISOString(), source },
          } as Record<string, any>,
        })
        .where('id = :id AND status NOT IN (:...terminales)', {
          id: pago.id,
          terminales: ['completed', 'failed', 'refunded'],
        })
        .execute();

      aplicado = (resultado.affected ?? 0) > 0;
      if (aplicado) {
        await this.guardarEventoTransaccional(qr, pago, newStatus, items, source, signatureValid);
      }
      await qr.commitTransaction();
    } catch (err) {
      await qr.rollbackTransaction();
      throw err;
    } finally {
      await qr.release();
    }

    if (!aplicado) {
      // Otro proceso (webhook/polling) ya aplicó la transición
      const actual = await this.paymentRepo.findOneBy({ id: pago.id });
      return { newStatus: actual?.status ?? pago.status, transitionApplied: false };
    }

    this.logger.log(`Pago #${pago.id} → ${newStatus} (source: ${source})`);

    // Actualizar Odoo por odooTransactionId (guardado en metadata al crear)
    await this.actualizarOdooSiAplica(pago, newStatus);

    // Notificar WebSocket
    if (newStatus === 'completed' || newStatus === 'failed') {
      try {
        this.paymentsGateway.notificarPagoCompletado(pago.orderId, newStatus);
      } catch (err) {
        this.logger.warn(`WebSocket falló para orderId=${pago.orderId}: ${err instanceof Error ? err.message : err}`);
      }
    }

    return { newStatus, transitionApplied: true };
  }

  private async actualizarOdooSiAplica(pago: Payment, status: PaymentStatus): Promise<void> {
    const metadata = (pago.metadata as Record<string, unknown> | undefined) ?? {};
    const odooTxId = metadata.odooTransactionId as number | undefined;
    const ref = `order_${pago.orderId}`;

    try {
      let txId = odooTxId;
      if (!txId) {
        const results = await this.cb.buscarRegistrosOdoo('payment.transaction', [
          ['reference', '=', ref],
        ]) as Array<{ id: number }>;
        txId = results[0]?.id;
      }
      if (txId) {
        const odooState = this.mapearEstadoOdoo(status);
        await this.cb.actualizarRegistroOdoo('payment.transaction', txId, { state: odooState });
        this.logger.log(`Odoo payment.transaction ${txId} → ${odooState} (interno: ${status})`);
      } else {
        this.logger.warn(`No se encontró payment.transaction con reference=${ref} en Odoo`);
      }
    } catch (err) {
      this.logger.warn(`No se pudo actualizar payment.transaction en Odoo: ${err instanceof Error ? err.message : err}`);
    }
  }

  private mapearEstadoOdoo(estado: string): string {
    const mapa: Record<string, string> = {
      pending: 'pending',
      completed: 'done',
      failed: 'error',
      refunded: 'cancel',
    };
    return mapa[estado] ?? estado;
  }

  private async guardarEventoTransaccional(
    qr: QueryRunner,
    pago: Payment,
    status: PaymentStatus,
    items?: unknown,
    source?: string,
    signatureValid = true,
  ): Promise<void> {
    const payload: Record<string, unknown> = {
      orderId: pago.orderId,
      status,
      transactionId: pago.enzonaTransactionId,
      items: items ?? (pago.metadata as Record<string, unknown> | undefined)?.items,
    };
    if (source) payload.source = source;
    if (!signatureValid) payload.signatureValid = false;

    if (status === 'completed') {
      await this.outbox.guardarTransaccional(qr, 'payment.completed', payload);
    } else if (status === 'failed') {
      await this.outbox.guardarTransaccional(qr, 'payment.failed', {
        ...payload,
        reason: 'Pago reportado como fallido por la pasarela',
      });
    } else {
      this.logger.warn(`Pago ${pago.enzonaTransactionId} en "${status}" — sin evento de orden`);
    }
  }
}
