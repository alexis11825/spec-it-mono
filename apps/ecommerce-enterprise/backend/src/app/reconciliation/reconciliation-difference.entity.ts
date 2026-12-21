import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { CategoriaConciliacion, DiferenciaConciliacion } from './reconciliation.types';
import { ReconciliationRun } from './reconciliation-run.entity';

/**
 * Una diferencia concreta encontrada por una corrida de conciliación.
 *
 * Guarda ambos lados del cruce (EnZona y local) para que el admin pueda
 * analizarla sin volver a subir el Excel, y para exportarla a `.xlsx`.
 */
@Entity('reconciliation_differences')
@Index('idx_reconciliation_differences_run_id', ['runId'])
@Index('idx_reconciliation_differences_categoria', ['categoria'])
export class ReconciliationDifference {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'run_id', type: 'int' })
  runId: number;

  @Column({ type: 'varchar', length: 40 })
  categoria: CategoriaConciliacion;

  @Column({ type: 'varchar', length: 10, default: 'media' })
  severidad: 'alta' | 'media' | 'baja';

  @Column({ name: 'order_id', type: 'int', nullable: true })
  orderId: number | null;

  @Column({ name: 'payment_id', type: 'int', nullable: true })
  paymentId: number | null;

  @Column({ name: 'monto_enzona', type: 'decimal', precision: 12, scale: 2, nullable: true })
  montoEnzona: number | null;

  @Column({ name: 'monto_local', type: 'decimal', precision: 12, scale: 2, nullable: true })
  montoLocal: number | null;

  /** `montoEnzona − montoLocal`. Negativo: EnZona cobró menos. */
  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  diferencia: number | null;

  /** Estado reportado por EnZona (crudo, p. ej. "Aceptada"). */
  @Column({ name: 'estado_enzona', type: 'varchar', length: 30, nullable: true })
  estadoEnzona: string | null;

  /** Estado local del pago (`completed`, `failed`...). */
  @Column({ name: 'estado_local', type: 'varchar', length: 30, nullable: true })
  estadoLocal: string | null;

  /** Tipo de operación reportado por EnZona (crudo). */
  @Column({ name: 'tipo_enzona', type: 'varchar', length: 60, nullable: true })
  tipoEnzona: string | null;

  @Column({ name: 'no_operacion', type: 'varchar', length: 60, nullable: true })
  noOperacion: string | null;

  @Column({ name: 'no_operacion_comercio', type: 'varchar', length: 60, nullable: true })
  noOperacionComercio: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  descripcion: string | null;

  @Column({ name: 'fecha_enzona', type: 'timestamptz', nullable: true })
  fechaEnzona: Date | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  usuario: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  comision: number | null;

  /** Contexto adicional (fila del Excel, coincidencias, motivo...). */
  @Column({ type: 'jsonb', nullable: true })
  detalle: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => ReconciliationRun, (run) => run.diferencias, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'run_id' })
  run: ReconciliationRun;

  /**
   * Convierte una diferencia en memoria a la forma persistida.
   *
   * Devuelve una instancia real de la entidad (no un literal con cast):
   * `manager.save()` sin target explícito la necesita para localizar el
   * metadato de la clase.
   */
  static desde(diferencia: DiferenciaConciliacion, runId: number): ReconciliationDifference {
    return Object.assign(new ReconciliationDifference(), {
      runId,
      categoria: diferencia.categoria,
      severidad: diferencia.severidad,
      orderId: diferencia.orderId,
      paymentId: diferencia.paymentId,
      montoEnzona: diferencia.montoEnzona,
      montoLocal: diferencia.montoLocal,
      diferencia: diferencia.diferencia,
      estadoEnzona: diferencia.estadoEnzona,
      estadoLocal: diferencia.estadoLocal,
      tipoEnzona: diferencia.tipoEnzona,
      noOperacion: diferencia.noOperacion,
      noOperacionComercio: diferencia.noOperacionComercio,
      descripcion: diferencia.descripcion,
      fechaEnzona: diferencia.fechaEnzona,
      usuario: diferencia.usuario,
      comision: diferencia.comision,
      detalle: diferencia.detalle,
    });
  }
}
