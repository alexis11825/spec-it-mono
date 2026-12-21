import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  VersionColumn,
  Index,
} from 'typeorm';

@Entity('inventory_items')
@Index('idx_inventory_product_id', ['productId'], { unique: true })
export class InventoryItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'product_id', unique: true })
  productId: number;

  @Column({ name: 'stock_disponible', default: 0 })
  stockDisponible: number;

  @Column({ name: 'stock_reservado', default: 0 })
  stockReservado: number;

  /**
   * Delta firmado entre el stock local y el que Odoo reporta en el quant.
   * Positivo = deducción local aún no confirmada en Odoo; negativo = reposición
   * local (reembolso) aún no confirmada en Odoo. Lo consume el cron de
   * sincronización para no resucitar stock que Odoo todavía no movió.
   */
  @Column({ name: 'stock_pendiente_odoo', type: 'int', default: 0 })
  stockPendienteOdoo: number;

  @Column({ name: 'stock_minimo', default: 0 })
  stockMinimo: number;

  @Column({ name: 'odoo_synced_at', type: 'timestamptz', nullable: true })
  odooSyncedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @VersionColumn({ name: 'version', default: 1 })
  version: number;
}
