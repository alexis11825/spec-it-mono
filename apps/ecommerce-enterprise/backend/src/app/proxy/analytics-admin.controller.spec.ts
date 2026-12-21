import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsAdminController } from './analytics-admin.controller';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

describe('AnalyticsAdminController', () => {
  let controller: AnalyticsAdminController;
  let proxy: HttpProxyService;

  const mockProxy = { forward: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AnalyticsAdminController],
      providers: [{ provide: HttpProxyService, useValue: mockProxy }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AnalyticsAdminController>(AnalyticsAdminController);
    proxy = module.get<HttpProxyService>(HttpProxyService);
    jest.clearAllMocks();
  });

  it('debería estar definido', () => {
    expect(controller).toBeDefined();
  });

  it('comparativas reenvía sin days', async () => {
    mockProxy.forward.mockResolvedValue({});
    await controller.comparativas();
    expect(proxy.forward).toHaveBeenCalledWith('orders', 'analytics/comparison', 'GET');
  });

  it('comparativas reenvía con days', async () => {
    mockProxy.forward.mockResolvedValue({});
    await controller.comparativas('90');
    expect(proxy.forward).toHaveBeenCalledWith('orders', 'analytics/comparison?days=90', 'GET');
  });

  it('pagos reenvía con days', async () => {
    mockProxy.forward.mockResolvedValue({});
    await controller.pagos('30');
    expect(proxy.forward).toHaveBeenCalledWith('orders', 'analytics/payments?days=30', 'GET');
  });

  it('crearSnapshot reenvía el cuerpo por POST', async () => {
    mockProxy.forward.mockResolvedValue({ id: 1 });
    await controller.crearSnapshot({ etiqueta: 'cierre', dias: 30 });
    expect(proxy.forward).toHaveBeenCalledWith('orders', 'analytics/snapshots', 'POST', {
      etiqueta: 'cierre',
      dias: 30,
    });
  });

  it('eliminarSnapshot reenvía por DELETE', async () => {
    mockProxy.forward.mockResolvedValue({ id: 7, eliminado: true });
    await controller.eliminarSnapshot('7');
    expect(proxy.forward).toHaveBeenCalledWith('orders', 'analytics/snapshots/7', 'DELETE');
  });
});
