import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { CouponService } from './coupon.service';
import { Coupon } from './coupon.entity';
import { CouponUsage } from './coupon-usage.entity';

const mockCoupon: Coupon = {
  id: 1, code: 'DESC10', discountPercent: 10, description: '10% de descuento',
  active: true, usageLimit: 100, usedCount: 0, validFrom: null, validUntil: null,
  minOrderAmount: 0, freeShipping: false, perUserLimit: 1,
  createdAt: new Date(), updatedAt: new Date(),
} as Coupon;

const mockRepo = { findOne: jest.fn(), find: jest.fn(), create: jest.fn(), save: jest.fn(), remove: jest.fn() };
const mockUsageRepo = { count: jest.fn(), create: jest.fn(), save: jest.fn() };

describe('CouponService', () => {
  let service: CouponService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CouponService,
        { provide: getRepositoryToken(Coupon), useValue: mockRepo },
        { provide: getRepositoryToken(CouponUsage), useValue: mockUsageRepo },
      ],
    }).compile();
    service = module.get<CouponService>(CouponService);
  });

  it('debe estar definido', () => expect(service).toBeDefined());

  describe('validarCupon', () => {
    it('valida cupón activo', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockCoupon);
      const r = await service.validarCupon('desc10', 500);
      expect(r.code).toBe('DESC10');
      expect(r.perUserLimit).toBe(1);
    });

    it('normaliza código', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockCoupon);
      await service.validarCupon('  desc10  ', 500);
      expect(mockRepo.findOne).toHaveBeenCalledWith({ where: { code: 'DESC10' } });
    });

    it('NotFound si no existe', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.validarCupon('NOPE', 500)).rejects.toThrow(NotFoundException);
    });

    it('BadRequest si inactivo', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...mockCoupon, active: false });
      await expect(service.validarCupon('DESC10', 500)).rejects.toThrow(BadRequestException);
    });

    it('BadRequest si expiró', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...mockCoupon, validUntil: new Date('2020-01-01') });
      await expect(service.validarCupon('DESC10', 500)).rejects.toThrow(BadRequestException);
    });

    it('BadRequest si no alcanzó monto mínimo', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...mockCoupon, minOrderAmount: 1000 });
      await expect(service.validarCupon('DESC10', 500)).rejects.toThrow(BadRequestException);
    });

    it('BadRequest si alcanzó límite global', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...mockCoupon, usageLimit: 10, usedCount: 10 });
      await expect(service.validarCupon('DESC10', 500)).rejects.toThrow(BadRequestException);
    });

    it('BadRequest si aún no es válido', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...mockCoupon, validFrom: new Date('2099-01-01') });
      await expect(service.validarCupon('DESC10', 500)).rejects.toThrow(BadRequestException);
    });

    it('permite uso si usuario no ha usado el cupón', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockCoupon);
      mockUsageRepo.count.mockResolvedValueOnce(0);
      const r = await service.validarCupon('DESC10', 500, 42);
      expect(r.code).toBe('DESC10');
    });

    it('rechaza si usuario ya usó el cupón máximo de veces', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...mockCoupon, perUserLimit: 1 });
      mockUsageRepo.count.mockResolvedValueOnce(1);
      await expect(service.validarCupon('DESC10', 500, 42)).rejects.toThrow(BadRequestException);
    });

    it('permite si usos < perUserLimit', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...mockCoupon, perUserLimit: 3 });
      mockUsageRepo.count.mockResolvedValueOnce(2);
      const r = await service.validarCupon('DESC10', 500, 42);
      expect(r.code).toBe('DESC10');
    });

    it('omite validación por usuario si no se pasa userId', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockCoupon);
      await service.validarCupon('DESC10', 500);
      expect(mockUsageRepo.count).not.toHaveBeenCalled();
    });
  });

  describe('aplicarCupon', () => {
    it('incrementa usedCount', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...mockCoupon, usedCount: 5 });
      mockRepo.save.mockImplementation(async (c) => c);
      await service.aplicarCupon('DESC10');
      expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({ usedCount: 6 }));
    });

    it('no hace nada si no existe', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      await service.aplicarCupon('NOPE');
      expect(mockRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('registrarUso', () => {
    it('crea registro de uso', async () => {
      mockUsageRepo.create.mockReturnValueOnce({});
      mockUsageRepo.save.mockResolvedValueOnce({});
      await service.registrarUso(1, 2, 3);
      expect(mockUsageRepo.create).toHaveBeenCalledWith({ userId: 1, couponId: 2, orderId: 3 });
    });
  });

  describe('obtenerUsosPorUsuario', () => {
    it('retorna conteo', async () => {
      mockUsageRepo.count.mockResolvedValueOnce(2);
      expect(await service.obtenerUsosPorUsuario(1, 5)).toBe(2);
    });
  });

  describe('crear', () => {
    it('crea cupón nuevo', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockRepo.create.mockImplementation((d) => d);
      mockRepo.save.mockResolvedValueOnce(mockCoupon);
      expect(await service.crear({ code: 'NEW20', discountPercent: 20 })).toBeDefined();
    });

    it('crea con perUserLimit personalizado', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockRepo.create.mockImplementation((d) => d);
      mockRepo.save.mockResolvedValueOnce({ ...mockCoupon, perUserLimit: 5 });
      await service.crear({ code: 'M', discountPercent: 15, perUserLimit: 5 });
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ perUserLimit: 5 }));
    });

    it('rechaza código duplicado', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockCoupon);
      await expect(service.crear({ code: 'DESC10', discountPercent: 10 })).rejects.toThrow(BadRequestException);
    });
  });

  describe('obtenerTodos', () => {
    it('retorna todos', async () => {
      mockRepo.find.mockResolvedValueOnce([mockCoupon]);
      expect(await service.obtenerTodos()).toHaveLength(1);
    });
  });

  describe('obtenerPorId', () => {
    it('retorna cupón', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockCoupon);
      expect(await service.obtenerPorId(1)).toEqual(mockCoupon);
    });
    it('NotFound si no existe', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.obtenerPorId(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('actualizar', () => {
    it('actualiza cupón', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockCoupon);
      mockRepo.save.mockImplementation(async (c) => c);
      expect((await service.actualizar(1, { discountPercent: 20 })).discountPercent).toBe(20);
    });
  });

  describe('eliminar', () => {
    it('elimina cupón', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockCoupon);
      mockRepo.remove.mockResolvedValueOnce(mockCoupon);
      await service.eliminar(1);
      expect(mockRepo.remove).toHaveBeenCalledWith(mockCoupon);
    });
  });
});
