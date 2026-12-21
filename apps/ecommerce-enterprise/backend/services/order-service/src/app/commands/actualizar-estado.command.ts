import type { OrderStatus } from '@project/contracts';

/**
 * Comando para actualizar el estado de una orden.
 */
export class ActualizarEstadoCommand {
  constructor(
    public readonly ordenId: number,
    public readonly nuevoEstado: OrderStatus,
    public readonly responsable?: { userId?: number; userName?: string },
  ) {}
}
