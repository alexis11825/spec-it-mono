import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type StaticQrPaymentStatus = 'unassigned' | 'assigned' | 'ignored';

/**
 * Pago recibido por el QR estático del comercio que no pudo asociarse
 * automáticamente a una orden (monto distinto o varios candidatos).
 *
 * El QR estático no lleva `order_id` ni un identificador por venta, así que la
 * única forma de asociarlo es por monto + ventana temporal. Cuando esa
 * coincidencia no es inequívoca el pago se guarda aquí y un administrador lo
 * asigna manualmente a la orden correcta.
 */
@Entity('static_qr_payments')
@Index('idx_static_qr_payments_status', ['status'])
@Index('idx_static_qr_payments_amount', ['amount'])
@Index('idx_static_qr_payments_received_at', ['receivedAt'])
export class StaticQrPayment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'enzona_transaction_id', type: 'varchar', length: 100, unique: true })
  enzonaTransactionId: string;

  @Column({ name: 'vendor_identity_code', type: 'varchar', length: 100, nullable: true })
  vendorIdentityCode: string | null;

  @Column({ name: 'merchant_op_id', type: 'varchar', length: 100, nullable: true })
  merchantOpId: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  amount: number | null;

  @Column({ length: 3, default: 'CUP' })
  currency: string;

  @Column({ length: 20, default: 'unassigned' })
  status: StaticQrPaymentStatus;

  @Column({ name: 'payment_id', type: 'int', nullable: true })
  paymentId: number | null;

  @Column({ name: 'order_id', type: 'int', nullable: true })
  orderId: number | null;

  @Column({ name: 'raw_payload', type: 'jsonb', nullable: true })
  rawPayload: Record<string, unknown> | null;

  @Column({ name: 'received_at', type: 'timestamptz' })
  receivedAt: Date;

  @Column({ name: 'assigned_at', type: 'timestamptz', nullable: true })
  assignedAt: Date | null;

  @Column({ name: 'assigned_by', type: 'varchar', length: 100, nullable: true })
  assignedBy: string | null;

  /** Lease de asignación: evita que dos operadores acrediten el mismo pago. */
  @Column({ name: 'claimed_at', type: 'timestamptz', nullable: true })
  claimedAt: Date | null;

  /** Token del proceso que tomó el lease (se compara en el UPDATE final). */
  @Column({ name: 'claimed_by', type: 'varchar', length: 64, nullable: true })
  claimedBy: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
