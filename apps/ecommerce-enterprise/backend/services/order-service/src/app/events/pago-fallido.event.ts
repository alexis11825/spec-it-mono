import { IEvent } from '@nestjs/cqrs';

/**
 * Evento emitido cuando el pago falla (recibido de payment-service vía Redis).
 */
export class PagoFallidoEvent implements IEvent {
  constructor(
    public readonly ordenId: number,
    public readonly motivo: string,
  ) {}
}
