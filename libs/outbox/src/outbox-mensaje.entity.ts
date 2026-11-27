import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('outbox_mensaje')
export class OutboxMensajeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  canal: string;

  @Column('text')
  payload: string;

  @Column({ default: false })
  publicado: boolean;

  @Column({ default: false })
  deadLettered: boolean;

  @Column({ default: 0 })
  intentos: number;

  @Column({ nullable: true, type: 'varchar' })
  ultimoError?: string | null;

  @CreateDateColumn()
  creadoEn: Date;

  @Column({ nullable: true, type: 'timestamptz' })
  publicadoEn?: Date;

  @Column({ nullable: true, type: 'timestamptz' })
  deadLetteredEn?: Date | null;
}
