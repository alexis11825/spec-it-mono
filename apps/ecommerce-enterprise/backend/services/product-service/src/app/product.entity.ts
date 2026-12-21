import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  VersionColumn,
  Index,
} from 'typeorm';

@Entity('products')
@Index('idx_products_categoria', ['categoria'])
export class Product {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'odoo_id', type: 'int', nullable: true, unique: true })
  odooId: number | null;

  @Column({ type: 'varchar', name: 'codigo', length: 64, nullable: true })
  codigo: string | null;

  @Column({ length: 200 })
  nombre: string;

  @Column({ type: 'text' })
  descripcion: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  precio: number;

  /**
   * Coste unitario del producto (Odoo `standard_price`). Se usa solo para
   * calcular margen en el panel de Análisis; `select: false` evita exponerlo
   * en el catálogo público y en la caché Redis de ProductService.
   */
  @Column({
    name: 'cost_price',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
    select: false,
  })
  costo: number;

  @Column({ length: 3, default: 'CUP' })
  currency: string;

  @Column({ default: 0 })
  stock: number;

  @Column({ type: 'text', nullable: true })
  imagen: string | null;

  @Column({ type: 'jsonb', nullable: true })
  especificaciones: Record<string, string> | null;

  @Column({ type: 'simple-array', nullable: true })
  imagenes: string[] | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  categoria: string | null;

  /**
   * Proveedor principal en Odoo (`product.supplierinfo`): el de menor precio.
   * El nombre se guarda para que la analítica agrupe sin consultar Odoo.
   */
  @Column({ name: 'supplier_id', type: 'int', nullable: true })
  supplierId: number | null;

  @Column({ name: 'supplier_name', type: 'varchar', length: 200, nullable: true })
  supplierName: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  etiqueta: string | null;

  @Column({ name: 'calificacion', type: 'decimal', precision: 3, scale: 2, nullable: true, default: null })
  calificacion: number | null;

  @Column({ default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @VersionColumn({ name: 'version', default: 1 })
  version: number;
}
