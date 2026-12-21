import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

describe('AnalyticsController', () => {
  let controller: AnalyticsController;
  const mockService = {
    obtenerComparativas: jest.fn(),
    obtenerClientes: jest.fn(),
    obtenerCupones: jest.fn(),
    obtenerPagos: jest.fn(),
    obtenerStock: jest.fn(),
    obtenerInsights: jest.fn(),
    crearSnapshot: jest.fn(),
    listarSnapshots: jest.fn(),
    obtenerSnapshot: jest.fn(),
    eliminarSnapshot: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AnalyticsController],
      providers: [{ provide: AnalyticsService, useValue: mockService }],
    }).compile();

    controller = module.get<AnalyticsController>(AnalyticsController);
  });

  it('debería estar definido', () => {
    expect(controller).toBeDefined();
  });

  it('comparativas por defecto usa 30 días', async () => {
    mockService.obtenerComparativas.mockResolvedValue({});
    await controller.comparativas();
    expect(mockService.obtenerComparativas).toHaveBeenCalledWith(30);
  });

  it('comparativas respeta el parámetro days', async () => {
    mockService.obtenerComparativas.mockResolvedValue({});
    await controller.comparativas('90');
    expect(mockService.obtenerComparativas).toHaveBeenCalledWith(90);
  });

  it('clientes por defecto usa 90 días', async () => {
    mockService.obtenerClientes.mockResolvedValue({});
    await controller.clientes();
    expect(mockService.obtenerClientes).toHaveBeenCalledWith(90);
  });

  it('crearSnapshot delega en el servicio', async () => {
    mockService.crearSnapshot.mockResolvedValue({ id: 1 });
    await controller.crearSnapshot({ dias: 30, etiqueta: 'cierre' } as any);
    expect(mockService.crearSnapshot).toHaveBeenCalledWith('cierre', 30);
  });

  it('eliminarSnapshot convierte el id a número', async () => {
    mockService.eliminarSnapshot.mockResolvedValue({ id: 5, eliminado: true });
    await controller.eliminarSnapshot('5');
    expect(mockService.eliminarSnapshot).toHaveBeenCalledWith(5);
  });
});
