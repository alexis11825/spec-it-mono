import { EventsHandler, IEventHandler } from '@nestjs/cqrs';
import { Logger } from '@nestjs/common';
import { OrdenCanceladaEvent } from '../orden-cancelada.event';

/**
 * Handler del evento OrdenCanceladaEvent.
 *
 * NOTA: El evento `order.cancelled` ya se guarda en el outbox de forma transaccional
 * dentro de OrderService.actualizarEstado() (antes del commit). Este handler existe
 * solo como punto de extensión CQRS y NO vuelve a publicar el evento.
 */
@EventsHandler(OrdenCanceladaEvent)
export class OrdenCanceladaHandler implements IEventHandler<OrdenCanceladaEvent> {
  private readonly logger = new Logger(OrdenCanceladaHandler.name);

  async handle(event: OrdenCanceladaEvent) {
    this.logger.warn(`Evento orden cancelada recibido: orden #${event.ordenId} — evento ya publicado transaccionalmente`);
  }
}
