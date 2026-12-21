import { Test, TestingModule } from '@nestjs/testing';
import { CouponProxyController } from './coupon-proxy.controller';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

describe('CouponProxyController', () => {
  let controller: CouponProxyController;
  let proxyService: HttpProxyService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CouponProxyController],
      providers: [{ provide: HttpProxyService, useValue: { forward: jest.fn() } }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();
    controller = module.get<CouponProxyController>(CouponProxyController);
    proxyService = module.get<HttpProxyService>(HttpProxyService);
  });

  it('should be defined', () => expect(controller).toBeDefined());

  it('listar', async () => {
    jest.spyOn(proxyService, 'forward').mockResolvedValue({});
    await controller.listar();
    expect(proxyService.forward).toHaveBeenCalledWith('orders', 'coupons', 'GET');
  });

  it('validar sin sesión ni orderAmount', async () => {
    jest.spyOn(proxyService, 'forward').mockResolvedValue({});
    await controller.validar('CODE', undefined, {});
    expect(proxyService.forward).toHaveBeenCalledWith('orders', `coupons/validate?code=CODE`, 'GET');
  });

  it('validar con orderAmount y sesión: el userId sale del token', async () => {
    jest.spyOn(proxyService, 'forward').mockResolvedValue({});
    await controller.validar('CODE', '100', { user: { id: 5 } });
    expect(proxyService.forward).toHaveBeenCalledWith('orders', 'coupons/validate?code=CODE&orderAmount=100&userId=5', 'GET');
  });

  it('obtener por ID', async () => {
    jest.spyOn(proxyService, 'forward').mockResolvedValue({});
    await controller.obtener('123');
    expect(proxyService.forward).toHaveBeenCalledWith('orders', 'coupons/123', 'GET');
  });

  it('crear', async () => {
    jest.spyOn(proxyService, 'forward').mockResolvedValue({});
    await controller.crear({ code: 'X' });
    expect(proxyService.forward).toHaveBeenCalledWith('orders', 'coupons', 'POST', { code: 'X' });
  });

  it('aplicar', async () => {
    jest.spyOn(proxyService, 'forward').mockResolvedValue({});
    await controller.aplicar({ code: 'Y' });
    expect(proxyService.forward).toHaveBeenCalledWith('orders', 'coupons/apply', 'POST', { code: 'Y' });
  });

  it('actualizar', async () => {
    jest.spyOn(proxyService, 'forward').mockResolvedValue({});
    await controller.actualizar('1', { discount: 20 });
    expect(proxyService.forward).toHaveBeenCalledWith('orders', 'coupons/1', 'PATCH', { discount: 20 });
  });

  it('eliminar', async () => {
    jest.spyOn(proxyService, 'forward').mockResolvedValue({});
    await controller.eliminar('1');
    expect(proxyService.forward).toHaveBeenCalledWith('orders', 'coupons/1', 'DELETE');
  });
});
