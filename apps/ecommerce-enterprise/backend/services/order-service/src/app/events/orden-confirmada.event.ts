import { IEvent } from '@nestjs/cqrs';

/**
 * Evento emitido cuando la orden se confirma (inventario reservado).
 */
export class OrdenConfirmadaEvent implements IEvent {
  constructor(public readonly ordenId: number) {}
}
