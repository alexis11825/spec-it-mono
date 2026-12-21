import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type WebhookEventStatus = 'processed' | 'failed' | 'rejected_window' | 'duplicate' | 'dead_lettered';

@Entity('webhook_events')
@Index('idx_webhook_events_transaction', ['transactionId'])
@Index('idx_webhook_events_status', ['status'])
export class WebhookEvent {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'transaction_id', length: 100 })
  transactionId: string;

  @Column({ length: 20 })
  status: WebhookEventStatus;

  @Column({ type: 'int', name: 'order_id', nullable: true })
  orderId: number | null;

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, any> | null;

  @Column({ name: 'signature_valid', default: false })
  signatureValid: boolean;

  @Column({ type: 'int', name: 'processing_time_ms', nullable: true })
  processingTimeMs: number | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string | null;

  @Column({ name: 'intentos', default: 0 })
  intentos: number;

  @Column({ name: 'dead_lettered_at', type: 'timestamptz', nullable: true })
  deadLetteredAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
