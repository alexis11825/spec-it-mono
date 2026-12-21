import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

/**
 * Una línea de `purchase.order.line` de Odoo. El `state` se copia de la orden
 * (purchase, done, cancel…), así una compra cancelada deja de contar sin
 * desaparecer del histórico.
 */
@Entity('supplier_purchases')
export class SupplierPurchase {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'odoo_line_id', type: 'int' })
  odooLineId: number;

  @Column({ name: 'supplier_id', type: 'int', nullable: true })
  supplierId: number | null;

  @Column({ name: 'supplier_name', type: 'varchar', length: 200, nullable: true })
  supplierName: string | null;

  @Column({ name: 'product_odoo_id', type: 'int', nullable: true })
  productOdooId: number | null;

  @Column({ name: 'product_name', type: 'varchar', length: 200, nullable: true })
  productName: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  qty: number;

  @Column({ name: 'price_unit', type: 'decimal', precision: 12, scale: 2, default: 0 })
  priceUnit: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  subtotal: number;

  @Column({ type: 'varchar', length: 3, default: 'CUP' })
  currency: string;

  @Column({ name: 'order_name', type: 'varchar', length: 64, nullable: true })
  orderName: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  state: string | null;

  @Column({ name: 'ordered_at', type: 'timestamptz', nullable: true })
  orderedAt: Date | null;

  @Column({ name: 'synced_at', type: 'timestamptz', default: () => 'NOW()' })
  syncedAt: Date;
}
