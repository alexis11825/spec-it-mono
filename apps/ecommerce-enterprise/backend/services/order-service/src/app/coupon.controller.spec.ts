import { Test, TestingModule } from '@nestjs/testing';
import { CouponController } from './coupon.controller';
import { CouponService } from './coupon.service';

describe('CouponController', () => {
  let controller: CouponController;
  let service: jest.Mocked<CouponService>;

  const mockCouponService = {
    obtenerTodos: jest.fn(),
    validarCupon: jest.fn(),
    obtenerPorId: jest.fn(),
    crear: jest.fn(),
    aplicarCupon: jest.fn(),
    actualizar: jest.fn(),
    eliminar: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CouponController],
      providers: [{ provide: CouponService, useValue: mockCouponService }],
    }).compile();
    controller = module.get<CouponController>(CouponController);
    service = module.get(CouponService);
    jest.clearAllMocks();
  });

  it('should be defined', () => expect(controller).toBeDefined());

  it('obtenerTodos', async () => {
    service.obtenerTodos.mockResolvedValue([] as any);
    expect(await controller.obtenerTodos()).toEqual([]);
  });

  it('validar con code y amount', async () => {
    service.validarCupon.mockResolvedValue({ valid: true } as any);
    expect(await controller.validar('CODE10', '150')).toBeDefined();
    expect(service.validarCupon).toHaveBeenCalledWith('CODE10', 150, undefined);
  });

  it('validar con userId', async () => {
    service.validarCupon.mockResolvedValue({ valid: true } as any);
    expect(await controller.validar('CODE10', '150', '42')).toBeDefined();
    expect(service.validarCupon).toHaveBeenCalledWith('CODE10', 150, 42);
  });

  it('validar sin amount', async () => {
    service.validarCupon.mockResolvedValue({ valid: true } as any);
    await controller.validar('CODE10');
    expect(service.validarCupon).toHaveBeenCalledWith('CODE10', 0, undefined);
  });

  it('obtenerPorId', async () => {
    service.obtenerPorId.mockResolvedValue({ id: 1 } as any);
    expect(await controller.obtenerPorId('1')).toBeDefined();
  });

  it('crear con perUserLimit', async () => {
    const dto = { code: 'V25', discountPercent: 25, perUserLimit: 3 };
    service.crear.mockResolvedValue({ id: 1 } as any);
    expect(await controller.crear(dto)).toBeDefined();
    expect(service.crear).toHaveBeenCalledWith(expect.objectContaining({ perUserLimit: 3 }));
  });

  it('aplicar', async () => {
    service.validarCupon.mockResolvedValue({ valid: true } as any);
    service.aplicarCupon.mockResolvedValue(undefined as any);
    const result = await controller.aplicar({ code: 'CODE10', orderAmount: 100 }, { user: { id: 5 } } as any);
    expect(result.applied).toBe(true);
    expect(service.validarCupon).toHaveBeenCalledWith('CODE10', 100, 5);
  });

  it('actualizar', async () => {
    service.actualizar.mockResolvedValue({ id: 1 } as any);
    expect(await controller.actualizar('1', { discountPercent: 50 })).toBeDefined();
  });

  it('eliminar', async () => {
    service.eliminar.mockResolvedValue(undefined as any);
    await controller.eliminar('1');
    expect(service.eliminar).toHaveBeenCalledWith(1);
  });
});
