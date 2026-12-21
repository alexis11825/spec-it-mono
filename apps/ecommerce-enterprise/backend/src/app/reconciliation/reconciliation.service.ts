import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { ReconciliationDifference } from './reconciliation-difference.entity';
import { ReconciliationRun } from './reconciliation-run.entity';
import { ReconciliationParserService } from './reconciliation-parser.service';
import {
  CATEGORIAS_CONCILIACION,
  CategoriaConciliacion,
  DiferenciaConciliacion,
  EstadoEnzona,
  ExcelEnzona,
  FilaEnzona,
  METODOS_ENZONA,
  SEVERIDAD_POR_CATEGORIA,
  TotalesConciliacion,
} from './reconciliation.types';

/** Tolerancia al comparar montos en CUP (evita falsos positivos por centavos). */
const TOLERANCIA_MONTO = 0.01;

/** Margen de un día al filtrar pagos por el periodo del Excel. */
const UN_DIA_MS = 24 * 60 * 60 * 1000;

/** Estados locales que implican dinero cobrado. */
const ESTADOS_COBRADOS = new Set(['completed', 'refunded']);

/** Pago local normalizado, tal como se lee de la tabla `payments`. */
interface PagoLocal {
  id: number;
  orderId: number;
  userId: number | null;
  /** Importe bruto cobrado (pg lo devuelve como string: se normaliza al leer). */
  amount: number;
  currency: string;
  method: string;
  status: string;
  enzonaTransactionId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

/** Vía por la que se enlazó una fila del Excel con un pago local. */
type MotivoCoincidencia =
  | 'descripcion'
  | 'noOperacion'
  | 'noOperacionComercio'
  | 'montoFecha';

/** Resultado de buscar el pago local de una fila de pago de EnZona. */
interface CoincidenciaPago {
  pago: PagoLocal;
  motivo: MotivoCoincidencia;
}

/** Redondea a centavos para no arrastrar errores de coma flotante. */
function redondear(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/**
 * Servicio de conciliación entre el reporte mensual de EnZona y los pagos
 * locales.
 *
 * Flujo:
 *  1. El controller recibe el `.xlsx` y llama a `conciliar`.
 *  2. Se parsea el Excel (`ReconciliationParserService`).
 *  3. Se leen los pagos locales del periodo (±1 día).
 *  4. Se cruzan ambos lados y se clasifican las diferencias.
 *  5. Se persiste la corrida y sus diferencias en una transacción.
 *
 * Es de **solo lectura** sobre `payments` y `orders`: nunca los modifica.
 * La corrección la hace el admin desde Órdenes.
 *
 * Universo local: pagos con `method IN ('enzona', 'enzona_qr', 'transfermovil')`.
 */
@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);

  constructor(
    @InjectRepository(ReconciliationRun)
    private readonly runRepository: Repository<ReconciliationRun>,
    @InjectRepository(ReconciliationDifference)
    private readonly differenceRepository: Repository<ReconciliationDifference>,
    private readonly parserService: ReconciliationParserService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Ejecuta una conciliación completa y la persiste.
   *
   * @throws ConflictException si ese mismo archivo ya se procesó (mismo SHA-256).
   */
  async conciliar(
    buffer: Buffer,
    nombreArchivo: string,
    ejecutadoPor: number | null,
  ): Promise<TotalesConciliacion> {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('El archivo está vacío.');
    }

    const archivoHash = crypto.createHash('sha256').update(buffer).digest('hex');
    const existente = await this.runRepository.findOne({ where: { archivoHash } });
    if (existente) {
      throw new ConflictException(
        `Este archivo ya fue procesado en la corrida #${existente.id}`,
      );
    }

    const excel = await this.parserService.parsear(buffer, nombreArchivo);
    const pagosLocales = await this.obtenerPagosLocales(
      excel.resumen.fechaInicio,
      excel.resumen.fechaFin,
    );
    const diferencias = this.clasificar(excel.filas, pagosLocales);
    const totales = this.construirTotales(excel, pagosLocales, diferencias);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const run = this.runRepository.create({
        archivoNombre: nombreArchivo,
        archivoHash,
        fechaDesde: excel.resumen.fechaInicio,
        fechaHasta: excel.resumen.fechaFin,
        comercio: excel.resumen.comercio,
        enzonaOperaciones: excel.resumen.operaciones || excel.filas.length,
        enzonaMontoTotal: excel.resumen.montoTotal || totales.enzonaMontoPagos,
        enzonaTotalDevuelto: excel.resumen.totalDevuelto || totales.enzonaMontoDevoluciones,
        enzonaTotalComisiones: excel.resumen.totalComisiones || totales.enzonaComisiones,
        localPagos: totales.localPagos,
        localMonto: totales.localMonto,
        localReembolsos: totales.localReembolsos,
        localMontoReembolsado: totales.localMontoReembolsado,
        totalDiferencias: totales.totalDiferencias,
        totalesPorCategoria: totales.porCategoria,
        ejecutadoPor,
      });
      const runGuardado = await queryRunner.manager.save(run);

      const entidades = diferencias.map((diferencia) =>
        ReconciliationDifference.desde(diferencia, runGuardado.id),
      );
      if (entidades.length > 0) {
        await queryRunner.manager.save(entidades);
      }

      await queryRunner.commitTransaction();

      this.logger.log(
        `Conciliación #${runGuardado.id} completada: ${totales.totalDiferencias} diferencias ` +
          `(${excel.filas.length} filas de EnZona, ${pagosLocales.length} pagos locales)`,
      );

      return totales;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /** Corridas anteriores, de la más reciente a la más antigua. */
  listarCorridas(): Promise<ReconciliationRun[]> {
    return this.runRepository.find({ order: { id: 'DESC' }, take: 100 });
  }

  /** Corrida con sus diferencias ordenadas de la más reciente a la más antigua. */
  async obtenerCorrida(id: number): Promise<ReconciliationRun> {
    const run = await this.runRepository.findOne({
      where: { id },
      relations: ['diferencias'],
    });
    if (!run) {
      throw new NotFoundException(`No existe la corrida #${id}`);
    }
    run.diferencias = (run.diferencias ?? []).sort((a, b) => b.id - a.id);
    return run;
  }

  /**
   * Cruza las filas del Excel contra los pagos locales y devuelve las
   * diferencias a reportar. Una fila que cuadra perfectamente no genera nada.
   *
   * Reglas:
   *  - `Devolución Total` → se enlaza por `No. de Operación` (o el del
   *    comercio) con `payments.enzona_transaction_id`; si no hay pago local se
   *    reporta `SIN_REGISTRO_EN_VENTAS`, y si el pago no está `refunded` se
   *    reporta `DEVOLUCION_NO_REFLEJADA`.
   *  - `Pago a Comercio*` → cascada Descripción (`Orden No216`) →
   *    `No. de Operación` → `No. Operación del comercio` → monto+fecha. Sin
   *    coincidencia: `SIN_REGISTRO_EN_VENTAS`. Con coincidencia se comprueba
   *    estado (`ESTADO_CONFLICTIVO`) e importe (`DIFERENCIA_IMPORTE`).
   *  - Pagos locales sin fila de EnZona → `SIN_REGISTRO_EN_ENZONA` (o
   *    `DEVOLUCION_NO_ENCONTRADA` si están reembolsados).
   *
   * Público para poder probar la clasificación sin base de datos.
   */
  clasificar(filas: FilaEnzona[], pagos: PagoLocal[]): DiferenciaConciliacion[] {
    const diferencias: DiferenciaConciliacion[] = [];
    const vinculados = new Set<number>();

    for (const fila of filas) {
      const esDevolucion = fila.tipoNormalizado === 'devolucion';

      if (esDevolucion) {
        const pago = this.buscarPagoDeDevolucion(fila, pagos);
        if (!pago) {
          diferencias.push(
            this.construirDiferencia('SIN_REGISTRO_EN_VENTAS', fila, null, 'devolucionSinPagoLocal'),
          );
          continue;
        }

        vinculados.add(pago.id);
        if (pago.status !== 'refunded') {
          diferencias.push(
            this.construirDiferencia(
              'DEVOLUCION_NO_REFLEJADA',
              fila,
              pago,
              'enzonaDevolvioPagoNoReembolsado',
            ),
          );
        }
        continue;
      }

      const coincidencia = this.buscarPagoDePago(fila, pagos, vinculados);
      if (!coincidencia) {
        diferencias.push(
          this.construirDiferencia('SIN_REGISTRO_EN_VENTAS', fila, null, 'pagoEnzonaSinPagoLocal'),
        );
        continue;
      }

      vinculados.add(coincidencia.pago.id);
      const categoria = this.evaluarCoincidencia(fila, coincidencia.pago);
      if (categoria) {
        diferencias.push(
          this.construirDiferencia(categoria, fila, coincidencia.pago, coincidencia.motivo),
        );
      }
    }

    for (const pago of pagos) {
      if (vinculados.has(pago.id)) continue;

      const esReembolso = pago.status === 'refunded';
      diferencias.push(
        this.construirDiferencia(
          esReembolso ? 'DEVOLUCION_NO_ENCONTRADA' : 'SIN_REGISTRO_EN_ENZONA',
          null,
          pago,
          esReembolso ? 'reembolsoSinFilaEnzona' : 'pagoLocalSinFilaEnzona',
        ),
      );
    }

    return diferencias;
  }

  // ── Búsqueda de coincidencias ───────────────────────────────────────

  /** Cascada de enlace para una fila de pago de EnZona. */
  private buscarPagoDePago(
    fila: FilaEnzona,
    pagos: PagoLocal[],
    vinculados: Set<number>,
  ): CoincidenciaPago | null {
    const disponibles = pagos.filter((pago) => !vinculados.has(pago.id));

    // 1) Descripción `Orden No216` → orderId
    if (fila.orderId !== null) {
      const porOrden = disponibles.filter((pago) => pago.orderId === fila.orderId);
      const pago = this.preferirPagoPrincipal(porOrden);
      if (pago) return { pago, motivo: 'descripcion' };
    }

    // 2) No. de Operación → enzona_transaction_id
    const noOperacion = fila.noOperacion?.trim();
    if (noOperacion) {
      const pago = disponibles.find((p) => p.enzonaTransactionId === noOperacion);
      if (pago) return { pago, motivo: 'noOperacion' };
    }

    // 3) No. de Operación del comercio → merchant_op_id guardado en metadata
    const noOperacionComercio = fila.noOperacionComercio?.trim();
    if (noOperacionComercio) {
      const pago = disponibles.find((p) => this.merchantOpId(p) === noOperacionComercio);
      if (pago) return { pago, motivo: 'noOperacionComercio' };
    }

    // 4) Fallback: monto ± tolerancia y fecha ±1 día (solo informativo)
    if (fila.fecha) {
      const pago = disponibles.find((p) => this.coincideMontoYFecha(p, fila));
      if (pago) return { pago, motivo: 'montoFecha' };
    }

    return null;
  }

  /**
   * Las devoluciones no traen descripción: se enlazan por el número de
   * operación original (`payments.enzona_transaction_id`).
   */
  private buscarPagoDeDevolucion(fila: FilaEnzona, pagos: PagoLocal[]): PagoLocal | null {
    const claves = [fila.noOperacion, fila.noOperacionComercio]
      .map((clave) => clave?.trim())
      .filter((clave): clave is string => !!clave);

    for (const clave of claves) {
      const pago = pagos.find((p) => p.enzonaTransactionId === clave);
      if (pago) return pago;
    }

    for (const clave of claves) {
      const pago = pagos.find((p) => this.merchantOpId(p) === clave);
      if (pago) return pago;
    }

    return null;
  }

  /** Si una orden tiene varios intentos de pago, se prefiere el cobrado. */
  private preferirPagoPrincipal(pagos: PagoLocal[]): PagoLocal | null {
    if (pagos.length === 0) return null;
    return (
      pagos.find((pago) => pago.status === 'completed') ??
      pagos.find((pago) => pago.status === 'refunded') ??
      pagos[0]
    );
  }

  private coincideMontoYFecha(pago: PagoLocal, fila: FilaEnzona): boolean {
    if (!fila.fecha) return false;
    if (Math.abs(pago.amount - fila.monto) > TOLERANCIA_MONTO) return false;
    const diferenciaDias = Math.abs(pago.createdAt.getTime() - fila.fecha.getTime()) / UN_DIA_MS;
    return diferenciaDias <= 1;
  }

  /** `merchant_op_id` enviado a EnZona (guardado en `payments.metadata`). */
  private merchantOpId(pago: PagoLocal): string | null {
    const metadata = pago.metadata;
    if (!metadata) return null;

    const payloadEnviado = metadata['enzonaPayloadSent'];
    if (payloadEnviado && typeof payloadEnviado === 'object') {
      const merchantOpId = (payloadEnviado as Record<string, unknown>)['merchant_op_id'];
      if (merchantOpId !== null && merchantOpId !== undefined) return String(merchantOpId);
    }

    const merchantOpId = metadata['merchant_op_id'];
    return merchantOpId !== null && merchantOpId !== undefined ? String(merchantOpId) : null;
  }

  // ── Evaluación de una coincidencia ──────────────────────────────────

  /** Categoría a reportar para una fila que sí encontró su pago local. */
  private evaluarCoincidencia(
    fila: FilaEnzona,
    pago: PagoLocal,
  ): CategoriaConciliacion | null {
    if (this.esEstadoConflictivo(fila.estadoNormalizado, pago.status)) {
      return 'ESTADO_CONFLICTIVO';
    }

    const diferencia = Math.abs(redondear(fila.monto - pago.amount));
    if (diferencia > TOLERANCIA_MONTO) {
      return 'DIFERENCIA_IMPORTE';
    }

    return null;
  }

  /**
   * Un pago `refunded` sigue siendo compatible con `Aceptada`: el cobro
   * original se aceptó y luego se devolvió.
   */
  private esEstadoConflictivo(estadoEnzona: EstadoEnzona, estadoLocal: string): boolean {
    const cobrado = ESTADOS_COBRADOS.has(estadoLocal);

    switch (estadoEnzona) {
      case 'aceptada':
        return !cobrado;
      case 'fallida':
        return cobrado;
      default:
        return false;
    }
  }

  /** Construye una diferencia con ambos lados del cruce y su contexto. */
  private construirDiferencia(
    categoria: CategoriaConciliacion,
    fila: FilaEnzona | null,
    pago: PagoLocal | null,
    motivo: string,
  ): DiferenciaConciliacion {
    const diferencia = fila && pago ? redondear(fila.monto - pago.amount) : null;

    return {
      categoria,
      severidad: SEVERIDAD_POR_CATEGORIA[categoria],
      orderId: pago?.orderId ?? fila?.orderId ?? null,
      paymentId: pago?.id ?? null,
      montoEnzona: fila?.monto ?? null,
      montoLocal: pago?.amount ?? null,
      diferencia,
      estadoEnzona: fila?.estado ?? null,
      estadoLocal: pago?.status ?? null,
      tipoEnzona: fila?.tipo ?? null,
      noOperacion: fila?.noOperacion ?? pago?.enzonaTransactionId ?? null,
      noOperacionComercio: fila?.noOperacionComercio ?? (pago ? this.merchantOpId(pago) : null),
      descripcion: fila?.descripcion ?? null,
      fechaEnzona: fila?.fecha ?? null,
      usuario: fila?.usuario ?? null,
      comision: fila?.comision ?? null,
      detalle: {
        motivo,
        filaExcel: fila?.fila ?? null,
        ...(pago ? { pagoCreadoEn: pago.createdAt.toISOString() } : {}),
      },
    };
  }

  // ── Datos locales y totales ─────────────────────────────────────────

  /**
   * Pagos locales del periodo (±1 día por zona horaria) con métodos de EnZona.
   *
   * Se consulta con SQL directo porque `payments` pertenece al servicio de
   * pagos y el gateway no registra la entidad `Payment` en su conexión. Es una
   * lectura: el módulo nunca escribe en esta tabla.
   */
  private async obtenerPagosLocales(
    fechaDesde: Date | null,
    fechaHasta: Date | null,
  ): Promise<PagoLocal[]> {
    const parametros: unknown[] = [METODOS_ENZONA];
    let filtroFechas = '';

    if (fechaDesde) {
      parametros.push(new Date(fechaDesde.getTime() - UN_DIA_MS));
      filtroFechas += ` AND created_at >= $${parametros.length}`;
    }
    if (fechaHasta) {
      parametros.push(new Date(fechaHasta.getTime() + UN_DIA_MS));
      filtroFechas += ` AND created_at <= $${parametros.length}`;
    }

    if (!fechaDesde && !fechaHasta) {
      this.logger.warn(
        'El Excel no trae periodo: se conciliará contra todos los pagos de EnZona registrados.',
      );
    }

    const filas: Array<Record<string, any>> = await this.dataSource.query(
      `SELECT id,
              order_id              AS "orderId",
              user_id               AS "userId",
              amount,
              currency,
              method,
              status,
              enzona_transaction_id AS "enzonaTransactionId",
              metadata,
              created_at            AS "createdAt"
         FROM payments
        WHERE method = ANY($1)${filtroFechas}
        ORDER BY created_at`,
      parametros,
    );

    return filas.map((fila) => ({
      id: Number(fila.id),
      orderId: Number(fila.orderId),
      userId: fila.userId === null || fila.userId === undefined ? null : Number(fila.userId),
      amount: Number(fila.amount),
      currency: String(fila.currency ?? 'CUP'),
      method: String(fila.method ?? ''),
      status: String(fila.status ?? ''),
      enzonaTransactionId: fila.enzonaTransactionId ?? null,
      metadata: (fila.metadata as Record<string, unknown> | null) ?? null,
      createdAt: new Date(fila.createdAt),
    }));
  }

  /** Totales de la corrida a partir del Excel, los pagos y las diferencias. */
  private construirTotales(
    excel: ExcelEnzona,
    pagos: PagoLocal[],
    diferencias: DiferenciaConciliacion[],
  ): TotalesConciliacion {
    const filasPago = excel.filas.filter((fila) => fila.tipoNormalizado === 'pago');
    const filasDevolucion = excel.filas.filter((fila) => fila.tipoNormalizado === 'devolucion');

    const cobrados = pagos.filter((pago) => ESTADOS_COBRADOS.has(pago.status));
    const reembolsados = pagos.filter((pago) => pago.status === 'refunded');

    const porCategoria = {} as Record<CategoriaConciliacion, number>;
    for (const categoria of CATEGORIAS_CONCILIACION) {
      porCategoria[categoria] = 0;
    }
    for (const diferencia of diferencias) {
      porCategoria[diferencia.categoria] = (porCategoria[diferencia.categoria] ?? 0) + 1;
    }

    return {
      enzonaPagos: filasPago.length,
      enzonaDevoluciones: filasDevolucion.length,
      enzonaMontoPagos: redondear(filasPago.reduce((suma, fila) => suma + fila.monto, 0)),
      enzonaMontoDevoluciones: redondear(
        filasDevolucion.reduce((suma, fila) => suma + fila.monto, 0),
      ),
      enzonaComisiones: redondear(excel.filas.reduce((suma, fila) => suma + fila.comision, 0)),
      localPagos: pagos.length,
      localMonto: redondear(cobrados.reduce((suma, pago) => suma + pago.amount, 0)),
      localReembolsos: reembolsados.length,
      localMontoReembolsado: redondear(
        reembolsados.reduce((suma, pago) => suma + pago.amount, 0),
      ),
      porCategoria,
      totalDiferencias: diferencias.length,
    };
  }
}
