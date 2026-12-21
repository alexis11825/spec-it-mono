import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';
import { RedisService, EventChannels, StreamMessage } from '@project/redis';
import { PagoCompletadoEvent } from './pago-completado.event';
import { PagoFallidoEvent } from './pago-fallido.event';
import { PagoReembolsadoEvent } from './pago-reembolsado.event';
import { InventarioReservadoEvent } from './inventario-reservado.event';

/**
 * Puente Redis Streams → EventBus CQRS.
 * Escucha eventos de microservicios vía Redis Streams con consumer groups
 * y los emite al EventBus interno para que la OrdenSaga los orqueste.
 *
 * Ventaja sobre Pub/Sub: si el servicio cae, los mensajes se mantienen
 * en el stream y se reclaman automáticamente al reconectarse.
 */
@Injectable()
export class OrderEventListener implements OnModuleInit {
  private readonly logger = new Logger(OrderEventListener.name);

  constructor(
    private readonly redisService: RedisService,
    private readonly eventBus: EventBus,
  ) {}

  async onModuleInit() {
    // Consumer group único para order-service: recibe todos los mensajes
    await this.redisService.subscribeStream(
      EventChannels.PAYMENT_COMPLETED,
      'order-service',
      (msg) => this.manejarPagoCompletado(msg),
    );

    await this.redisService.subscribeStream(
      EventChannels.PAYMENT_FAILED,
      'order-service',
      (msg) => this.manejarPagoFallido(msg),
    );

    await this.redisService.subscribeStream(
      EventChannels.INVENTORY_RESERVED,
      'order-service',
      (msg) => this.manejarInventarioReservado(msg),
    );

    await this.redisService.subscribeStream(
      EventChannels.PAYMENT_REFUNDED,
      'order-service',
      (msg) => this.manejarPagoReembolsado(msg),
    );
  }

  private async manejarPagoCompletado(msg: StreamMessage): Promise<void> {
    try {
      const payload = JSON.parse(msg.payload);
      const orderId = payload.orderId ?? payload.ordenId;
      if (!orderId) {
        this.logger.warn('payment.completed recibido sin orderId');
        return;
      }
      const estado = payload.status ?? 'completed';
      // Defensa: si el mensaje trae estado de fallo (productor antiguo o defectuoso),
      // se trata como pago fallido para NUNCA marcar la orden como pagada.
      if (estado === 'failed') {
        this.logger.warn(
          `Puente: payment.completed con status=failed para orden #${orderId} — tratando como pago fallido`,
        );
        this.eventBus.publish(
          new PagoFallidoEvent(+orderId, payload.reason ?? 'pago reportado como fallido'),
        );
        return;
      }
      this.logger.log(`Puente: payment.completed → PagoCompletadoEvent orden #${orderId}`);
      this.eventBus.publish(new PagoCompletadoEvent(+orderId, estado));
    } catch (error: any) {
      this.logger.error(`Error procesando payment.completed: ${error.message}`, error.stack);
      throw error;
    }
  }

  private async manejarPagoFallido(msg: StreamMessage): Promise<void> {
    try {
      const payload = JSON.parse(msg.payload);
      const orderId = payload.orderId ?? payload.ordenId;
      if (!orderId) {
        this.logger.warn('payment.failed recibido sin orderId');
        return;
      }
      this.logger.warn(`Puente: payment.failed → PagoFallidoEvent orden #${orderId}`);
      this.eventBus.publish(new PagoFallidoEvent(+orderId, payload.reason ?? payload.error ?? 'pago fallido'));
    } catch (error: any) {
      this.logger.error(`Error procesando payment.failed: ${error.message}`, error.stack);
      throw error;
    }
  }

  private async manejarInventarioReservado(msg: StreamMessage): Promise<void> {
    try {
      const payload = JSON.parse(msg.payload);
      const orderId = payload.orderId ?? payload.ordenId;
      const exito = payload.exito ?? payload.success ?? true;
      if (!orderId) {
        this.logger.warn('inventory.reserved recibido sin orderId');
        return;
      }
      this.logger.log(`Puente: inventory.reserved → InventarioReservadoEvent orden #${orderId}, exito=${exito}`);
      this.eventBus.publish(new InventarioReservadoEvent(+orderId, exito));
    } catch (error: any) {
      this.logger.error(`Error procesando inventory.reserved: ${error.message}`, error.stack);
      throw error;
    }
  }

  private async manejarPagoReembolsado(msg: StreamMessage): Promise<void> {
    try {
      const payload = JSON.parse(msg.payload);
      const orderId = payload.orderId ?? payload.ordenId;
      if (!orderId) {
        this.logger.warn('payment.refunded recibido sin orderId');
        return;
      }
      this.logger.warn(`Puente: payment.refunded → PagoReembolsadoEvent orden #${orderId}`);
      this.eventBus.publish(new PagoReembolsadoEvent(+orderId, payload.reason ?? 'pago reembolsado'));
    } catch (error: any) {
      this.logger.error(`Error procesando payment.refunded: ${error.message}`, error.stack);
      throw error;
    }
  }
}
