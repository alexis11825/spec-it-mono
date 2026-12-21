import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  VersionColumn,
  Index,
} from 'typeorm';

export type NotificationType = 'email' | 'push' | 'sms' | 'in_app';
export type NotificationStatus = 'pending' | 'sent' | 'failed' | 'dead_lettered';

const NOTIFICATION_STATUSES = ['pending', 'sent', 'failed', 'dead_lettered'] as const;
const NOTIFICATION_TYPES = ['email', 'push', 'sms', 'in_app'] as const;

@Entity('notifications')
@Index('idx_notifications_status', ['status'])
@Index('idx_notifications_destinatario', ['destinatario'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'enum', enum: NOTIFICATION_TYPES, default: 'email' })
  tipo!: NotificationType;

  @Column()
  destinatario!: string;

  @Column()
  asunto!: string;

  @Column({ type: 'text' })
  cuerpo!: string;

  @Column({ type: 'enum', enum: NOTIFICATION_STATUSES, default: 'pending' })
  status!: NotificationStatus;

  @Column({ default: 0 })
  intentos!: number;

  @Column({ nullable: true })
  error?: string;

  @Column({ nullable: true })
  dedupKey?: string;

  @Column({ type: 'timestamptz', nullable: true })
  enviadoEn?: Date;

  @Column({ type: 'timestamptz', nullable: true })
  deadLetteredEn?: Date;

  @CreateDateColumn()
  creadoEn!: Date;

  @UpdateDateColumn()
  actualizadoEn!: Date;

  @VersionColumn({ name: 'version', default: 1 })
  version: number;
}
