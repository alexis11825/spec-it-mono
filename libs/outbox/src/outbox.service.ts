import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { RedisService } from '@project/redis';
import { OutboxMensajeEntity } from './outbox-mensaje.entity';

/**
 * Servicio Outbox que garantiza la entrega eventual de eventos a Redis.
 *
 * Flujo:
 * 1. Al producir un evento, se guarda en la tabla outbox_mensaje (PostgreSQL)
 * 2. Un proceso en segundo plano (polling) lee los mensajes pendientes
 * 3. Intenta publicar en Redis; si falla, incrementa el contador de intentos
 * 4. Al tener éxito, marca el mensaje como publicado
 * 5. Limpia mensajes publicados con más de 1 hora de antigüedad
 */
@Injectable()
export class OutboxService {
  private readonly logger = new Logger(OutboxService.name);
  private intervalId?: ReturnType<typeof setInterval>;
  private readonly MAX_INTENTOS = 5;
  private readonly INTERVALO_MS = 5000;

  constructor(
    private readonly redis: RedisService,
    @InjectRepository(OutboxMensajeEntity)
    private readonly repo: Repository<OutboxMensajeEntity>,
  ) {}

  /**
   * Inicia el proceso de polling que procesa mensajes pendientes.
   */
  iniciar() {
    this.logger.log('Iniciando Outbox polling...');
    this.intervalId = setInterval(() => this.procesarPendientes(), this.INTERVALO_MS);
  }

  /**
   * Detiene el proceso de polling.
   */
  detener() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = undefined;
      this.logger.log('Outbox polling detenido');
    }
  }

  /**
   * Guarda un mensaje en el outbox para entrega eventual.
   */
  async guardar(canal: string, payload: object): Promise<string> {
    // Generar un UUID v4 para el mensaje
    const id = crypto.randomUUID();
    const mensaje = this.repo.create({
      id,
      canal,
      payload: JSON.stringify(payload),
      publicado: false,
      intentos: 0,
    });
    await this.repo.save(mensaje);
    this.logger.log(`Outbox: mensaje ${id} guardado para canal ${canal}`);

    // Intentar publicación inmediata
    await this.procesarPendientes();

    return id;
  }

  /**
   * Procesa todos los mensajes pendientes que no hayan excedido el máximo de intentos.
   */
  private async procesarPendientes() {
    const pendientes = await this.repo.find({
      where: { publicado: false },
    });

    for (const mensaje of pendientes) {
      if (mensaje.intentos >= this.MAX_INTENTOS) continue;

      try {
        await this.redis.publish(mensaje.canal, mensaje.payload);
        mensaje.publicado = true;
        mensaje.publicadoEn = new Date();
        await this.repo.save(mensaje);
        this.logger.log(`Outbox: mensaje ${mensaje.id} publicado en ${mensaje.canal}`);
      } catch (error) {
        mensaje.intentos++;
        mensaje.ultimoError = String(error);
        await this.repo.save(mensaje);
        this.logger.warn(
          `Outbox: fallo al publicar ${mensaje.id} (intento ${mensaje.intentos}/${this.MAX_INTENTOS})`,
        );
      }
    }

    // Limpiar mensajes antiguos ya publicados (más de 1 hora)
    const unaHoraAtras = new Date(Date.now() - 3600000);
    await this.repo.delete({
      publicado: true,
      publicadoEn: LessThan(unaHoraAtras),
    });
  }

  /**
   * Devuelve los mensajes pendientes (para diagnóstico).
   */
  async obtenerPendientes(): Promise<OutboxMensajeEntity[]> {
    return this.repo.find({ where: { publicado: false } });
  }
}
