import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, QueryRunner } from 'typeorm';
import { EventEmitter } from 'events';
import { RedisService } from '@project/redis';
import { OutboxMensajeEntity } from './outbox-mensaje.entity';

/**
 * Evento emitido cuando un mensaje es movido a la Dead Letter Queue.
 * Permite que servicios externos (ej. notification-service) reaccionen ante fallos de entrega.
 */
export interface OutboxDLQEvent {
  id: string;
  canal: string;
  payload: string;
  intentos: number;
  ultimoError?: string | null;
  creadoEn: Date;
  deadLetteredEn: Date | null;
}

/**
 * Servicio Outbox que garantiza la entrega eventual de eventos a Redis Streams.
 *
 * Flujo:
 * 1. Al producir un evento, se guarda en la tabla outbox_mensaje (PostgreSQL)
 * 2. Un proceso en segundo plano (polling) lee los mensajes pendientes
 * 3. Intenta publicar en Redis Streams; si falla, incrementa el contador de intentos
 * 4. Al tener éxito, marca el mensaje como publicado
 * 5. Si excede MAX_INTENTOS, se marca como deadLettered (Dead Letter Queue)
 * 6. Limpia mensajes publicados con más de 1 hora de antigüedad
 *
 * Los mensajes se publican en Streams con nombre = canal, permitiendo
 * consumer groups y replay de mensajes (a diferencia de Pub/Sub fire-and-forget).
 */
@Injectable()
export class OutboxService {
  private readonly logger = new Logger(OutboxService.name);
  private readonly emitter = new EventEmitter();
  private timeoutId?: ReturnType<typeof setTimeout>;
  private isProcessing = false;
  private readonly MAX_INTENTOS = 5;
  private readonly INTERVALO_MS = 5000;

  constructor(
    private readonly redis: RedisService,
    @InjectRepository(OutboxMensajeEntity)
    private readonly repo: Repository<OutboxMensajeEntity>,
  ) {}

  /**
   * Inicia el proceso de polling que procesa mensajes pendientes.
   * Usa setTimeout recursivo para evitar solapamiento entre ejecuciones.
   */
  iniciar() {
    this.logger.log('Iniciando Outbox polling...');
    this.agendarProximoCiclo();
  }

  /**
   * Detiene el proceso de polling.
   */
  detener() {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = undefined;
      this.logger.log('Outbox polling detenido');
    }
  }

  private agendarProximoCiclo() {
    this.timeoutId = setTimeout(async () => {
      await this.procesarPendientes();
      this.agendarProximoCiclo();
    }, this.INTERVALO_MS);
  }

  /**
   * Guarda un mensaje en el outbox dentro de la misma transacción del QueryRunner.
   * Garantiza consistencia: si la operación de negocio falla, el outbox también se revierte.
   */
  async guardarTransaccional(
    qr: QueryRunner,
    canal: string,
    payload: object,
  ): Promise<string> {
    const id = crypto.randomUUID();
    const mensaje = new OutboxMensajeEntity();
    mensaje.id = id;
    mensaje.canal = canal;
    mensaje.payload = JSON.stringify(payload);
    mensaje.publicado = false;
    mensaje.deadLettered = false;
    mensaje.intentos = 0;
    await qr.manager.save(mensaje);
    this.logger.log(
      `Outbox (transaccional): mensaje ${id} guardado para stream ${canal}`,
    );
    return id;
  }

  /**
   * Guarda un mensaje en el outbox para entrega eventual.
   */
  async guardar(canal: string, payload: object): Promise<string> {
    const id = crypto.randomUUID();
    const mensaje = this.repo.create({
      id,
      canal,
      payload: JSON.stringify(payload),
      publicado: false,
      deadLettered: false,
      intentos: 0,
    });
    await this.repo.save(mensaje);
    this.logger.log(`Outbox: mensaje ${id} guardado para stream ${canal}`);

    await this.procesarPendientes();

    return id;
  }

  /**
   * Procesa todos los mensajes pendientes.
   * Guardia de concurrencia: si una ejecución anterior aún no terminó, se salta.
   * Los mensajes se ordenan por createdAt para garantizar orden de publicación.
   * Los que exceden MAX_INTENTOS se marcan como deadLettered en vez de ignorarse.
   */
  private async procesarPendientes() {
    if (this.isProcessing) {
      this.logger.warn(
        'Outbox: procesarPendientes ya en ejecución — se salta este ciclo',
      );
      return;
    }
    this.isProcessing = true;

    try {
      const pendientes = await this.repo.find({
        where: { publicado: false, deadLettered: false },
        order: { creadoEn: 'ASC' },
      });

      for (const mensaje of pendientes) {
        if (mensaje.intentos >= this.MAX_INTENTOS) {
          mensaje.deadLettered = true;
          mensaje.deadLetteredEn = new Date();
          await this.repo.save(mensaje);
          this.logger.error(
            `Outbox DLQ: mensaje ${mensaje.id} movido a Dead Letter Queue tras ${this.MAX_INTENTOS} intentos (stream=${mensaje.canal})`,
          );
          // Emitir evento DLQ para que servicios externos puedan reaccionar
          const dlqEvent: OutboxDLQEvent = {
            id: mensaje.id,
            canal: mensaje.canal,
            payload: mensaje.payload,
            intentos: mensaje.intentos,
            ultimoError: mensaje.ultimoError,
            creadoEn: mensaje.creadoEn,
            deadLetteredEn: mensaje.deadLetteredEn,
          };
          this.emitter.emit('dlq', dlqEvent);
          continue;
        }

        try {
          const result = await this.redis.xadd(mensaje.canal, mensaje.payload);
          if (!result) {
            mensaje.intentos++;
            mensaje.ultimoError =
              'xadd retornó null (circuit breaker fallback o Redis no disponible)';
            await this.repo.save(mensaje);
            this.logger.warn(
              `Outbox: xadd retornó null para ${mensaje.id} — NO se marca como publicado (intento ${mensaje.intentos}/${this.MAX_INTENTOS})`,
            );
            continue;
          }
          mensaje.publicado = true;
          mensaje.publicadoEn = new Date();
          await this.repo.save(mensaje);
          this.logger.log(
            `Outbox: mensaje ${mensaje.id} publicado en stream ${mensaje.canal}`,
          );
        } catch (error) {
          mensaje.intentos++;
          mensaje.ultimoError = String(error);
          await this.repo.save(mensaje);
          this.logger.warn(
            `Outbox: fallo al publicar ${mensaje.id} (intento ${mensaje.intentos}/${this.MAX_INTENTOS})`,
          );
        }
      }

      const unaHoraAtras = new Date(Date.now() - 3600000);
      await this.repo.delete({
        publicado: true,
        publicadoEn: LessThan(unaHoraAtras),
      });
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Devuelve los mensajes pendientes (para diagnóstico).
   */
  async obtenerPendientes(): Promise<OutboxMensajeEntity[]> {
    return this.repo.find({ where: { publicado: false, deadLettered: false } });
  }

  /**
   * Devuelve los mensajes en la Dead Letter Queue.
   */
  async obtenerDeadLettered(): Promise<OutboxMensajeEntity[]> {
    return this.repo.find({ where: { deadLettered: true } });
  }

  /**
   * Cuenta pendientes por canal (para métricas SLO de la cola del Outbox).
   */
  async contarPendientesPorCanal(): Promise<Array<{ canal: string; total: number }>> {
    return this.repo
      .createQueryBuilder('m')
      .select('m.canal', 'canal')
      .addSelect('COUNT(*)', 'total')
      .where('m.publicado = :publicado', { publicado: false })
      .andWhere('m."deadLettered" = :deadLettered', { deadLettered: false })
      .groupBy('m.canal')
      .getRawMany();
  }

  /**
   * Cuenta mensajes en DLQ por canal (para métricas SLO).
   */
  async contarDeadLetteredPorCanal(): Promise<Array<{ canal: string; total: number }>> {
    return this.repo
      .createQueryBuilder('m')
      .select('m.canal', 'canal')
      .addSelect('COUNT(*)', 'total')
      .where('m."deadLettered" = :deadLettered', { deadLettered: true })
      .groupBy('m.canal')
      .getRawMany();
  }

  /**
   * Reintenta un mensaje de la DLQ: resetea intentos y lo marca como no dead-lettered.
   */
  async reintentarDeadLettered(id: string): Promise<boolean> {
    const mensaje = await this.repo.findOneBy({ id });
    if (!mensaje || !mensaje.deadLettered) return false;

    mensaje.deadLettered = false;
    mensaje.deadLetteredEn = null;
    mensaje.intentos = 0;
    mensaje.ultimoError = null;
    await this.repo.save(mensaje);
    this.logger.log(`Outbox DLQ: mensaje ${id} reencolado para reintento`);
    return true;
  }

  /**
   * Registra un callback que se invoca cuando un mensaje es movido a la Dead Letter Queue.
   * Permite que servicios externos (ej. notification-service) reaccionen ante fallos
   * de entrega y envíen alertas.
   */
  onDLQ(callback: (event: OutboxDLQEvent) => void): void {
    this.emitter.on('dlq', callback);
  }
}
