import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Zona de envío con sus tarifas (M6).
 *
 * Una zona agrupa provincias que comparten las mismas condiciones de envío:
 * tarifa fija, envío gratis a partir de un monto y, opcionalmente, un recargo
 * por peso. Los `metodosEnvio` habilitados limitan qué opciones puede elegir
 * el cliente en el checkout para esa zona.
 */
@Entity('shipping_zones')
export class ShippingZone {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  nombre: string;

  /** Provincias cubiertas por la zona. */
  @Column({ type: 'simple-array', default: [] })
  provincias: string[];

  /** Tarifa base de la zona, en la moneda base (CUP). */
  @Column({ name: 'tarifa_fija', type: 'decimal', precision: 12, scale: 2, default: 0 })
  tarifaFija: number;

  /** Monto de compra a partir del cual el envío es gratis. `null` = nunca gratis. */
  @Column({ name: 'envio_gratis_desde', type: 'decimal', precision: 12, scale: 2, nullable: true })
  envioGratisDesde: number | null;

  /** Recargo por kilogramo. `null` = la zona no tarifa por peso. */
  @Column({ name: 'tarifa_por_kg', type: 'decimal', precision: 12, scale: 2, nullable: true })
  tarifaPorKg: number | null;

  /** Métodos de envío disponibles en la zona (domicilio, punto de recogida…). */
  @Column({ name: 'metodos_envio', type: 'simple-array', default: [] })
  metodosEnvio: string[];

  @Column({ default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
