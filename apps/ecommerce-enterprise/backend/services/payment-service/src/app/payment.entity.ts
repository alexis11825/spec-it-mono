import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  VersionColumn,
  Index,
} from 'typeorm';

import type { PaymentStatus } from '@project/contracts';

export type { PaymentStatus };

/**
 * Pago de una orden. La invariante «una sola intención de cobro viva por orden»
 * la impone el índice único parcial `ux_payments_order_vivo` (migración
 * 1785920000000), que TypeORM no puede expresar como decorador; `crearPago`
 * además reutiliza el pago vivo antes de llamar a EnZona.
 */
@Entity('payments')
@Index('idx_payments_order_id', ['orderId'])
@Index('idx_payments_status', ['status'])
export class Payment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'order_id' })
  orderId: number;

  @Column({ type: 'int', name: 'user_id', nullable: true })
  userId: number | null;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: number;

  @Column({ length: 3, default: 'CUP' })
  currency: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  method: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: PaymentStatus;

  @Column({ type: 'varchar', name: 'idempotency_key', length: 100, nullable: true, unique: true })
  idempotencyKey: string | null;

  @Column({ type: 'varchar', name: 'enzona_transaction_id', length: 100, nullable: true })
  enzonaTransactionId: string | null;

  @Column({ name: 'qr_code', type: 'text', nullable: true })
  qrCode: string | null;

  @Column({ name: 'redirect_url', type: 'text', nullable: true })
  redirectUrl: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any> | null;

  @Column({ type: 'varchar', name: 'sender_phone', length: 20, nullable: true })
  senderPhone: string | null;

  @Column({ type: 'varchar', name: 'verification_reference', length: 100, nullable: true })
  verificationReference: string | null;

  @Column({ type: 'varchar', name: 'verified_by', length: 100, nullable: true })
  verifiedBy: string | null;

  @Column({ name: 'verified_at', type: 'timestamptz', nullable: true })
  verifiedAt: Date | null;

  @Column({ name: 'webhook_received_at', type: 'timestamptz', nullable: true })
  webhookReceivedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @VersionColumn({ name: 'version', default: 1 })
  version: number;
}
