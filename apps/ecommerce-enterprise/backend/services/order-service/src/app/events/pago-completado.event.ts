import { IEvent } from '@nestjs/cqrs';

/**
 * Evento emitido cuando el pago se completa (recibido de payment-service vía Redis).
 */
export class PagoCompletadoEvent implements IEvent {
  constructor(
    public readonly ordenId: number,
    public readonly estadoPago: string,
  ) {}
}
