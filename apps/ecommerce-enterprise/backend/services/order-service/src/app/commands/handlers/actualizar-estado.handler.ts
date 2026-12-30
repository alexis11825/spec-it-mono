import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { ActualizarEstadoCommand } from '../actualizar-estado.command';
import { OrderService } from '../../order.service';
import { EventChannels } from '@project/redis';
import { Logger } from '@nestjs/common';

@CommandHandler(ActualizarEstadoCommand)
export class ActualizarEstadoHandler implements ICommandHandler<ActualizarEstadoCommand> {
  private readonly logger = new Logger(ActualizarEstadoHandler.name);

  constructor(private readonly orderService: OrderService) {}

  async execute(command: ActualizarEstadoCommand) {
    let outboxEvent: { canal: string; payload: object } | undefined;

    if (command.nuevoEstado === 'cancelled') {
      outboxEvent = {
        canal: EventChannels.ORDER_CANCELLED,
        payload: {
          orderId: command.ordenId,
          motivo: 'cancelación por compensación',
        },
      };
    } else if (command.nuevoEstado === 'paid') {
      const ordenPrevia = await this.orderService.obtenerPorId(command.ordenId);
      // El email del cliente viaja en el evento: notification-service lo usa
      // para notificar el pago (antes el handler no tenía destinatario real).
      const cliente = ordenPrevia
        ? await this.orderService.obtenerDatosCliente(ordenPrevia.userId)
        : null;
      outboxEvent = {
        canal: EventChannels.ORDER_PAID,
        payload: {
          orderId: command.ordenId,
          items: ordenPrevia?.items?.map(i => ({
            productId: i.productId,
            quantity: i.quantity,
            price: i.price,
          })) ?? [],
          total: ordenPrevia?.total ?? 0,
          currency: ordenPrevia?.currency ?? 'CUP',
          userId: ordenPrevia?.userId,
          email: cliente?.email,
          nombre: cliente?.nombre,
          notificacionesEmail: cliente?.notificacionesEmail,
        },
      };
    }

    const orden = await this.orderService.actualizarEstado(
      command.ordenId,
      command.nuevoEstado,
      outboxEvent,
      command.responsable,
    );

    this.logger.log(`Orden #${command.ordenId} → estado ${command.nuevoEstado}`);
    return orden;
  }
}
