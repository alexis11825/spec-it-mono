import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  VersionColumn,
  Index,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  nombre: string;

  @Column({ length: 100, nullable: true })
  apellido: string;

  @Column({ length: 30, nullable: true })
  telefono: string;

  @Column({ length: 500, nullable: true })
  avatar: string;

  @Column({ type: 'jsonb', nullable: true, name: 'direcciones' })
  direcciones: Record<string, any>[] | null;

  @Column({ length: 10, nullable: true, name: 'moneda_preferida' })
  monedaPreferida: string;

  @Column({ length: 10, nullable: true, name: 'idioma_preferido' })
  idiomaPreferido: string;

  @Column({ name: 'notificaciones_email', default: true })
  notificacionesEmail: boolean;

  @Column({ name: 'notificaciones_ordenes', default: true })
  notificacionesOrdenes: boolean;

  @Column({ length: 255, unique: true })
  email: string;

  @Column({ name: 'password_hash', length: 255 })
  passwordHash: string;

  @Column({ name: 'refresh_token_hash', type: 'text', nullable: true })
  refreshTokenHash: string | null;

  @Column({ default: true })
  activo: boolean;

  @Column({ name: 'email_verificado', default: false })
  emailVerificado: boolean;

  @Column({ type: 'varchar', name: 'activation_token', length: 255, nullable: true, unique: true })
  activationToken: string | null;

  @Column({ type: 'timestamptz', name: 'activation_token_expires_at', nullable: true })
  activationTokenExpiresAt: Date | null;

  @Column({ type: 'varchar', name: 'reset_token', length: 255, nullable: true, unique: true })
  resetToken: string | null;

  @Column({ type: 'timestamptz', name: 'reset_token_expires_at', nullable: true })
  resetTokenExpiresAt: Date | null;

  @Column({ name: 'rol', length: 20, default: 'usuario' })
  rol: string;

  @Column({ name: 'mfa_enabled', default: false })
  mfaEnabled: boolean;

  @Column({ type: 'varchar', name: 'totp_secret', length: 255, nullable: true })
  totpSecret: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @VersionColumn({ name: 'version', default: 1 })
  version: number;

  @Column({ type: 'varchar', length: 30, nullable: true, name: 'segmento' })
  segmento: string | null; // Nueva: segmentos de cliente (new, vip, active, inactive, etc.)

  @Column({ type: 'text', nullable: true, name: 'notas' })
  notas: string | null; // Nueva: notas personales del cliente
}
