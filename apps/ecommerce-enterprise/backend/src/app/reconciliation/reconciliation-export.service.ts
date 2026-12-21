import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as ExcelJS from 'exceljs';
import { ReconciliationRun } from './reconciliation-run.entity';
import {
  CATEGORIAS_CONCILIACION,
  CategoriaConciliacion,
} from './reconciliation.types';

/** Título legible de cada categoría para la UI y las hojas del Excel. */
const TITULOS_CATEGORIA: Record<CategoriaConciliacion, string> = {
  SIN_REGISTRO_EN_ENZONA: 'Pagados localmente, no reportados por EnZona',
  SIN_REGISTRO_EN_VENTAS: 'Reportados por EnZona, sin orden local',
  DIFERENCIA_IMPORTE: 'Diferencia de importe',
  ESTADO_CONFLICTIVO: 'Estado conflictivo',
  DEVOLUCION_NO_REFLEJADA: 'Devolución no reflejada',
  DEVOLUCION_NO_ENCONTRADA: 'Devolución sin pago original',
};

/** Columnas comunes de cada hoja de detalle. */
const COLUMNAS_DETALLE: Array<{ header: string; key: string; width: number }> = [
  { header: 'Severidad', key: 'severidad', width: 12 },
  { header: 'Orden local', key: 'ordenLocal', width: 12 },
  { header: 'Usuario', key: 'usuario', width: 25 },
  { header: 'Monto EnZona', key: 'montoEnzona', width: 14 },
  { header: 'Monto local', key: 'montoLocal', width: 14 },
  { header: 'Diferencia', key: 'diferencia', width: 14 },
  { header: 'Estado EnZona', key: 'estadoEnzona', width: 15 },
  { header: 'Estado local', key: 'estadoLocal', width: 15 },
  { header: 'Tipo EnZona', key: 'tipoEnzona', width: 24 },
  { header: 'No. de Operación', key: 'noOperacion', width: 16 },
  { header: 'No. Op. comercio', key: 'noOperacionComercio', width: 18 },
  { header: 'Descripción', key: 'descripcion', width: 40 },
  { header: 'Fecha EnZona', key: 'fechaEnzona', width: 20 },
  { header: 'Comisión', key: 'comision', width: 12 },
];

/**
 * Genera el `.xlsx` de una corrida: hoja `Resumen` con los totales de ambos
 * lados y el conteo por categoría, más una hoja por categoría con el detalle
 * de cada diferencia persistida.
 */
@Injectable()
export class ReconciliationExportService {
  private readonly logger = new Logger(ReconciliationExportService.name);

  constructor(
    @InjectRepository(ReconciliationRun)
    private readonly runRepository: Repository<ReconciliationRun>,
  ) {}

  async generarExcel(runId: number): Promise<Buffer> {
    const run = await this.runRepository.findOne({
      where: { id: runId },
      relations: ['diferencias'],
    });
    if (!run) {
      throw new NotFoundException(`No existe la corrida #${runId}`);
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Ecommerce Enterprise';
    workbook.created = new Date();

    this.agregarHojaResumen(workbook, run);
    for (const categoria of CATEGORIAS_CONCILIACION) {
      this.agregarHojaCategoria(workbook, categoria, run.diferencias ?? []);
    }

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    this.logger.log(`Excel generado para la corrida #${runId} (${buffer.length} bytes)`);
    return buffer;
  }

  private agregarHojaResumen(workbook: ExcelJS.Workbook, run: ReconciliationRun): void {
    const hoja = workbook.addWorksheet('Resumen');
    hoja.columns = [
      { header: 'Concepto', key: 'concepto', width: 45 },
      { header: 'EnZona (Excel)', key: 'enzona', width: 20 },
      { header: 'Local (pagos)', key: 'local', width: 20 },
    ];

    const fila = (concepto: string, enzona: string | number, local: string | number): void => {
      hoja.addRow({ concepto, enzona, local });
    };

    fila('Comercio', run.comercio ?? '—', '—');
    fila('Periodo', this.formatoRango(run.fechaDesde, run.fechaHasta), '—');
    fila('Archivo', run.archivoNombre, '—');
    fila('Ejecutado el', new Date(run.createdAt).toLocaleString('es-CU'), '—');
    fila('Total de operaciones', run.enzonaOperaciones, run.localPagos);
    fila('Monto total', run.enzonaMontoTotal, run.localMonto);
    fila('Total devuelto', run.enzonaTotalDevuelto, run.localMontoReembolsado);
    fila('Total comisiones', run.enzonaTotalComisiones, '—');
    fila('Diferencias encontradas', run.totalDiferencias, '—');

    const totales = (run.totalesPorCategoria ?? {}) as Record<string, number>;
    hoja.addRow({ concepto: '', enzona: '', local: '' });
    fila('Diferencias por categoría', run.totalDiferencias, '—');
    for (const categoria of CATEGORIAS_CONCILIACION) {
      hoja.addRow({
        concepto: `  ${TITULOS_CATEGORIA[categoria]}`,
        enzona: totales[categoria] ?? 0,
        local: '',
      });
    }

    const cabecera = hoja.getRow(1);
    cabecera.font = { bold: true };
    cabecera.alignment = { vertical: 'middle' };
  }

  private agregarHojaCategoria(
    workbook: ExcelJS.Workbook,
    categoria: CategoriaConciliacion,
    diferencias: ReconciliationRun['diferencias'],
  ): void {
    const hoja = workbook.addWorksheet(TITULOS_CATEGORIA[categoria].slice(0, 31));
    hoja.columns = COLUMNAS_DETALLE;
    hoja.getRow(1).font = { bold: true };

    const filas = (diferencias ?? [])
      .filter((d) => d.categoria === categoria)
      .sort((a, b) => {
        const fa = a.fechaEnzona?.getTime() ?? 0;
        const fb = b.fechaEnzona?.getTime() ?? 0;
        return fb - fa; // la más reciente primero
      });

    for (const d of filas) {
      hoja.addRow({
        severidad: d.severidad,
        ordenLocal: d.orderId ?? '—',
        usuario: d.usuario ?? '—',
        montoEnzona: d.montoEnzona ?? 0,
        montoLocal: d.montoLocal ?? 0,
        diferencia: d.diferencia ?? 0,
        estadoEnzona: d.estadoEnzona ?? '—',
        estadoLocal: d.estadoLocal ?? '—',
        tipoEnzona: d.tipoEnzona ?? '—',
        noOperacion: d.noOperacion ?? '—',
        noOperacionComercio: d.noOperacionComercio ?? '—',
        descripcion: d.descripcion ?? '—',
        fechaEnzona: d.fechaEnzona ? new Date(d.fechaEnzona).toLocaleString('es-CU') : '—',
        comision: d.comision ?? 0,
      });
    }
  }

  private formatoRango(desde: Date | null, hasta: Date | null): string {
    if (!desde && !hasta) return '—';
    const f = (d: Date | null): string => (d ? d.toISOString().slice(0, 10) : '…');
    return `${f(desde)} → ${f(hasta)}`;
  }
}