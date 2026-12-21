import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * Tipos de documento (papeles) adjuntos a una orden.
 *
 * Cubren el flujo físico de envío/entrega: lista de empaque, factura,
 * manifiesto firmado con el transportista y comprobante de entrega firmado
 * por el cliente.
 */
export type TipoDocumentoOrden =
  | 'lista_empaque'
  | 'factura'
  | 'manifiesto'
  | 'comprobante_entrega'
  | 'otro';

export const TIPOS_DOCUMENTO_ORDEN: readonly TipoDocumentoOrden[] = [
  'lista_empaque',
  'factura',
  'manifiesto',
  'comprobante_entrega',
  'otro',
];

/**
 * Documento (PDF/imagen) asociado a una orden. El archivo físico se guarda
 * en disco bajo el directorio de uploads; `ruta` es la ruta relativa a ese
 * directorio (p. ej. "123/a1b2c3.pdf").
 */
@Entity('order_documents')
@Index('idx_order_documents_order', ['orderId'])
export class OrderDocument {
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id: string;

  @Column({ name: 'order_id', type: 'int' })
  orderId: number;

  @Column({ name: 'tipo', type: 'varchar', length: 30 })
  tipo: TipoDocumentoOrden;

  /** Nombre original del archivo subido (para mostrar y al descargar). */
  @Column({ name: 'nombre', type: 'varchar', length: 255 })
  nombre: string;

  @Column({ name: 'ruta', type: 'varchar', length: 500 })
  ruta: string;

  @Column({ name: 'mime', type: 'varchar', length: 100 })
  mime: string;

  @Column({ name: 'tamanio', type: 'int' })
  tamanio: number;

  /** ID del usuario (admin) que subió el documento. */
  @Column({ name: 'subido_por', type: 'int', nullable: true })
  subidoPor: number | null;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;
}
