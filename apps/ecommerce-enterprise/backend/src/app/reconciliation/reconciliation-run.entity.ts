import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ReconciliationDifference } from './reconciliation-difference.entity';

/**
 * Una corrida de conciliación: un Excel de EnZona procesado contra los pagos
 * locales. Guarda el archivo, el periodo y los totales para poder revisar
 * corridas anteriores sin volver a subir el fichero.
 *
 * Es de solo lectura respecto a `payments` y `orders`: solo registra el cruce.
 */
@Entity('reconciliation_runs')
@Index('idx_reconciliation_runs_created_at', ['createdAt'])
export class ReconciliationRun {
  @PrimaryGeneratedColumn()
  id: number;

  /** Nombre original del archivo subido. */
  @Column({ name: 'archivo_nombre', type: 'varchar', length: 255 })
  archivoNombre: string;

  /** SHA-256 del archivo, para detectar subidas repetidas. */
  @Column({ name: 'archivo_hash', type: 'varchar', length: 64 })
  archivoHash: string;

  /** Primer día cubierto por el Excel (resumen o primera transacción). */
  @Column({ name: 'fecha_desde', type: 'timestamptz', nullable: true })
  fechaDesde: Date | null;

  /** Último día cubierto por el Excel. */
  @Column({ name: 'fecha_hasta', type: 'timestamptz', nullable: true })
  fechaHasta: Date | null;

  /** Nombre del comercio reportado por EnZona (p. ej. "PC-ISLASOFT"). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  comercio: string | null;

  // ── Totales reportados por EnZona ───────────────────────────────────

  @Column({ name: 'enzona_operaciones', type: 'int', default: 0 })
  enzonaOperaciones: number;

  @Column({ name: 'enzona_monto_total', type: 'decimal', precision: 12, scale: 2, default: 0 })
  enzonaMontoTotal: number;

  @Column({ name: 'enzona_total_devuelto', type: 'decimal', precision: 12, scale: 2, default: 0 })
  enzonaTotalDevuelto: number;

  @Column({ name: 'enzona_total_comisiones', type: 'decimal', precision: 12, scale: 2, default: 0 })
  enzonaTotalComisiones: number;

  // ── Totales locales (payments del periodo) ──────────────────────────

  @Column({ name: 'local_pagos', type: 'int', default: 0 })
  localPagos: number;

  @Column({ name: 'local_monto', type: 'decimal', precision: 12, scale: 2, default: 0 })
  localMonto: number;

  @Column({ name: 'local_reembolsos', type: 'int', default: 0 })
  localReembolsos: number;

  @Column({ name: 'local_monto_reembolsado', type: 'decimal', precision: 12, scale: 2, default: 0 })
  localMontoReembolsado: number;

  // ── Resultado del cruce ─────────────────────────────────────────────

  @Column({ name: 'total_diferencias', type: 'int', default: 0 })
  totalDiferencias: number;

  /** Conteo de diferencias por categoría (`{ "SIN_REGISTRO_EN_ENZONA": 3, ... }`). */
  @Column({ name: 'totales_por_categoria', type: 'jsonb', default: {} })
  totalesPorCategoria: Record<string, number>;

  /** Usuario del panel que ejecutó la conciliación. */
  @Column({ name: 'ejecutado_por', type: 'int', nullable: true })
  ejecutadoPor: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @OneToMany(() => ReconciliationDifference, (diferencia) => diferencia.run)
  diferencias: ReconciliationDifference[];
}
