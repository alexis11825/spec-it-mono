import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('dlq_mensaje')
@Index('idx_dlq_tipo_origen', ['tipo', 'origen'])
export class DlqMensaje {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 50 })
  tipo: string;

  @Column({ length: 100 })
  origen: string;

  @Column({ type: 'int', name: 'order_id', nullable: true })
  orderId: number | null;

  @Column({ type: 'int', name: 'product_id', nullable: true })
  productId: number | null;

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, unknown> | null;

  @Column({ type: 'text' })
  error: string;

  @Column({ name: 'intentos', default: 0 })
  intentos: number;

  @Column({ length: 20, default: 'pendiente' })
  estado: 'pendiente' | 'resuelto' | 'ignorado';

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
