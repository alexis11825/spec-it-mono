import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export const FUNNEL_EVENT_TYPES = ['visit', 'cart', 'checkout', 'purchase'] as const;
export type FunnelEventType = (typeof FUNNEL_EVENT_TYPES)[number];

/**
 * Evento básico del embudo de conversión (visitas → carrito → checkout → compra).
 * Se registra desde el frontend para que el dashboard del panel administrativo
 * muestre el embudo aunque no exista una herramienta de analítica externa.
 */
@Entity('funnel_events')
@Index('idx_funnel_event_type_created', ['eventType', 'createdAt'])
export class FunnelEvent {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'event_type', type: 'varchar', length: 20 })
  eventType: FunnelEventType;

  @Column({ name: 'session_id', type: 'varchar', length: 64, nullable: true })
  sessionId: string | null;

  @Column({ name: 'user_id', type: 'int', nullable: true })
  userId: number | null;

  @Column({ name: 'path', type: 'varchar', length: 300, nullable: true })
  path: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}