import { Test, TestingModule } from '@nestjs/testing';
import { StatsProxyController } from './stats-proxy.controller';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

describe('StatsProxyController', () => {
  let controller: StatsProxyController;
  let proxy: HttpProxyService;

  const mockProxy = {
    forward: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [StatsProxyController],
      providers: [{ provide: HttpProxyService, useValue: mockProxy }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<StatsProxyController>(StatsProxyController);
    proxy = module.get<HttpProxyService>(HttpProxyService);
    jest.clearAllMocks();
  });

  it('debería estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('obtenerIngresos', () => {
    it('debería reenviar a orders service sin days', async () => {
      mockProxy.forward.mockResolvedValue({ data: [] });
      await controller.obtenerIngresos();
      expect(proxy.forward).toHaveBeenCalledWith('orders', 'stats/revenue', 'GET');
    });

    it('debería reenviar con query param days', async () => {
      mockProxy.forward.mockResolvedValue({ data: [] });
      await controller.obtenerIngresos('14');
      expect(proxy.forward).toHaveBeenCalledWith('orders', 'stats/revenue?days=14', 'GET');
    });
  });

  describe('obtenerOrdenesPorEstado', () => {
    it('debería reenviar a orders service', async () => {
      mockProxy.forward.mockResolvedValue({ draft: 1, confirmed: 2, paid: 3, cancelled: 0 });
      await controller.obtenerOrdenesPorEstado();
      expect(proxy.forward).toHaveBeenCalledWith('orders', 'stats/orders-by-status', 'GET');
    });
  });

  describe('obtenerTopProductos', () => {
    it('debería reenviar sin limit', async () => {
      mockProxy.forward.mockResolvedValue([]);
      await controller.obtenerTopProductos();
      expect(proxy.forward).toHaveBeenCalledWith('orders', 'stats/top-products', 'GET');
    });

    it('debería reenviar con query param limit', async () => {
      mockProxy.forward.mockResolvedValue([]);
      await controller.obtenerTopProductos('10');
      expect(proxy.forward).toHaveBeenCalledWith('orders', 'stats/top-products?limit=10', 'GET');
    });
  });

  describe('obtenerTicketPromedio', () => {
    it('debería reenviar sin days', async () => {
      mockProxy.forward.mockResolvedValue([]);
      await controller.obtenerTicketPromedio();
      expect(proxy.forward).toHaveBeenCalledWith('orders', 'stats/ticket-average', 'GET');
    });

    it('debería reenviar con query param days', async () => {
      mockProxy.forward.mockResolvedValue([]);
      await controller.obtenerTicketPromedio('30');
      expect(proxy.forward).toHaveBeenCalledWith('orders', 'stats/ticket-average?days=30', 'GET');
    });
  });

  describe('obtenerVentasPorLocalidad', () => {
    it('debería reenviar a orders service', async () => {
      mockProxy.forward.mockResolvedValue([]);
      await controller.obtenerVentasPorLocalidad();
      expect(proxy.forward).toHaveBeenCalledWith('orders', 'stats/sales-by-locality', 'GET');
    });
  });

  describe('obtenerVentasPorMetodoPago', () => {
    it('debería reenviar a orders service', async () => {
      mockProxy.forward.mockResolvedValue([]);
      await controller.obtenerVentasPorMetodoPago();
      expect(proxy.forward).toHaveBeenCalledWith('orders', 'stats/sales-by-payment-method', 'GET');
    });
  });

  describe('obtenerMetricasEnvio', () => {
    it('debería reenviar sin days', async () => {
      mockProxy.forward.mockResolvedValue({});
      await controller.obtenerMetricasEnvio();
      expect(proxy.forward).toHaveBeenCalledWith('orders', 'stats/shipping', 'GET');
    });

    it('debería reenviar con query param days', async () => {
      mockProxy.forward.mockResolvedValue({});
      await controller.obtenerMetricasEnvio('90');
      expect(proxy.forward).toHaveBeenCalledWith('orders', 'stats/shipping?days=90', 'GET');
    });
  });
});
