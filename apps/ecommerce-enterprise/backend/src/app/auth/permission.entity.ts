import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Unique, ManyToOne, JoinColumn, ManyToMany, JoinTable } from 'typeorm';

/**
 * Permisos granulares por módulo y acción.
 * Ejemplos:
 * - module: 'productos', action: 'ver'     → 'productos:ver'
 * - module: 'pedidos', action: 'crear'    → 'pedidos:crear'
 * - module: 'usuarios', action: 'eliminar' → 'usuarios:eliminar'
 */
@Unique(['module', 'action'])
@Entity('permissions')
export class PermissionEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 50 })
  module: string; // 'productos', 'pedidos', 'usuarios', 'configuracion', etc.

  @Column({ length: 50 })
  action: string; // 'ver', 'crear', 'editar', 'eliminar', 'exportar'

  // type explícito: con `string | null` el metadata emitido es Object y TypeORM no lo infiere
  @Column({ type: 'varchar', length: 200, nullable: true })
  description: string | null;

  @Column({ default: false })
  isSystem: boolean; // permisos del sistema que no se pueden eliminar

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  /**
   * Genera la clave única del permiso (ej: 'productos:ver')
   */
  get key(): string {
    return `${this.module}:${this.action}`;
  }
}

/**
 * Roles predefinidos del panel administrativo.
 * Cada rol tiene una lista de permisos asignados.
 */
@Entity('roles')
export class RoleEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 50, unique: true })
  name: string; // 'administrador_total', 'gestor_tienda', 'editor_contenido', 'solo_lectura'

  @Column({ length: 100 })
  displayName: string; // 'Administrador Total', 'Gestor de Tienda', etc.

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ default: false })
  isSystem: boolean; // roles del sistema que no se pueden eliminar

  @ManyToMany(() => PermissionEntity)
  @JoinTable({
    name: 'role_permissions',
    joinColumn: { name: 'role_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'permission_id', referencedColumnName: 'id' },
  })
  permissions: PermissionEntity[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}