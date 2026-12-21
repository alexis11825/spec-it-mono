import { IEvent } from '@nestjs/cqrs';

/**
 * Evento emitido cuando se crea una nueva orden.
 */
export class OrdenCreadaEvent implements IEvent {
  constructor(
    public readonly ordenId: number,
    public readonly items: { productId: number; quantity: number; price: number }[],
    public readonly total: number,
  ) {}
}
