import { IEvent } from '@nestjs/cqrs';

/**
 * Evento emitido cuando la orden es cancelada (compensating action).
 */
export class OrdenCanceladaEvent implements IEvent {
  constructor(
    public readonly ordenId: number,
    public readonly motivo: string,
  ) {}
}
