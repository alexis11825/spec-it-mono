import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  VersionColumn,
  Index,
} from 'typeorm';

/**
 * Registro de reserva de stock por orden.
 * Permite saber exactamente cuánto stock reservó cada orden
 * para liberar la cantidad correcta al cancelar/fallar el pago,
 * sin depender de consultar order_items (que puede cambiar).
 */
@Entity('stock_reservations')
@Index('idx_stock_reservations_order', ['orderId'])
@Index('idx_stock_reservations_product', ['productId'])
export class StockReservation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'order_id' })
  orderId: number;

  @Column({ name: 'product_id' })
  productId: number;

  @Column()
  quantity: number;

  @Column({ length: 20, default: 'reserved' })
  status: 'reserved' | 'deducted' | 'released';

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @VersionColumn({ name: 'version', default: 1 })
  version: number;
}
