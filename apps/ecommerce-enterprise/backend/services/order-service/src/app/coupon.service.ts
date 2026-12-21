import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Coupon } from './coupon.entity';
import { CouponUsage } from './coupon-usage.entity';

export interface CuponValidado {
  id: number;
  code: string;
  discountPercent: number;
  description: string | null;
  freeShipping: boolean;
  minOrderAmount: number;
  perUserLimit: number;
}

@Injectable()
export class CouponService {
  private readonly logger = new Logger(CouponService.name);

  constructor(
    @InjectRepository(Coupon)
    private readonly couponRepo: Repository<Coupon>,
    @InjectRepository(CouponUsage)
    private readonly couponUsageRepo: Repository<CouponUsage>,
  ) {}

  async validarCupon(code: string, orderAmount: number, userId?: number): Promise<CuponValidado> {
    const normalizado = code.trim().toUpperCase();
    const cupon = await this.couponRepo.findOne({ where: { code: normalizado } });

    if (!cupon) {
      throw new NotFoundException(`Cupón "${normalizado}" no encontrado`);
    }

    if (!cupon.active) {
      throw new BadRequestException(`Cupón "${normalizado}" no está activo`);
    }

    const ahora = new Date();
    if (cupon.validFrom && ahora < cupon.validFrom) {
      throw new BadRequestException(`Cupón "${normalizado}" aún no es válido (disponible desde ${cupon.validFrom.toISOString()})`);
    }

    if (cupon.validUntil && ahora > cupon.validUntil) {
      throw new BadRequestException(`Cupón "${normalizado}" ha expirado`);
    }

    if (cupon.usageLimit !== null && cupon.usedCount >= cupon.usageLimit) {
      throw new BadRequestException(`Cupón "${normalizado}" ha alcanzado el límite de usos`);
    }

    if (orderAmount < Number(cupon.minOrderAmount)) {
      throw new BadRequestException(
        `Monto mínimo para cupón "${normalizado}" es ${cupon.minOrderAmount}, su orden es ${orderAmount}`,
      );
    }

    if (userId) {
      const usosPrevios = await this.couponUsageRepo.count({
        where: { userId, couponId: cupon.id },
      });
      if (usosPrevios >= cupon.perUserLimit) {
        throw new BadRequestException(
          `Ya usaste el cupón "${normalizado}" el máximo de veces permitidas (${cupon.perUserLimit})`,
        );
      }
    }

    return {
      id: cupon.id,
      code: cupon.code,
      discountPercent: Number(cupon.discountPercent),
      description: cupon.description,
      freeShipping: cupon.freeShipping,
      minOrderAmount: Number(cupon.minOrderAmount),
      perUserLimit: cupon.perUserLimit,
    };
  }

  async aplicarCupon(code: string): Promise<void> {
    const normalizado = code.trim().toUpperCase();
    const cupon = await this.couponRepo.findOne({ where: { code: normalizado } });
    if (!cupon) return;

    cupon.usedCount += 1;
    await this.couponRepo.save(cupon);
    this.logger.log(`Cupón "${normalizado}" aplicado (usado ${cupon.usedCount}/${cupon.usageLimit ?? '∞'})`);
  }

  async registrarUso(userId: number, couponId: number, orderId: number): Promise<void> {
    const uso = this.couponUsageRepo.create({ userId, couponId, orderId });
    await this.couponUsageRepo.save(uso);
    this.logger.log(`Uso de cupón #${couponId} registrado para usuario #${userId}, orden #${orderId}`);
  }

  async obtenerUsosPorUsuario(userId: number, couponId: number): Promise<number> {
    return this.couponUsageRepo.count({ where: { userId, couponId } });
  }

  async crear(dto: {
    code: string;
    discountPercent: number;
    description?: string;
    usageLimit?: number;
    validFrom?: Date;
    validUntil?: Date;
    minOrderAmount?: number;
    freeShipping?: boolean;
    perUserLimit?: number;
  }): Promise<Coupon> {
    const normalizado = dto.code.trim().toUpperCase();
    const existente = await this.couponRepo.findOne({ where: { code: normalizado } });
    if (existente) {
      throw new BadRequestException(`Ya existe un cupón con código "${normalizado}"`);
    }

    const cupon = this.couponRepo.create({
      code: normalizado,
      discountPercent: dto.discountPercent,
      description: dto.description ?? null,
      usageLimit: dto.usageLimit ?? null,
      validFrom: dto.validFrom ?? null,
      validUntil: dto.validUntil ?? null,
      minOrderAmount: dto.minOrderAmount ?? 0,
      freeShipping: dto.freeShipping ?? false,
      perUserLimit: dto.perUserLimit ?? 1,
    });
    return this.couponRepo.save(cupon);
  }

  async obtenerTodos(): Promise<Coupon[]> {
    return this.couponRepo.find({ order: { id: 'DESC' } });
  }

  async obtenerPorId(id: number): Promise<Coupon> {
    const cupon = await this.couponRepo.findOne({ where: { id } });
    if (!cupon) throw new NotFoundException(`Cupón #${id} no encontrado`);
    return cupon;
  }

  async actualizar(id: number, dto: Partial<Coupon>): Promise<Coupon> {
    const cupon = await this.obtenerPorId(id);
    Object.assign(cupon, dto);
    return this.couponRepo.save(cupon);
  }

  async eliminar(id: number): Promise<void> {
    const cupon = await this.obtenerPorId(id);
    await this.couponRepo.remove(cupon);
  }
}
