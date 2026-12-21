import { IEvent } from '@nestjs/cqrs';

/**
 * Evento emitido cuando el inventario se reserva exitosamente.
 */
export class InventarioReservadoEvent implements IEvent {
  constructor(
    public readonly ordenId: number,
    public readonly exito: boolean,
  ) {}
}
