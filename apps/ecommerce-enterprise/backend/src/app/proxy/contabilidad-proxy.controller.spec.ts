import { Test, TestingModule } from '@nestjs/testing';
import { ContabilidadProxyController } from './contabilidad-proxy.controller';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

describe('ContabilidadProxyController', () => {
  let controller: ContabilidadProxyController;
  let proxy: HttpProxyService;

  const mockProxy = { forward: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ContabilidadProxyController],
      providers: [{ provide: HttpProxyService, useValue: mockProxy }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ContabilidadProxyController>(ContabilidadProxyController);
    proxy = module.get<HttpProxyService>(HttpProxyService);
    jest.clearAllMocks();
  });

  it('debe estar definido', () => {
    expect(controller).toBeDefined();
  });

  it('resumen() reenvía al resumen de contabilidad de orders', async () => {
    mockProxy.forward.mockResolvedValue({ porEstado: {} });
    await controller.resumen();
    expect(proxy.forward).toHaveBeenCalledWith('orders', 'contabilidad/resumen', 'GET');
  });

  it('reintentarComprobante() reenvía al endpoint de la orden', async () => {
    mockProxy.forward.mockResolvedValue({ id: 7, estado: 'sincronizado' });
    await controller.reintentarComprobante('12', '7');
    expect(proxy.forward).toHaveBeenCalledWith(
      'orders',
      'orders/12/comprobantes/7/reintentar',
      'POST',
    );
  });
});
