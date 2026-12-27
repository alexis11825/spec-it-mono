import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Registro ligero del comprobante contable emitido por el ecommerce. Odoo es
 * el libro contable; esta tabla existe para idempotencia, auditoría y
 * reintentos. La unicidad por (orden, pago, tipo) la impone el índice único
 * parcial `ux_comprobantes_order_payment_tipo` (migración 1785950000000).
 */
export type ComprobanteTipo =
  | 'factura_venta'
  | 'cobro'
  | 'ingreso_envio'
  | 'costo_venta'
  | 'nota_credito'
  | 'reembolso_pago'
  | 'reverso_envio'
  | 'reverso_costo_venta';

export type ComprobanteEstado = 'pendiente' | 'sincronizado' | 'error' | 'fallido';

@Entity('comprobantes_contables')
@Index('idx_comprobantes_order', ['orderId'])
@Index('idx_comprobantes_estado', ['estado'])
export class ComprobanteContable {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'order_id', type: 'int' })
  orderId: number;

  @Column({ name: 'payment_id', type: 'int', nullable: true })
  paymentId: number | null;

  @Column({ type: 'varchar', length: 40 })
  tipo: ComprobanteTipo;

  @Column({ type: 'varchar', length: 20, default: 'pendiente' })
  estado: ComprobanteEstado;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  monto: number;

  @Column({ length: 3, default: 'CUP' })
  moneda: string;

  @Column({ name: 'odoo_model', type: 'varchar', length: 60, nullable: true })
  odooModel: string | null;

  @Column({ name: 'odoo_id', type: 'int', nullable: true })
  odooId: number | null;

  @Column({ name: 'odoo_ref', type: 'varchar', length: 200, nullable: true })
  odooRef: string | null;

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, any> | null;

  @Column({ type: 'int', default: 0 })
  intentos: number;

  @Column({ name: 'ultimo_error', type: 'text', nullable: true })
  ultimoError: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
