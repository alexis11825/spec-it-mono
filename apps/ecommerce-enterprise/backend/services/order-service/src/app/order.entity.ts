import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  VersionColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { OrderItem } from './order-item.entity';
import type { OrderStatus } from '@project/contracts';

export type { OrderStatus };

/**
 * La unicidad de `idempotency_key` la impone el índice único parcial
 * `ux_orders_user_idempotency` (migración 1785930000000), que TypeORM no puede
 * expresar como decorador; `OrderService.crear` además devuelve la orden
 * existente antes de insertar.
 */
@Entity('orders')
@Index('idx_orders_status', ['status'])
@Index('idx_orders_user_id', ['userId'])
export class Order {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_id' })
  userId: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  total: number;

  @Column({ length: 3, default: 'CUP' })
  currency: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: OrderStatus;

  @Column({ name: 'direccion_envio', type: 'jsonb', nullable: true })
  direccionEnvio: Record<string, any> | null;

  @Column({ name: 'tipo_envio', length: 20, default: 'domicilio' })
  tipoEnvio: string;

  @Column({ type: 'int', name: 'punto_recogida_id', nullable: true })
  puntoRecogidaId: number | null;

  @Column({ type: 'varchar', name: 'metodo_pago', length: 50, nullable: true })
  metodoPago: string | null;

  @Column({ name: 'tracking_number', type: 'varchar', length: 100, nullable: true })
  trackingNumber: string | null;

  /** URL pública para rastrear el envío con la mensajería (opcional). */
  @Column({ name: 'tracking_url', type: 'varchar', length: 500, nullable: true })
  trackingUrl: string | null;

  @Column({ name: 'carrier', type: 'varchar', length: 100, nullable: true })
  carrier: string | null;

  @Column({ name: 'shipping_cost', type: 'decimal', precision: 10, scale: 2, default: 0 })
  shippingCost: number;

  @Column({ name: 'shipped_at', type: 'timestamptz', nullable: true })
  shippedAt: Date | null;

  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  deliveredAt: Date | null;

  @Column({ name: 'notas', type: 'text', nullable: true })
  notas: string | null;

  @Column({ type: 'varchar', name: 'coupon_code', length: 50, nullable: true })
  couponCode: string | null;

  @Column({ name: 'discount_percent', type: 'decimal', precision: 5, scale: 2, default: 0 })
  discountPercent: number;

  @Column({ name: 'discount_amount', type: 'decimal', precision: 12, scale: 2, default: 0 })
  discountAmount: number;

  @Column({ name: 'free_shipping', default: false })
  freeShipping: boolean;

  /** Clave de idempotencia del alta: la misma clave devuelve la misma orden. */
  @Column({ name: 'idempotency_key', type: 'varchar', length: 100, nullable: true })
  idempotencyKey: string | null;

  @Column({ name: 'subtotal', type: 'decimal', precision: 12, scale: 2, default: 0 })
  subtotal: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @VersionColumn({ name: 'version', default: 1 })
  version: number;

  @OneToMany(() => OrderItem, item => item.order)
  items: OrderItem[];
}
