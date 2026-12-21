import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Localidad (pueblo) con tarifa propia de envío.
 *
 * Segundo nivel más fino que la zona: dentro de un municipio, cada pueblo
 * puede tener su tarifa fija. Es un modelo autónomo (sin FK a zona): guarda
 * solo lo propio (provincia, municipio, nombre y tarifa). Los métodos de
 * envío y el umbral de envío gratis se heredan de la zona que cubre la
 * provincia; si no la hay, la localidad aplica su tarifa sin más condiciones.
 *
 * `cotizar` la resuelve ANTES que la zona cuando coincide provincia +
 * municipio, y solo sobrescribe la `tarifa_fija`: sin coincidencia, la
 * provincia se resuelve por `shipping_zones` exactamente como antes.
 */
@Entity('shipping_localidades')
export class ShippingLocalidad {
  @PrimaryGeneratedColumn()
  id: number;

  /** Provincia de la localidad (p. ej. 'Isla de la Juventud'). */
  @Column({ length: 100 })
  provincia: string;

  /** Municipio al que pertenece el pueblo. */
  @Column({ length: 100 })
  municipio: string;

  /** Nombre del pueblo (p. ej. 'Nueva Gerona'); el cliente lo elige en el checkout. */
  @Column({ length: 100 })
  nombre: string;

  /** Tarifa fija de la localidad, en la moneda base (CUP). */
  @Column({ name: 'tarifa_fija', type: 'decimal', precision: 12, scale: 2 })
  tarifaFija: number;

  @Column({ default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
