import { TestBed } from '@angular/core/testing';
import { AdminAnalisisComponent } from './admin-analisis.component';
import { AdminAnalisisService, AnalisisComparativas } from './admin-analisis.service';
import { ToastrService } from '../../core/services/toastr.service';
import { TranslationService } from '../../core/i18n';

describe('AdminAnalisisComponent', () => {
  const comparativas: AnalisisComparativas = {
    periodo: {
      dias: 30,
      actual: { desde: '2026-11-01', hasta: '2026-11-30' },
      anterior: { desde: '2026-10-01', hasta: '2026-10-31' },
      interanual: { desde: '2025-11-01', hasta: '2025-11-30' },
    },
    kpis: [
      { clave: 'ingresos', actual: 1000, anterior: 800, interanual: 600, variacionPct: 25, variacionYoYPct: 66.7 },
    ],
    serieDiaria: [{ etiqueta: '2026-11-01', actual: 100, anterior: 80 }],
    serieMensual: [{ mes: '2026-11', actual: 1000, interanual: 600 }],
    porLocalidad: [],
    porMetodoPago: [],
    porCategoria: [],
    porProducto: [],
    margenPorCategoria: [],
  };

  let analisisMock: {
    obtenerComparativas: jest.Mock;
    obtenerClientes: jest.Mock;
    obtenerCupones: jest.Mock;
    obtenerPagos: jest.Mock;
    obtenerStock: jest.Mock;
    obtenerInsights: jest.Mock;
    listarSnapshots: jest.Mock;
    crearSnapshot: jest.Mock;
    eliminarSnapshot: jest.Mock;
  };

  beforeEach(() => {
    analisisMock = {
      obtenerComparativas: jest.fn().mockResolvedValue(comparativas),
      obtenerClientes: jest.fn().mockResolvedValue({}),
      obtenerCupones: jest.fn().mockResolvedValue({}),
      obtenerPagos: jest.fn().mockResolvedValue({}),
      obtenerStock: jest.fn().mockResolvedValue({}),
      obtenerInsights: jest.fn().mockResolvedValue([]),
      listarSnapshots: jest.fn().mockResolvedValue([]),
      crearSnapshot: jest.fn().mockResolvedValue({ id: 1 }),
      eliminarSnapshot: jest.fn().mockResolvedValue({ id: 1, eliminado: true }),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminAnalisisComponent,
        { provide: AdminAnalisisService, useValue: analisisMock },
        { provide: ToastrService, useValue: { exito: jest.fn(), error: jest.fn() } },
        { provide: TranslationService, useValue: { translate: jest.fn((k: string) => k) } },
      ],
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('debería crearse', () => {
    const component = TestBed.inject(AdminAnalisisComponent);
    expect(component).toBeTruthy();
  });

  it('debería cargar comparativas al iniciar', async () => {
    const component = TestBed.inject(AdminAnalisisComponent);
    component.ngOnInit();
    await new Promise((resolve) => setTimeout(resolve));

    expect(analisisMock.obtenerComparativas).toHaveBeenCalledWith(30);
    expect(component.comparativas()).toEqual(comparativas);
  });

  it('debería cargar una sección solo una vez', async () => {
    const component = TestBed.inject(AdminAnalisisComponent);
    component.ngOnInit();
    await new Promise((resolve) => setTimeout(resolve));

    component.cambiarSeccion('pagos');
    await new Promise((resolve) => setTimeout(resolve));
    component.cambiarSeccion('comparativas');
    component.cambiarSeccion('pagos');
    await new Promise((resolve) => setTimeout(resolve));

    expect(analisisMock.obtenerPagos).toHaveBeenCalledTimes(1);
  });

  it('variacionTexto formatea el signo y el porcentaje', () => {
    const component = TestBed.inject(AdminAnalisisComponent);
    expect(component.variacionTexto(25)).toBe('+25%');
    expect(component.variacionTexto(-3.5)).toBe('-3.5%');
    expect(component.variacionTexto(null)).toBe('—');
  });
});
