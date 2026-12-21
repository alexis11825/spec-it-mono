import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AdminConciliacionComponent } from './admin-conciliacion.component';
import {
  AdminService,
  ConciliacionRun,
  ConciliacionTotales,
} from './admin.service';

describe('AdminConciliacionComponent', () => {
  let component: AdminConciliacionComponent;
  let adminMock: {
    subirExcelConciliacion: jest.Mock;
    obtenerHistorialConciliacion: jest.Mock;
    obtenerDetalleConciliacion: jest.Mock;
    exportarConciliacion: jest.Mock;
  };

  const totales: ConciliacionTotales = {
    enzonaPagos: 1,
    enzonaDevoluciones: 0,
    enzonaMontoPagos: 0.05,
    enzonaMontoDevoluciones: 0,
    enzonaComisiones: 0,
    localPagos: 1,
    localMonto: 0.02,
    localReembolsos: 0,
    localMontoReembolsado: 0,
    porCategoria: {
      SIN_REGISTRO_EN_ENZONA: 0,
      SIN_REGISTRO_EN_VENTAS: 0,
      DIFERENCIA_IMPORTE: 1,
      ESTADO_CONFLICTIVO: 0,
      DEVOLUCION_NO_REFLEJADA: 0,
      DEVOLUCION_NO_ENCONTRADA: 0,
    },
    totalDiferencias: 1,
  };

  const runBase: ConciliacionRun = {
    id: 7,
    archivoNombre: 'PC-ISLASOFTTransaction.xlsx',
    archivoHash: 'hash',
    fechaDesde: '2026-11-23T00:00:00.000Z',
    fechaHasta: '2026-11-30T00:00:00.000Z',
    comercio: 'PC-ISLASOFT',
    enzonaOperaciones: 1,
    enzonaMontoTotal: '0.05',
    enzonaTotalDevuelto: '0',
    enzonaTotalComisiones: '0',
    localPagos: 1,
    localMonto: '0.02',
    localReembolsos: 0,
    localMontoReembolsado: '0',
    totalDiferencias: 1,
    totalesPorCategoria: { DIFERENCIA_IMPORTE: 1 },
    ejecutadoPor: 1,
    createdAt: '2026-11-30T23:00:00.000Z',
  };

  const runConDiferencias: ConciliacionRun = {
    ...runBase,
    diferencias: [
      {
        id: 3,
        runId: 7,
        categoria: 'DIFERENCIA_IMPORTE',
        severidad: 'media',
        orderId: 216,
        paymentId: 9,
        montoEnzona: '0.05',
        montoLocal: '0.02',
        diferencia: '0.03',
        estadoEnzona: 'Aceptada',
        estadoLocal: 'completed',
        tipoEnzona: 'Pago a Comercio por QR',
        noOperacion: 'Xy5YAeGUMlR4',
        noOperacionComercio: 'Xy5YAeGUMlR4',
        descripcion: 'Orden No216',
        fechaEnzona: '2026-11-24T20:41:22.000Z',
        usuario: 'Alexis López',
        comision: '0',
        detalle: null,
      },
    ],
  };

  beforeEach(() => {
    adminMock = {
      subirExcelConciliacion: jest.fn().mockResolvedValue(totales),
      obtenerHistorialConciliacion: jest.fn().mockResolvedValue([runBase]),
      obtenerDetalleConciliacion: jest.fn().mockResolvedValue(runConDiferencias),
      exportarConciliacion: jest.fn().mockResolvedValue(undefined),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminConciliacionComponent,
        { provide: AdminService, useValue: adminMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminConciliacionComponent);
  });

  afterEach(() => jest.restoreAllMocks());

  it('debe crearse', () => expect(component).toBeTruthy());

  it('debe cargar el historial', async () => {
    await component.cargarHistorial();
    expect(adminMock.obtenerHistorialConciliacion).toHaveBeenCalled();
    expect(component.historial()).toEqual([runBase]);
  });

  it('debe aceptar .xlsx y rechazar otros formatos', () => {
    component.seleccionarArchivo(new File(['x'], 'reporte.txt', { type: 'text/plain' }));
    expect(component.archivo()).toBeNull();
    expect(component.error()).toBeTruthy();

    component.seleccionarArchivo(new File(['x'], 'reporte.xlsx'));
    expect(component.archivo()?.name).toBe('reporte.xlsx');
    expect(component.error()).toBeNull();
  });

  it('debe subir el Excel, cargar el historial y abrir el detalle', async () => {
    component.seleccionarArchivo(new File(['x'], 'reporte.xlsx'));

    await component.subir();

    expect(adminMock.subirExcelConciliacion).toHaveBeenCalled();
    expect(component.resultado()).toEqual(totales);
    expect(component.detalle()?.id).toBe(7);
    expect(component.categoriaActiva()).toBe('DIFERENCIA_IMPORTE');
    expect(component.conteo('DIFERENCIA_IMPORTE')).toBe(1);
    expect(component.archivo()).toBeNull();
  });

  it('debe mostrar la diferencia de la categoría activa', async () => {
    await component.abrirDetalle(7);

    expect(component.resultado()).toBeNull();
    expect(component.categoriaActiva()).toBe('DIFERENCIA_IMPORTE');
    expect(component.diferenciasVisibles()).toHaveLength(1);
    expect(component.diferenciasVisibles()[0].orderId).toBe(216);
  });

  it('debe exportar la corrida del detalle actual', async () => {
    await component.abrirDetalle(7);

    await component.exportar();

    expect(adminMock.exportarConciliacion).toHaveBeenCalledWith(7);
  });

  it('no debe exportar si no hay corrida seleccionada', async () => {
    await component.exportar();
    expect(adminMock.exportarConciliacion).not.toHaveBeenCalled();
  });
});
