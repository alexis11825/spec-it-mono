import { IEvent } from '@nestjs/cqrs';

/** Evento emitido cuando un pago es reembolsado (recibido de payment-service vía Redis). */
export class PagoReembolsadoEvent implements IEvent {
  constructor(
    public readonly ordenId: number,
    public readonly motivo: string,
  ) {}
}
