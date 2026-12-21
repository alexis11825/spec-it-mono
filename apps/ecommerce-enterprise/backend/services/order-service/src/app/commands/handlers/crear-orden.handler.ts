import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CrearOrdenCommand } from '../crear-orden.command';
import { OrderService } from '../../order.service';
import { Logger } from '@nestjs/common';

@CommandHandler(CrearOrdenCommand)
export class CrearOrdenHandler implements ICommandHandler<CrearOrdenCommand> {
  private readonly logger = new Logger(CrearOrdenHandler.name);

  constructor(private readonly orderService: OrderService) {}

  async execute(command: CrearOrdenCommand) {
    const orden = await this.orderService.crear({
      items: command.items,
      userId: command.userId,
      direccionEnvio: command.direccionEnvio,
      metodoPago: command.metodoPago,
      notas: command.notas,
      currency: command.currency,
      couponCode: command.couponCode,
      discountPercent: command.discountPercent,
      discountAmount: command.discountAmount,
      freeShipping: command.freeShipping,
      tipoEnvio: command.tipoEnvio,
      puntoRecogidaId: command.puntoRecogidaId,
      shippingCost: command.shippingCost,
      idempotencyKey: command.idempotencyKey,
    });

    this.logger.log(`Orden #${orden.id} creada — evento order.created persistido en Outbox transaccionalmente`);
    return orden;
  }
}
