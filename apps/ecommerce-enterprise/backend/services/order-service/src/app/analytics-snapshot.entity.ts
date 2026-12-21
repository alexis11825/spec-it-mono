import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

/**
 * "Foto" de los KPIs del panel de Análisis en un instante dado, para poder
 * comparar el estado actual contra una referencia guardada por el usuario.
 */
@Entity('analytics_snapshots')
export class AnalyticsSnapshot {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 120, nullable: true })
  etiqueta: string | null;

  /** Ventana del período capturado, en días. */
  @Column({ type: 'int' })
  dias: number;

  @Column({ type: 'date' })
  desde: string;

  @Column({ type: 'date' })
  hasta: string;

  /** KPIs compactos del momento de la captura. */
  @Column({ type: 'jsonb', default: {} })
  kpis: Record<string, unknown>;

  @Column({ name: 'creadoPor', length: 120, nullable: true })
  creadoPor: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
