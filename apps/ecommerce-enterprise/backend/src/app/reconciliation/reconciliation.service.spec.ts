import { ConflictException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { ReconciliationDifference } from './reconciliation-difference.entity';
import { ReconciliationParserService } from './reconciliation-parser.service';
import { ReconciliationRun } from './reconciliation-run.entity';
import { ReconciliationService } from './reconciliation.service';
import { FilaEnzona } from './reconciliation.types';

/**
 * Pruebas de la clasificación del cruce EnZona ↔ pagos locales y del flujo
 * de `conciliar`. No tocan base de datos: repositorios y parser se mockean.
 */

interface PagoPrueba {
  id: number;
  orderId: number;
  userId: number | null;
  amount: number;
  currency: string;
  method: string;
  status: string;
  enzonaTransactionId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

const FECHA = new Date('2026-11-24T20:41:22Z');

function fila(overrides: Partial<FilaEnzona> = {}): FilaEnzona {
  return {
    fila: 10,
    usuario: 'Alexis López',
    monto: 0.02,
    comision: 0,
    estado: 'Aceptada',
    estadoNormalizado: 'aceptada',
    noOperacion: 'Xy5YAeGUMlR4',
    noOperacionComercio: 'Xy5YAeGUMlR4',
    tipo: 'Pago a Comercio por QR',
    tipoNormalizado: 'pago',
    descripcion: 'Orden No216',
    fecha: FECHA,
    orderId: 216,
    ...overrides,
  };
}

function pago(overrides: Partial<PagoPrueba> = {}): PagoPrueba {
  return {
    id: 1,
    orderId: 216,
    userId: 5,
    amount: 0.02,
    currency: 'CUP',
    method: 'enzona_qr',
    status: 'completed',
    enzonaTransactionId: 'Xy5YAeGUMlR4',
    metadata: null,
    createdAt: FECHA,
    ...overrides,
  };
}

function devolucion(overrides: Partial<FilaEnzona> = {}): FilaEnzona {
  return fila({
    tipo: 'Devolución Total',
    tipoNormalizado: 'devolucion',
    descripcion: null,
    orderId: null,
    monto: 0.02,
    ...overrides,
  });
}

describe('ReconciliationService', () => {
  let service: ReconciliationService;
  let parser: { parsear: jest.Mock };
  let dataSource: { query: jest.Mock; createQueryRunner: jest.Mock };

  beforeEach(() => {
    parser = { parsear: jest.fn() };
    dataSource = { query: jest.fn().mockResolvedValue([]), createQueryRunner: jest.fn() };

    service = new ReconciliationService(
      { findOne: jest.fn(), find: jest.fn(), create: jest.fn((x) => x) } as unknown as Repository<ReconciliationRun>,
      {} as unknown as Repository<ReconciliationDifference>,
      parser as unknown as ReconciliationParserService,
      dataSource as unknown as DataSource,
    );
  });

  describe('clasificar', () => {
    it('no reporta nada cuando el pago local cuadra con EnZona', () => {
      expect(service.clasificar([fila()], [pago() as any])).toEqual([]);
    });

    it('enlaza por descripción aunque falte el número de operación', () => {
      const diferencias = service.clasificar(
        [fila({ noOperacion: 'otro', noOperacionComercio: null })],
        [pago({ enzonaTransactionId: 'distinto' }) as any],
      );
      expect(diferencias).toEqual([]);
    });

    it('enlaza por merchant_op_id guardado en metadata', () => {
      const diferencias = service.clasificar(
        [fila({ descripcion: null, orderId: null, noOperacion: null, noOperacionComercio: '591100351203' })],
        [
          pago({
            enzonaTransactionId: null,
            metadata: { enzonaPayloadSent: { merchant_op_id: '591100351203' } },
          }) as any,
        ],
      );
      expect(diferencias).toEqual([]);
    });

    it('reporta SIN_REGISTRO_EN_ENZONA para un pago local sin fila en el Excel', () => {
      const [diferencia] = service.clasificar([], [pago() as any]);
      expect(diferencia.categoria).toBe('SIN_REGISTRO_EN_ENZONA');
      expect(diferencia.paymentId).toBe(1);
      expect(diferencia.montoLocal).toBe(0.02);
      expect(diferencia.severidad).toBe('alta');
    });

    it('reporta SIN_REGISTRO_EN_VENTAS para un pago de EnZona sin pago local', () => {
      const [diferencia] = service.clasificar([fila()], []);
      expect(diferencia.categoria).toBe('SIN_REGISTRO_EN_VENTAS');
      expect(diferencia.paymentId).toBeNull();
      expect(diferencia.montoEnzona).toBe(0.02);
    });

    it('reporta DIFERENCIA_IMPORTE cuando los montos no cuadran', () => {
      const [diferencia] = service.clasificar([fila({ monto: 0.05 })], [pago() as any]);
      expect(diferencia.categoria).toBe('DIFERENCIA_IMPORTE');
      expect(diferencia.diferencia).toBe(0.03);
      expect(diferencia.severidad).toBe('media');
    });

    it('reporta ESTADO_CONFLICTIVO si EnZona acepta un pago local fallido', () => {
      const [diferencia] = service.clasificar([fila()], [pago({ status: 'failed' }) as any]);
      expect(diferencia.categoria).toBe('ESTADO_CONFLICTIVO');
      expect(diferencia.estadoEnzona).toBe('Aceptada');
      expect(diferencia.estadoLocal).toBe('failed');
    });

    it('considera compatible un pago reembolsado con una operación aceptada', () => {
      expect(service.clasificar([fila()], [pago({ status: 'refunded' }) as any])).toEqual([]);
    });

    it('reporta DEVOLUCION_NO_REFLEJADA si EnZona devolvió y el pago sigue cobrado', () => {
      const [diferencia] = service.clasificar([devolucion()], [pago() as any]);
      expect(diferencia.categoria).toBe('DEVOLUCION_NO_REFLEJADA');
      expect(diferencia.paymentId).toBe(1);
    });

    it('no reporta una devolución ya reflejada en el pago local', () => {
      expect(service.clasificar([devolucion()], [pago({ status: 'refunded' }) as any])).toEqual([]);
    });

    it('reporta SIN_REGISTRO_EN_VENTAS para una devolución sin pago local', () => {
      const [diferencia] = service.clasificar([devolucion()], []);
      expect(diferencia.categoria).toBe('SIN_REGISTRO_EN_VENTAS');
      expect(diferencia.detalle).toMatchObject({ motivo: 'devolucionSinPagoLocal' });
    });

    it('reporta DEVOLUCION_NO_ENCONTRADA para un pago reembolsado sin fila de devolución', () => {
      const [diferencia] = service.clasificar([], [pago({ status: 'refunded' }) as any]);
      expect(diferencia.categoria).toBe('DEVOLUCION_NO_ENCONTRADA');
      expect(diferencia.severidad).toBe('baja');
    });

    it('no reutiliza el mismo pago para dos filas de EnZona', () => {
      const diferencias = service.clasificar([fila(), fila({ fila: 11, noOperacion: 'otra' })], [
        pago() as any,
      ]);
      expect(diferencias).toHaveLength(1);
      expect(diferencias[0].categoria).toBe('SIN_REGISTRO_EN_VENTAS');
    });
  });

  describe('conciliar', () => {
    const resumen = {
      comercio: 'PC-ISLASOFT',
      fechaInicio: new Date('2026-11-23T00:00:00Z'),
      fechaFin: new Date('2026-11-30T00:00:00Z'),
      operaciones: 1,
      montoTotal: 0.02,
      totalDevuelto: 0,
      totalComisiones: 0,
      gananciaNeta: 0.02,
    };

    function prepararPersistencia(): { guardados: any[][] } {
      const guardados: any[][] = [];
      const manager = {
        save: jest.fn(async (entidad: any) => {
          if (Array.isArray(entidad)) {
            guardados.push(entidad);
            return entidad;
          }
          return { ...entidad, id: 7 };
        }),
      };
      dataSource.createQueryRunner.mockReturnValue({
        connect: jest.fn(),
        startTransaction: jest.fn(),
        commitTransaction: jest.fn(),
        rollbackTransaction: jest.fn(),
        release: jest.fn(),
        manager,
      });
      return { guardados };
    }

    it('persiste la corrida y devuelve los totales', async () => {
      const { guardados } = prepararPersistencia();
      parser.parsear.mockResolvedValue({ resumen, filas: [fila()] });
      dataSource.query.mockResolvedValue([
        {
          id: 1,
          orderId: 216,
          userId: 5,
          amount: '0.02',
          currency: 'CUP',
          method: 'enzona_qr',
          status: 'completed',
          enzonaTransactionId: 'Xy5YAeGUMlR4',
          metadata: null,
          createdAt: FECHA,
        },
      ]);

      const totales = await service.conciliar(Buffer.from('excel'), 'reporte.xlsx', 3);

      expect(totales.totalDiferencias).toBe(0);
      expect(totales.localPagos).toBe(1);
      expect(totales.localMonto).toBe(0.02);
      expect(totales.enzonaPagos).toBe(1);
      expect(guardados).toHaveLength(0); // no hay diferencias que guardar
    });

    it('rechaza un archivo ya procesado (mismo hash)', async () => {
      (service as any).runRepository = { findOne: jest.fn().mockResolvedValue({ id: 4 }) };

      await expect(
        service.conciliar(Buffer.from('excel'), 'reporte.xlsx', null),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(parser.parsear).not.toHaveBeenCalled();
    });
  });
});
