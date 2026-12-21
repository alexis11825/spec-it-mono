import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('evento_auditoria')
@Index('idx_auditoria_accion', ['accion'])
@Index('idx_auditoria_usuario', ['usuarioId'])
@Index('idx_auditoria_timestamp', ['timestamp'])
export class EventoAuditoriaEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id: string;

  @Column({ type: 'timestamp' })
  timestamp: Date;

  @Column({ type: 'varchar', length: 64 })
  accion: string;

  @Column({ type: 'varchar', length: 128 })
  recurso: string;

  @Column({ name: 'usuario_id', type: 'int', nullable: true })
  usuarioId: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip: string | null;

  @Column({ type: 'jsonb', nullable: true })
  detalles: Record<string, any> | null;

  @Column({ type: 'varchar', length: 16 })
  resultado: 'exito' | 'fallo';
}
