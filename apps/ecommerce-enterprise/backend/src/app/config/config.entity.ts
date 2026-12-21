import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, VersionColumn } from 'typeorm';

/**
 * Configuración global de la tienda (única fila por tienda).
 * Contiene datos de la tienda (nombre, logo), configuración de impuestos
 * y costos de envío por provincia, y el estado de activación de métodos de pago.
 */
@Entity('configuracion_tienda')
export class ConfiguracionTienda {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  logoUrl: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  emailContacto: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  telefonoContacto: string | null;

  @Column({ type: 'text', nullable: true })
  direccionContacto: string | null;

  @Column({ type: 'varchar', length: 3, default: 'CUP' })
  monedaPredeterminada: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  impuestoDefault: number; // IVA por defecto (%)

  @Column({ type: 'simple-array', default: [] })
  provinciasConImpuesto: string[]; // provincias con impuesto personalizado

  @Column({ type: 'json', default: {} })
  costosEnvioPorProvincia: Record<string, number>; // costo de envío por provincia

  @Column({ type: 'simple-array', default: [] })
  metodosPagoActivos: string[]; // IDs o nombres de métodos de pago activados

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @VersionColumn({ name: 'version', default: 1 })
  version: number;
}