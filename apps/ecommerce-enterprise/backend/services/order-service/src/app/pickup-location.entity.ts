import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('pickup_locations')
export class PickupLocation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 150 })
  nombre: string;

  @Column({ length: 250 })
  direccion: string;

  @Column({ length: 100 })
  municipio: string;

  @Column({ length: 100 })
  provincia: string;

  @Column({ default: true })
  activo: boolean;

  @Column({ type: 'varchar', name: 'horario', length: 150, nullable: true })
  horario: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  telefono: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
