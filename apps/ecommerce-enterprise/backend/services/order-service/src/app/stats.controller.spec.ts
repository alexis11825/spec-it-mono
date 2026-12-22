import { Test, TestingModule } from '@nestjs/testing';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';

describe('StatsController', () => {
  let controller: StatsController;
  let service: StatsService;

  const mockStatsService = {
    obtenerIngresos: jest.fn(),
    obtenerOrdenesPorEstado: jest.fn(),
    obtenerTopProductos: jest.fn(),
    obtenerTicketPromedio: jest.fn(),
    obtenerVentasPorLocalidad: jest.fn(),
    obtenerVentasPorMetodoPago: jest.fn(),
    obtenerMetricasEnvio: jest.fn(),
    obtenerIngresosMensuales: jest.fn(),
    obtenerResumenKpis: jest.fn(),
    obtenerEmbudo: jest.fn(),
    registrarEvento: jest.fn(),
    obtenerTopCategorias: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [StatsController],
      providers: [{ provide: StatsService, useValue: mockStatsService }],
    }).compile();

    controller = module.get<StatsController>(StatsController);
    service = module.get<StatsService>(StatsService);
    jest.clearAllMocks();
  });

  it('debería estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('obtenerIngresos', () => {
    it('debería llamar al servicio con días por defecto', async () => {
      mockStatsService.obtenerIngresos.mockResolvedValue([]);
      await controller.obtenerIngresos();
      expect(service.obtenerIngresos).toHaveBeenCalledWith(7);
    });

    it('debería pasar el parámetro days al servicio', async () => {
      mockStatsService.obtenerIngresos.mockResolvedValue([]);
      await controller.obtenerIngresos('30');
      expect(service.obtenerIngresos).toHaveBeenCalledWith(30);
    });
  });

  describe('obtenerOrdenesPorEstado', () => {
    it('debería llamar al servicio', async () => {
      const mockResult = { draft: 1, confirmed: 2, paid: 3, cancelled: 0 };
      mockStatsService.obtenerOrdenesPorEstado.mockResolvedValue(mockResult);
      const result = await controller.obtenerOrdenesPorEstado();
      expect(result).toEqual(mockResult);
    });
  });

  describe('obtenerTopProductos', () => {
    it('debería llamar al servicio con límite por defecto', async () => {
      mockStatsService.obtenerTopProductos.mockResolvedValue([]);
      await controller.obtenerTopProductos();
      expect(service.obtenerTopProductos).toHaveBeenCalledWith(5);
    });

    it('debería pasar el parámetro limit al servicio', async () => {
      mockStatsService.obtenerTopProductos.mockResolvedValue([]);
      await controller.obtenerTopProductos('10');
      expect(service.obtenerTopProductos).toHaveBeenCalledWith(10);
    });
  });

  describe('obtenerTicketPromedio', () => {
    it('debería llamar al servicio con días por defecto', async () => {
      mockStatsService.obtenerTicketPromedio.mockResolvedValue([]);
      await controller.obtenerTicketPromedio();
      expect(service.obtenerTicketPromedio).toHaveBeenCalledWith(7);
    });

    it('debería pasar el parámetro days al servicio', async () => {
      const mockResult = [{ date: '2026-10-24', ticketPromedio: 500.5 }];
      mockStatsService.obtenerTicketPromedio.mockResolvedValue(mockResult);
      const result = await controller.obtenerTicketPromedio('90');
      expect(service.obtenerTicketPromedio).toHaveBeenCalledWith(90);
      expect(result).toEqual(mockResult);
    });
  });

  describe('obtenerVentasPorLocalidad', () => {
    it('debería llamar al servicio y retornar las filas', async () => {
      const mockResult = [{ localidad: 'Nueva Gerona', ordenes: 10, ingresos: 12000 }];
      mockStatsService.obtenerVentasPorLocalidad.mockResolvedValue(mockResult);
      const result = await controller.obtenerVentasPorLocalidad();
      expect(service.obtenerVentasPorLocalidad).toHaveBeenCalled();
      expect(result).toEqual(mockResult);
    });
  });

  describe('obtenerVentasPorMetodoPago', () => {
    it('debería llamar al servicio y retornar las filas', async () => {
      const mockResult = [{ metodoPago: 'enzona', ordenes: 5, ingresos: 8000 }];
      mockStatsService.obtenerVentasPorMetodoPago.mockResolvedValue(mockResult);
      const result = await controller.obtenerVentasPorMetodoPago();
      expect(service.obtenerVentasPorMetodoPago).toHaveBeenCalled();
      expect(result).toEqual(mockResult);
    });
  });

  describe('obtenerMetricasEnvio', () => {
    it('debería usar 30 días por defecto', async () => {
      mockStatsService.obtenerMetricasEnvio.mockResolvedValue({});
      await controller.obtenerMetricasEnvio();
      expect(service.obtenerMetricasEnvio).toHaveBeenCalledWith(30);
    });

    it('debería pasar el parámetro days al servicio', async () => {
      const mockResult = { pedidos: 10, entregados: 4 };
      mockStatsService.obtenerMetricasEnvio.mockResolvedValue(mockResult);
      const result = await controller.obtenerMetricasEnvio('90');
      expect(service.obtenerMetricasEnvio).toHaveBeenCalledWith(90);
      expect(result).toEqual(mockResult);
    });
  });

  describe('obtenerIngresosMensuales', () => {
    it('usa 12 meses por defecto y respeta months', async () => {
      mockStatsService.obtenerIngresosMensuales.mockResolvedValue([]);
      await controller.obtenerIngresosMensuales();
      expect(service.obtenerIngresosMensuales).toHaveBeenLastCalledWith(12);
      await controller.obtenerIngresosMensuales('6');
      expect(service.obtenerIngresosMensuales).toHaveBeenLastCalledWith(6);
    });
  });

  describe('obtenerResumenKpis', () => {
    it('delega en el servicio', async () => {
      mockStatsService.obtenerResumenKpis.mockResolvedValue({ ventasHoy: 1 });
      await expect(controller.obtenerResumenKpis()).resolves.toEqual({ ventasHoy: 1 });
    });
  });

  describe('obtenerEmbudo', () => {
    it('usa 30 días por defecto y respeta days', async () => {
      mockStatsService.obtenerEmbudo.mockResolvedValue({});
      await controller.obtenerEmbudo();
      expect(service.obtenerEmbudo).toHaveBeenLastCalledWith(30);
      await controller.obtenerEmbudo('7');
      expect(service.obtenerEmbudo).toHaveBeenLastCalledWith(7);
    });
  });

  describe('registrarEvento', () => {
    it('delega el DTO en el servicio', async () => {
      const dto = { evento: 'visit', sessionId: 's-1' } as any;
      mockStatsService.registrarEvento.mockResolvedValue(undefined);
      await controller.registrarEvento(dto);
      expect(service.registrarEvento).toHaveBeenCalledWith(dto);
    });
  });

  describe('obtenerTopCategorias', () => {
    it('usa 10 categorías por defecto y respeta limit', async () => {
      mockStatsService.obtenerTopCategorias.mockResolvedValue([]);
      await controller.obtenerTopCategorias();
      expect(service.obtenerTopCategorias).toHaveBeenLastCalledWith(10);
      await controller.obtenerTopCategorias('3');
      expect(service.obtenerTopCategorias).toHaveBeenLastCalledWith(3);
    });
  });
});
