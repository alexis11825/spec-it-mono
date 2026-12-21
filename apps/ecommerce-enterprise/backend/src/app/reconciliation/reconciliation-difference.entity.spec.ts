import { ReconciliationDifference } from './reconciliation-difference.entity';
import { DiferenciaConciliacion } from './reconciliation.types';

describe('ReconciliationDifference', () => {
  const diferencia: DiferenciaConciliacion = {
    categoria: 'SIN_REGISTRO_EN_VENTAS',
    severidad: 'alta',
    orderId: 216,
    paymentId: null,
    montoEnzona: 0.02,
    montoLocal: null,
    diferencia: null,
    estadoEnzona: 'Aceptada',
    estadoLocal: null,
    tipoEnzona: 'Pago a Comercio por QR',
    noOperacion: 'Xy5YAeGUMlR4',
    noOperacionComercio: null,
    descripcion: 'Orden No216',
    fechaEnzona: new Date('2026-11-24T20:41:22Z'),
    usuario: 'Alexis López',
    comision: 0,
    detalle: { motivo: 'pagoEnzonaSinPagoLocal', filaExcel: 10 },
  };

  it('desde() devuelve una instancia real de la entidad', () => {
    const entidad = ReconciliationDifference.desde(diferencia, 7);

    // `manager.save(entidades)` sin target explícito necesita el metadato
    // vía el prototype; un literal con cast lanzaría
    // "Cannot save, given value must be instance of entity class...".
    expect(entidad).toBeInstanceOf(ReconciliationDifference);
    expect(Object.getPrototypeOf(entidad)).toBe(ReconciliationDifference.prototype);
  });

  it('desde() copia todos los campos de la diferencia en memoria', () => {
    const entidad = ReconciliationDifference.desde(diferencia, 7);

    expect(entidad.runId).toBe(7);
    expect(entidad.categoria).toBe(diferencia.categoria);
    expect(entidad.severidad).toBe(diferencia.severidad);
    expect(entidad.orderId).toBe(diferencia.orderId);
    expect(entidad.paymentId).toBe(diferencia.paymentId);
    expect(entidad.montoEnzona).toBe(diferencia.montoEnzona);
    expect(entidad.montoLocal).toBe(diferencia.montoLocal);
    expect(entidad.diferencia).toBe(diferencia.diferencia);
    expect(entidad.estadoEnzona).toBe(diferencia.estadoEnzona);
    expect(entidad.estadoLocal).toBe(diferencia.estadoLocal);
    expect(entidad.tipoEnzona).toBe(diferencia.tipoEnzona);
    expect(entidad.noOperacion).toBe(diferencia.noOperacion);
    expect(entidad.noOperacionComercio).toBe(diferencia.noOperacionComercio);
    expect(entidad.descripcion).toBe(diferencia.descripcion);
    expect(entidad.fechaEnzona).toEqual(diferencia.fechaEnzona);
    expect(entidad.usuario).toBe(diferencia.usuario);
    expect(entidad.comision).toBe(diferencia.comision);
    expect(entidad.detalle).toEqual(diferencia.detalle);
  });
});
