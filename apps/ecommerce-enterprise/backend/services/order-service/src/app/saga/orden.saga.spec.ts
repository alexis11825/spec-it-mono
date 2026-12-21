import { OrdenSaga } from './orden.saga';
import { CommandBus } from '@nestjs/cqrs';
import { PagoCompletadoEvent } from '../events/pago-completado.event';
import { PagoFallidoEvent } from '../events/pago-fallido.event';
import { InventarioReservadoEvent } from '../events/inventario-reservado.event';
import { ActualizarEstadoCommand } from '../commands/actualizar-estado.command';
import { Subject } from 'rxjs';
import { OrderService } from '../order.service';

describe('OrdenSaga', () => {
  let saga: OrdenSaga;
  let commandBus: CommandBus;
  let orderService: OrderService;
  let subject$: Subject<any>;

  beforeEach(() => {
    commandBus = { execute: jest.fn() } as any;
    orderService = {} as any;
    saga = new OrdenSaga(commandBus, orderService);

    subject$ = new Subject<any>();
  });

  it('debería estar definido', () => {
    expect(saga).toBeDefined();
  });

  it('pagoCompletado debería emitir ActualizarEstadoCommand con estado paid', (done) => {
    saga.pagoCompletado(subject$).subscribe((cmd) => {
      expect(cmd).toBeInstanceOf(ActualizarEstadoCommand);
      expect(cmd.ordenId).toEqual(1);
      expect(cmd.nuevoEstado).toEqual('paid');
      done();
    });

    subject$.next(new PagoCompletadoEvent(1, 'completed'));
  });

  it('pagoCompletado NO debería emitir comando si estadoPago no es completed', () => {
    const emitidos: unknown[] = [];
    saga.pagoCompletado(subject$).subscribe((cmd) => emitidos.push(cmd));

    subject$.next(new PagoCompletadoEvent(1, 'failed'));
    subject$.next(new PagoCompletadoEvent(1, 'refunded'));
    subject$.next(new PagoCompletadoEvent(1, 'pending'));

    expect(emitidos).toHaveLength(0);
  });

  it('pagoFallido debería emitir ActualizarEstadoCommand con estado cancelled', (done) => {
    saga.pagoFallido(subject$).subscribe((cmd) => {
      expect(cmd).toBeInstanceOf(ActualizarEstadoCommand);
      expect(cmd.ordenId).toEqual(2);
      expect(cmd.nuevoEstado).toEqual('cancelled');
      done();
    });

    subject$.next(new PagoFallidoEvent(2, 'Insufficient funds'));
  });

  it('inventarioReservado debería emitir ActualizarEstadoCommand confirmed si exito es true', (done) => {
    saga.inventarioReservado(subject$).subscribe((cmd) => {
      expect(cmd).toBeInstanceOf(ActualizarEstadoCommand);
      expect(cmd.ordenId).toEqual(3);
      expect(cmd.nuevoEstado).toEqual('confirmed');
      done();
    });

    subject$.next(new InventarioReservadoEvent(3, true));
  });

  it('inventarioNoDisponible debería emitir ActualizarEstadoCommand cancelled si exito es false', (done) => {
    saga.inventarioNoDisponible(subject$).subscribe((cmd) => {
      expect(cmd).toBeInstanceOf(ActualizarEstadoCommand);
      expect(cmd.ordenId).toEqual(4);
      expect(cmd.nuevoEstado).toEqual('cancelled');
      done();
    });

    subject$.next(new InventarioReservadoEvent(4, false));
  });

  // ── Bug #2: Saga ignora estadoPago del evento ──────────────────

  describe('Bug #2: Saga ignora estadoPago incorrecto del evento', () => {
    it('PagoCompletadoEvent con estadoPago=failed NO emite comando', () => {
      const emitidos: unknown[] = [];
      saga.pagoCompletado(subject$).subscribe((cmd) => emitidos.push(cmd));

      subject$.next(new PagoCompletadoEvent(10, 'failed'));

      expect(emitidos).toHaveLength(0);
    });

    it('PagoCompletadoEvent con estadoPago=pending NO emite comando', () => {
      const emitidos: unknown[] = [];
      saga.pagoCompletado(subject$).subscribe((cmd) => emitidos.push(cmd));

      subject$.next(new PagoCompletadoEvent(10, 'pending'));

      expect(emitidos).toHaveLength(0);
    });

    it('PagoCompletadoEvent con estadoPago=refunded NO emite comando', () => {
      const emitidos: unknown[] = [];
      saga.pagoCompletado(subject$).subscribe((cmd) => emitidos.push(cmd));

      subject$.next(new PagoCompletadoEvent(10, 'refunded'));

      expect(emitidos).toHaveLength(0);
    });

    it('PagoCompletadoEvent con estadoPago vacío NO emite comando', () => {
      const emitidos: unknown[] = [];
      saga.pagoCompletado(subject$).subscribe((cmd) => emitidos.push(cmd));

      subject$.next(new PagoCompletadoEvent(10, ''));

      expect(emitidos).toHaveLength(0);
    });

    it('PagoCompletadoEvent con estadoPago=completed SÍ emite comando paid', (done) => {
      saga.pagoCompletado(subject$).subscribe((cmd) => {
        expect(cmd).toBeInstanceOf(ActualizarEstadoCommand);
        expect(cmd.ordenId).toBe(10);
        expect(cmd.nuevoEstado).toBe('paid');
        done();
      });

      subject$.next(new PagoCompletadoEvent(10, 'completed'));
    });

    it('múltiples eventos con estados inválidos seguidos de uno válido solo emite un comando', () => {
      const emitidos: unknown[] = [];
      saga.pagoCompletado(subject$).subscribe((cmd) => emitidos.push(cmd));

      subject$.next(new PagoCompletadoEvent(10, 'failed'));
      subject$.next(new PagoCompletadoEvent(10, 'pending'));
      subject$.next(new PagoCompletadoEvent(10, 'refunded'));
      subject$.next(new PagoCompletadoEvent(10, 'completed'));

      expect(emitidos).toHaveLength(1);
    });

    it('PagoFallidoEvent siempre emite comando cancelled independientemente del motivo', (done) => {
      saga.pagoFallido(subject$).subscribe((cmd) => {
        expect(cmd).toBeInstanceOf(ActualizarEstadoCommand);
        expect(cmd.nuevoEstado).toBe('cancelled');
        done();
      });

      subject$.next(new PagoFallidoEvent(20, 'Timeout'));
    });
  });
});
