import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment } from './payment.entity';
import { PaymentVerificationService } from './payment-verification.service';
import { StaticQrPayment, StaticQrPaymentStatus } from './static-qr-payment.entity';

/**
 * Minutos de validez del lease de asignación. Si el proceso muere a mitad, la
 * fila vuelve a estar disponible para otro operador tras este lapso.
 */
const LEASE_MINUTOS = 2;

interface RegistrarRecibidoInput {
  transactionId: string;
  amount?: number | null;
  currency?: string | null;
  vendorIdentityCode?: string | null;
  merchantOpId?: string | null;
  rawPayload?: Record<string, unknown> | null;
  status?: StaticQrPaymentStatus;
  paymentId?: number | null;
  orderId?: number | null;
  notes?: string | null;
}

/**
 * Bandeja de pagos recibidos por el QR estático del comercio.
 *
 * Un pago que no puede asociarse a una única orden pendiente se guarda como
 * `unassigned`; el administrador lo asigna manualmente a una orden o lo ignora.
 * La asignación reutiliza {@link PaymentVerificationService.finalizar} para no
 * duplicar transición atómica, Odoo, Outbox y WebSocket.
 */
@Injectable()
export class StaticQrPaymentService {
  private readonly logger = new Logger(StaticQrPaymentService.name);

  constructor(
    @InjectRepository(StaticQrPayment)
    private readonly repo: Repository<StaticQrPayment>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    private readonly verificationService: PaymentVerificationService,
  ) {}

  /**
   * Registra (o actualiza) un pago recibido. Es idempotente por
   * `enzona_transaction_id`: los reintentos del webhook no duplican filas.
   */
  async registrarRecibido(input: RegistrarRecibidoInput): Promise<StaticQrPayment> {
    const transactionId = String(input.transactionId ?? '').trim();
    if (!transactionId) {
      throw new ConflictException('El pago recibido no tiene transaction_id de EnZona');
    }

    const existente = await this.repo.findOneBy({ enzonaTransactionId: transactionId });
    if (existente) {
      if (input.status) existente.status = input.status;
      if (input.paymentId != null) existente.paymentId = input.paymentId;
      if (input.orderId != null) existente.orderId = input.orderId;
      if (input.amount != null) existente.amount = input.amount;
      if (input.notes) existente.notes = input.notes;
      if (input.rawPayload) existente.rawPayload = input.rawPayload;
      return this.repo.save(existente);
    }

    const nuevo = this.repo.create({
      enzonaTransactionId: transactionId,
      amount: input.amount ?? null,
      currency: (input.currency ?? 'CUP').toUpperCase(),
      vendorIdentityCode: input.vendorIdentityCode ?? null,
      merchantOpId: input.merchantOpId ?? null,
      rawPayload: input.rawPayload ?? null,
      status: input.status ?? 'unassigned',
      paymentId: input.paymentId ?? null,
      orderId: input.orderId ?? null,
      notes: input.notes ?? null,
      receivedAt: new Date(),
    });

    try {
      return await this.repo.save(nuevo);
    } catch (err: any) {
      // Dos webhooks simultáneos con el mismo transaction_id: gana el primero.
      if (err?.code === '23505') {
        const yaGuardado = await this.repo.findOneBy({ enzonaTransactionId: transactionId });
        if (yaGuardado) {
          // No perder el estado que traía el webhook perdedor (asignado,
          // pago/orden vinculados): se re-aplica lo recibido.
          if (input.status) yaGuardado.status = input.status;
          if (input.paymentId != null) yaGuardado.paymentId = input.paymentId;
          if (input.orderId != null) yaGuardado.orderId = input.orderId;
          if (input.amount != null) yaGuardado.amount = input.amount;
          if (input.notes) yaGuardado.notes = input.notes;
          if (input.rawPayload) yaGuardado.rawPayload = input.rawPayload;
          return this.repo.save(yaGuardado);
        }
      }
      throw err;
    }
  }

  /** Pagos recibidos que todavía no se asignaron ni se ignoraron. */
  async listarPendientes(): Promise<StaticQrPayment[]> {
    return this.repo.find({
      where: { status: 'unassigned' },
      order: { receivedAt: 'DESC' },
    });
  }

  /** Historial reciente (asignados e ignorados incluidos). */
  async listarRecientes(limite = 50): Promise<StaticQrPayment[]> {
    return this.repo.find({
      order: { receivedAt: 'DESC' },
      take: limite,
    });
  }

  /** ¿El administrador marcó esta transacción como ignorada? */
  async estaIgnorada(transactionId: string): Promise<boolean> {
    const item = await this.repo.findOneBy({ enzonaTransactionId: transactionId });
    return item?.status === 'ignored';
  }

  /**
   * Asigna un pago recibido a una orden que se creó con el método
   * `enzona_qr_statico`, vincula la transacción y completa el pago.
   *
   * La fila de la bandeja se reclama con un lease atómico antes de cualquier
   * efecto: dos asignaciones concurrentes del mismo pago no pueden completar
   * dos órdenes distintas.
   *
   * `force` permite asignar aunque el monto recibido no coincida con el de la
   * orden (el admin ve ambos montos antes de confirmar en el panel).
   */
  async asignar(
    id: number,
    orderId: number,
    opciones?: { actor?: string; force?: boolean },
  ): Promise<{ paymentId: number; orderId: number; status: string }> {
    const token = crypto.randomUUID();
    const item = await this.reclamar(id, token);

    try {
      const pago = await this.paymentRepo.findOne({
        where: { orderId, method: 'enzona_qr_statico' },
        order: { createdAt: 'DESC' },
      });
      if (!pago) {
        throw new ConflictException(
          `La orden ${orderId} no tiene un pago por QR estático. La orden debe haberse creado eligiendo «EnZona QR estático» en el checkout.`,
        );
      }
      if (pago.status === 'completed') {
        await this.marcarAsignado(item, pago, orderId, token, opciones?.actor);
        return { paymentId: pago.id, orderId, status: 'completed' };
      }
      if (pago.status === 'failed' || pago.status === 'refunded') {
        throw new ConflictException(`La orden ${orderId} tiene un pago en estado "${pago.status}" y no se puede completar`);
      }
      if (pago.enzonaTransactionId && pago.enzonaTransactionId !== item.enzonaTransactionId) {
        throw new ConflictException(
          `La orden ${orderId} ya está vinculada a otra transacción (${pago.enzonaTransactionId})`,
        );
      }

      const montoRecibido = item.amount != null ? Number(item.amount) : null;
      if (
        montoRecibido != null
        && Math.abs(montoRecibido - Number(pago.amount)) > 0.01
        && opciones?.force !== true
      ) {
        throw new ConflictException(
          `El monto recibido (${montoRecibido.toFixed(2)}) no coincide con la orden ${orderId} (${Number(pago.amount).toFixed(2)}). Confirma la asignación forzada si el monto es correcto.`,
        );
      }

      // Vincular la transacción antes de finalizar: el evento y el reembolso
      // posterior necesitan el transaction_uuid real de EnZona.
      const metadata = (pago.metadata ?? {}) as Record<string, unknown>;
      await this.paymentRepo.update(pago.id, {
        enzonaTransactionId: item.enzonaTransactionId,
        metadata: {
          ...metadata,
          qrStaticAssignment: {
            at: new Date().toISOString(),
            queueId: item.id,
            actor: opciones?.actor ?? null,
            amountEnzona: montoRecibido,
            amountOrden: Number(pago.amount),
            forced: opciones?.force === true,
          },
        } as Record<string, any>,
      });
      pago.enzonaTransactionId = item.enzonaTransactionId;

      const { transitionApplied } = await this.verificationService.finalizar(pago, 'completed', {
        source: 'admin_qr_statico_assignment',
        items: metadata['items'],
      });

      if (!transitionApplied) {
        const actual = await this.paymentRepo.findOneBy({ id: pago.id });
        if (actual?.status !== 'completed') {
          throw new ConflictException(
            'No se pudo completar el pago en este momento (verificación reciente en curso). Reintenta en unos segundos.',
          );
        }
      }

      await this.marcarAsignado(item, pago, orderId, token, opciones?.actor);
      this.logger.log(
        `Pago QR estático #${item.id} (tx=${item.enzonaTransactionId}, ${montoRecibido ?? 'monto desconocido'}) asignado a la orden ${orderId} (payment #${pago.id})`,
      );
      return { paymentId: pago.id, orderId, status: 'completed' };
    } catch (error) {
      // Liberar el lease para que otro operador pueda reintentar.
      await this.liberar(id, token);
      throw error;
    }
  }

  /** Marca un pago como ignorado (no se acredita a ninguna orden). */
  async ignorar(
    id: number,
    opciones?: { reason?: string; actor?: string },
  ): Promise<{ id: number; status: string }> {
    const actual = await this.repo.findOneBy({ id });
    if (!actual) throw new NotFoundException(`Pago QR estático #${id} no encontrado`);
    if (actual.status === 'assigned') {
      throw new ConflictException('Este pago ya fue asignado; no se puede ignorar');
    }

    const notas = opciones?.reason?.trim() || actual.notes || 'Ignorado por el administrador';

    // Transición atómica: solo se ignora si sigue sin asignar y sin lease vivo.
    const resultado = await this.repo
      .createQueryBuilder()
      .update(StaticQrPayment)
      .set({
        status: 'ignored',
        notes: notas,
        assignedAt: new Date(),
        assignedBy: opciones?.actor ?? null,
        claimedAt: null,
        claimedBy: null,
      })
      .where(
        `id = :id AND status = 'unassigned' AND (claimed_at IS NULL OR claimed_at < NOW() - INTERVAL '${LEASE_MINUTOS} minutes')`,
        { id },
      )
      .execute();

    if ((resultado.affected ?? 0) === 0) {
      const vigente = await this.repo.findOneBy({ id });
      if (vigente?.status === 'assigned') {
        throw new ConflictException('Este pago ya fue asignado; no se puede ignorar');
      }
      throw new ConflictException('Este pago está siendo asignado por otro usuario. Reintenta en unos segundos.');
    }

    this.logger.warn(`Pago QR estático #${id} (tx=${actual.enzonaTransactionId}) ignorado: ${notas}`);
    return { id, status: 'ignored' };
  }

  /**
   * Reclama la fila con un lease atómico y devuelve su estado actual.
   * Un lease vencido (proceso caído) puede volver a reclamarse.
   */
  private async reclamar(id: number, token: string): Promise<StaticQrPayment> {
    const resultado = await this.repo
      .createQueryBuilder()
      .update(StaticQrPayment)
      .set({ claimedAt: new Date(), claimedBy: token })
      .where(
        `id = :id AND status = 'unassigned' AND (claimed_at IS NULL OR claimed_at < NOW() - INTERVAL '${LEASE_MINUTOS} minutes')`,
        { id },
      )
      .execute();

    if ((resultado.affected ?? 0) === 0) {
      const actual = await this.repo.findOneBy({ id });
      if (!actual) throw new NotFoundException(`Pago QR estático #${id} no encontrado`);
      if (actual.status === 'assigned') {
        throw new ConflictException('Este pago ya fue asignado a una orden');
      }
      if (actual.status === 'ignored') {
        throw new ConflictException('Este pago fue ignorado; no se puede asignar');
      }
      throw new ConflictException('Este pago está siendo asignado por otro usuario. Reintenta en unos segundos.');
    }

    const reclamado = await this.repo.findOneBy({ id });
    if (!reclamado) throw new NotFoundException(`Pago QR estático #${id} no encontrado`);
    return reclamado;
  }

  /** Suelta el lease si la asignación falla (solo si seguimos siendo el dueño). */
  private async liberar(id: number, token: string): Promise<void> {
    try {
      await this.repo
        .createQueryBuilder()
        .update(StaticQrPayment)
        .set({ claimedAt: null, claimedBy: null })
        .where('id = :id AND claimed_by = :token', { id, token })
        .execute();
    } catch (err: any) {
      this.logger.warn(`No se pudo liberar el lease del pago QR estático #${id}: ${err?.message}`);
    }
  }

  /**
   * Cierra la asignación solo si seguimos siendo dueños del lease: si otro
   * proceso lo tomó (lease vencido y reclamado), no se marca como asignado.
   */
  private async marcarAsignado(
    item: StaticQrPayment,
    pago: Payment,
    orderId: number,
    token: string,
    actor?: string,
  ): Promise<void> {
    const resultado = await this.repo
      .createQueryBuilder()
      .update(StaticQrPayment)
      .set({
        status: 'assigned',
        paymentId: pago.id,
        orderId,
        assignedAt: new Date(),
        assignedBy: actor ?? null,
        claimedAt: null,
        claimedBy: null,
      })
      .where('id = :id AND claimed_by = :token', { id: item.id, token })
      .execute();

    if ((resultado.affected ?? 0) === 0) {
      throw new ConflictException(
        'El pago fue reclamado por otra operación mientras se asignaba. Revisa la bandeja antes de reintentar.',
      );
    }

    item.status = 'assigned';
    item.paymentId = pago.id;
    item.orderId = orderId;
    item.assignedAt = new Date();
    item.assignedBy = actor ?? null;
    item.claimedAt = null;
    item.claimedBy = null;
  }
}
