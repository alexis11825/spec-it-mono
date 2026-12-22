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
    obtenerProveedores: jest.fn(),
    obtenerComprasProveedores: jest.fn(),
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

  it('cupones, pagos y stock usan 90/30/30 días por defecto y respetan days', async () => {
    mockService.obtenerCupones.mockResolvedValue({});
    mockService.obtenerPagos.mockResolvedValue({});
    mockService.obtenerStock.mockResolvedValue({});

    await controller.cupones();
    expect(mockService.obtenerCupones).toHaveBeenLastCalledWith(90);
    await controller.cupones('15');
    expect(mockService.obtenerCupones).toHaveBeenLastCalledWith(15);

    await controller.pagos();
    expect(mockService.obtenerPagos).toHaveBeenLastCalledWith(30);
    await controller.pagos('7');
    expect(mockService.obtenerPagos).toHaveBeenLastCalledWith(7);

    await controller.stock();
    expect(mockService.obtenerStock).toHaveBeenLastCalledWith(30);
    await controller.stock('60');
    expect(mockService.obtenerStock).toHaveBeenLastCalledWith(60);
  });

  it('clientes respeta el parámetro days', async () => {
    mockService.obtenerClientes.mockResolvedValue({});
    await controller.clientes('30');
    expect(mockService.obtenerClientes).toHaveBeenCalledWith(30);
  });

  it('insights, proveedores y compras de proveedores usan sus defaults', async () => {
    mockService.obtenerInsights.mockResolvedValue([]);
    mockService.obtenerProveedores.mockResolvedValue({});
    mockService.obtenerComprasProveedores.mockResolvedValue({});

    await controller.insights();
    expect(mockService.obtenerInsights).toHaveBeenLastCalledWith(30);
    await controller.insights('7');
    expect(mockService.obtenerInsights).toHaveBeenLastCalledWith(7);

    await controller.proveedores();
    expect(mockService.obtenerProveedores).toHaveBeenLastCalledWith(30);
    await controller.proveedores('14');
    expect(mockService.obtenerProveedores).toHaveBeenLastCalledWith(14);

    await controller.comprasProveedores();
    expect(mockService.obtenerComprasProveedores).toHaveBeenLastCalledWith(90);
    await controller.comprasProveedores('45');
    expect(mockService.obtenerComprasProveedores).toHaveBeenLastCalledWith(45);
  });

  it('listar y obtener snapshots delegan en el servicio', async () => {
    mockService.listarSnapshots.mockResolvedValue([]);
    mockService.obtenerSnapshot.mockResolvedValue({ id: 3 });

    await controller.listarSnapshots();
    expect(mockService.listarSnapshots).toHaveBeenCalled();

    await controller.obtenerSnapshot('3');
    expect(mockService.obtenerSnapshot).toHaveBeenCalledWith(3);
  });
});
