import { EventsHandler, IEventHandler } from '@nestjs/cqrs';
import { Logger } from '@nestjs/common';
import { OrdenCreadaEvent } from '../orden-creada.event';

/**
 * Handler del evento OrdenCreadaEvent.
 *
 * NOTA: El evento `order.created` ya se guarda en el outbox de forma transaccional
 * dentro de OrderService.crear() (antes del commit). Este handler existe solo como
 * punto de extensión CQRS y NO vuelve a publicar el evento.
 */
@EventsHandler(OrdenCreadaEvent)
export class OrdenCreadaHandler implements IEventHandler<OrdenCreadaEvent> {
  private readonly logger = new Logger(OrdenCreadaHandler.name);

  async handle(event: OrdenCreadaEvent) {
    this.logger.log(`Evento orden creada recibido: orden #${event.ordenId} — evento ya publicado transaccionalmente`);
  }
}
