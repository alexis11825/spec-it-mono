import { Injectable, Logger } from '@nestjs/common';
import { Saga, ofType } from '@nestjs/cqrs';
import { Observable, map, filter } from 'rxjs';
import { CommandBus } from '@nestjs/cqrs';
import { PagoCompletadoEvent } from '../events/pago-completado.event';
import { PagoFallidoEvent } from '../events/pago-fallido.event';
import { PagoReembolsadoEvent } from '../events/pago-reembolsado.event';
import { InventarioReservadoEvent } from '../events/inventario-reservado.event';
import { ActualizarEstadoCommand } from '../commands/actualizar-estado.command';
import { OrderService } from '../order.service';

@Injectable()
export class OrdenSaga {
  private readonly logger = new Logger(OrdenSaga.name);

  constructor(
    private readonly commandBus: CommandBus,
    private readonly orderService: OrderService,
  ) {}

  /**
   * Saga: Pago completado → transicionar orden a 'paid'.
   * Solo un pago realmente completado marca la orden como pagada.
   */
  @Saga()
  pagoCompletado = (events$: Observable<any>) => {
    return events$.pipe(
      ofType(PagoCompletadoEvent),
      filter((event: PagoCompletadoEvent) => {
        if (event.estadoPago !== 'completed') {
          this.logger.warn(
            `Saga: PagoCompletadoEvent con estadoPago=${event.estadoPago} para orden #${event.ordenId} — ignorado`,
          );
          return false;
        }
        return true;
      }),
      map((event: PagoCompletadoEvent) => {
        this.logger.log(`Saga: Pago completado para orden #${event.ordenId}`);
        return new ActualizarEstadoCommand(event.ordenId, 'paid');
      }),
    );
  };

  /**
   * Saga: Pago fallido → cancelar orden (Outbox publica order.cancelled).
   */
  @Saga()
  pagoFallido = (events$: Observable<any>) => {
    return events$.pipe(
      ofType(PagoFallidoEvent),
      map((event: PagoFallidoEvent) => {
        this.logger.warn(`Saga: Pago fallido para orden #${event.ordenId}, motivo=${event.motivo}`);
        return new ActualizarEstadoCommand(event.ordenId, 'cancelled');
      }),
    );
  };

  @Saga()
  pagoReembolsado = (events$: Observable<any>) => {
    return events$.pipe(
      ofType(PagoReembolsadoEvent),
      map((event: PagoReembolsadoEvent) => {
        this.logger.warn(`Saga: Pago reembolsado para orden #${event.ordenId}, motivo=${event.motivo}`);
        return new ActualizarEstadoCommand(event.ordenId, 'refunded');
      }),
    );
  };

  /**
   * Saga: Inventario reservado exitosamente → confirmar orden.
   */
  @Saga()
  inventarioReservado = (events$: Observable<any>) => {
    return events$.pipe(
      ofType(InventarioReservadoEvent),
      filter((event: InventarioReservadoEvent) => event.exito),
      map((event: InventarioReservadoEvent) => {
        this.logger.log(`Saga: Inventario reservado para orden #${event.ordenId}`);
        return new ActualizarEstadoCommand(event.ordenId, 'confirmed');
      }),
    );
  };

  /**
   * Saga: Inventario no disponible → cancelar orden.
   */
  @Saga()
  inventarioNoDisponible = (events$: Observable<any>) => {
    return events$.pipe(
      ofType(InventarioReservadoEvent),
      filter((event: InventarioReservadoEvent) => !event.exito),
      map((event: InventarioReservadoEvent) => {
        this.logger.warn(`Saga: Inventario no disponible para orden #${event.ordenId}, cancelando`);
        return new ActualizarEstadoCommand(event.ordenId, 'cancelled');
      }),
    );
  };
}
