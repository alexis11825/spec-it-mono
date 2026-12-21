import { TestBed } from '@angular/core/testing';
import { AdminExchangeRatesComponent } from './admin-exchange-rates.component';
import { AdminService, ExchangeRateItem } from './admin.service';
import { PLATFORM_ID } from '@angular/core';

describe('AdminExchangeRatesComponent', () => {
  let component: AdminExchangeRatesComponent;
  let adminMock: { obtenerTasas: jest.Mock; crearTasa: jest.Mock };

  const mockTasas: ExchangeRateItem[] = [
    { id: 1, fromCurrency: 'CUP', toCurrency: 'MLC', rate: 0.0042 },
  ];

  beforeEach(() => {
    adminMock = {
      obtenerTasas: jest.fn().mockResolvedValue(mockTasas),
      crearTasa: jest.fn().mockResolvedValue({}),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminExchangeRatesComponent,
        { provide: AdminService, useValue: adminMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminExchangeRatesComponent);
  });

  afterEach(() => jest.restoreAllMocks());

  it('debe crearse', () => expect(component).toBeTruthy());

  it('debe cargar tasas al inicializar', async () => {
    await component.cargar();
    expect(adminMock.obtenerTasas).toHaveBeenCalled();
    expect(component.tasas()).toEqual(mockTasas);
  });

  it('abrirCrear debe mostrar formulario', () => {
    component.abrirCrear();
    expect(component.mostrarFormulario()).toBe(true);
    expect(component.formFrom).toBe('CUP');
  });

  it('cerrarFormulario debe ocultar formulario', () => {
    component.mostrarFormulario.set(true);
    component.cerrarFormulario();
    expect(component.mostrarFormulario()).toBe(false);
  });

  it('guardar debe rechazar monedas iguales', async () => {
    component.formFrom = 'CUP';
    component.formTo = 'CUP';
    await component.guardar();
    expect(component.formularioError()).toBe('Las monedas deben ser diferentes');
    expect(adminMock.crearTasa).not.toHaveBeenCalled();
  });

  it('guardar debe crear tasa y cerrar formulario', async () => {
    component.formFrom = 'CUP';
    component.formTo = 'MLC';
    component.formRate = 0.0042;
    component.mostrarFormulario.set(true);

    await component.guardar();
    expect(adminMock.crearTasa).toHaveBeenCalledWith({ fromCurrency: 'CUP', toCurrency: 'MLC', rate: 0.0042 });
    expect(component.mostrarFormulario()).toBe(false);
  });
});
