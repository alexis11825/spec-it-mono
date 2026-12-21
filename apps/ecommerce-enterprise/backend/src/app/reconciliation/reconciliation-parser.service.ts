import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  EstadoEnzona,
  ExcelEnzona,
  FilaEnzona,
  ResumenEnzona,
  TipoEnzona,
} from './reconciliation.types';

/** Columnas que buscamos en la fila de encabezado. */
type Campo =
  | 'usuario'
  | 'monto'
  | 'comision'
  | 'estado'
  | 'noOperacion'
  | 'noOperacionComercio'
  | 'tipo'
  | 'descripcion'
  | 'fecha';

/**
 * Sinónimos de encabezado en español, sin acentos ni mayúsculas.
 * El parser tolera variaciones del reporte de EnZona; si no reconoce al menos
 * `COLUMNAS_MINIMAS` columnas, rechaza el archivo con un mensaje claro.
 */
const COLUMNAS: Array<{ campo: Campo; sinonimos: string[] }> = [
  { campo: 'usuario', sinonimos: ['usuario', 'cliente', 'nombre'] },
  { campo: 'monto', sinonimos: ['monto', 'importe', 'monto total'] },
  { campo: 'comision', sinonimos: ['comision', 'comisiones', 'comision total'] },
  { campo: 'estado', sinonimos: ['estado', 'estado de la operacion'] },
  {
    campo: 'noOperacion',
    sinonimos: [
      'no. de operacion',
      'no de operacion',
      'no operacion',
      'no. operacion',
      'numero de operacion',
      'n. de operacion',
      'operacion',
    ],
  },
  {
    campo: 'noOperacionComercio',
    sinonimos: [
      'no. de operacion del comercio',
      'no de operacion del comercio',
      'no. operacion del comercio',
      'operacion del comercio',
      'no. de operacion comercio',
      'consecutivo',
      'consecutivo de operacion',
      'merchant op',
      'merchant op id',
    ],
  },
  { campo: 'tipo', sinonimos: ['tipo', 'tipo de operacion', 'tipo operacion', 'clase de operacion'] },
  { campo: 'descripcion', sinonimos: ['descripcion', 'detalle', 'concepto', 'detalle de la operacion'] },
  { campo: 'fecha', sinonimos: ['fecha', 'fecha y hora', 'fecha/hora', 'fecha hora', 'fecha de la operacion'] },
];

/** Mínimo de columnas reconocidas en el encabezado para aceptar el archivo. */
const COLUMNAS_MINIMAS = 5;

/** Límites defensivos: el Excel mensual nunca se acerca a estos valores. */
const MAX_FILAS = 10_000;
const MAX_FILAS_ESCANEO = 60;
const MAX_COLUMNAS = 20;

/**
 * Etiquetas del bloque de resumen (filas por encima del encabezado).
 * `tipo` define qué se espera al lado o debajo de la etiqueta.
 */
const ETIQUETAS_RESUMEN: Array<{
  clave: keyof ResumenEnzona | 'perdidas';
  etiquetas: string[];
  tipo: 'num' | 'txt' | 'fecha';
}> = [
  { clave: 'comercio', etiquetas: ['comercio virtual', 'comercio'], tipo: 'txt' },
  { clave: 'fechaInicio', etiquetas: ['fecha de inicio', 'fecha inicio'], tipo: 'fecha' },
  { clave: 'fechaFin', etiquetas: ['fecha de fin', 'fecha fin'], tipo: 'fecha' },
  { clave: 'operaciones', etiquetas: ['total de operaciones'], tipo: 'num' },
  { clave: 'gananciaNeta', etiquetas: ['ganancia neta'], tipo: 'num' },
  { clave: 'totalDevuelto', etiquetas: ['total devuelto'], tipo: 'num' },
  { clave: 'totalComisiones', etiquetas: ['total en comisiones'], tipo: 'num' },
  { clave: 'montoTotal', etiquetas: ['monto total'], tipo: 'num' },
  { clave: 'perdidas', etiquetas: ['perdidas totales'], tipo: 'num' },
];

// ── Helpers de normalización ─────────────────────────────────────────

/** Minúsculas, sin acentos y con los espacios colapsados. */
function normalizar(texto: unknown): string {
  if (texto === null || texto === undefined) return '';
  return String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // regex correcto para acentos
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Texto legible de una celda de cualquier tipo que maneja exceljs. */
function textoCelda(celda: ExcelJS.Cell): string | null {
  const valor = celda?.value;
  if (valor === null || valor === undefined) return null;

  if (typeof valor === 'string') return valor.trim() || null;
  if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor);
  if (valor instanceof Date) return valor.toISOString();

  if (typeof valor === 'object') {
    const obj = valor as Record<string, any>;
    if (Array.isArray(obj.richText)) {
      const texto = obj.richText.map((parte) => parte?.text ?? '').join('');
      return texto.trim() || null;
    }
    if (typeof obj.hyperlink === 'string')
      return String(obj.text ?? obj.hyperlink).trim() || null;
    if (obj.result !== undefined && obj.result !== null) return String(obj.result);
    if (typeof obj.error === 'string') return null;
    if (typeof obj.text === 'string') return obj.text.trim() || null;
  }
  return null;
}

/** Valor numérico de una celda, tolerando formatos `1.234,56` y `1,234.56`. */
function numeroCelda(celda: ExcelJS.Cell): number | null {
  const valor = celda?.value;
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (valor instanceof Date || valor === null || valor === undefined) return null;

  const texto = textoCelda(celda);
  if (!texto) return null;

  let limpio = texto.replace(/[^\d.,-]/g, '');
  if (!limpio || !/\d/.test(limpio)) return null;

  if (limpio.includes(',') && limpio.includes('.')) {
    // Gana el último separador: es el decimal.
    limpio =
      limpio.lastIndexOf(',') > limpio.lastIndexOf('.')
        ? limpio.replace(/\./g, '').replace(',', '.')
        : limpio.replace(/,/g, '');
  } else if (limpio.includes(',')) {
    // `1,23` es decimal; `1,234,567` son miles.
    limpio = /^\d+,\d{1,2}$/.test(limpio) ? limpio.replace(',', '.') : limpio.replace(/,/g, '');
  }

  const numero = Number(limpio);
  return Number.isFinite(numero) ? numero : null;
}

/** Fechas del reporte: `30-11-2026 08:14:46`, `2026-11-23`, o celda Date. */
function fechaCelda(celda: ExcelJS.Cell): Date | null {
  const valor = celda?.value;
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) return valor;

  const texto = textoCelda(celda);
  if (!texto) return null;

  const soloFecha = texto.replace('T', ' ').trim();
  const conHora = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(soloFecha);
  if (conHora) {
    const [, dia, mes, anio, hora = '0', minuto = '0', segundo = '0'] = conHora;
    return new Date(
      Number(anio),
      Number(mes) - 1,
      Number(dia),
      Number(hora),
      Number(minuto),
      Number(segundo),
    );
  }

  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(soloFecha);
  if (iso) {
    const [, anio, mes, dia, hora = '0', minuto = '0', segundo = '0'] = iso;
    return new Date(
      Number(anio),
      Number(mes) - 1,
      Number(dia),
      Number(hora),
      Number(minuto),
      Number(segundo),
    );
  }
  return null;
}

function normalizarEstado(texto: string | null): EstadoEnzona {
  const t = normalizar(texto);
  if (!t) return 'desconocido';
  if (t.includes('acept') || t.includes('aprob')) return 'aceptada';
  if (t.includes('fall') || t.includes('rechaz') || t.includes('anulad') || t.includes('cancelad')) {
    return 'fallida';
  }
  if (t.includes('pend') || t.includes('en curso') || t.includes('procesand')) return 'pendiente';
  return 'desconocido';
}

function normalizarTipo(texto: string | null): TipoEnzona {
  const t = normalizar(texto);
  if (!t) return 'desconocido';
  if (t.includes('devol') || t.includes('revers')) return 'devolucion';
  if (t.includes('pago') || t.includes('cobro')) return 'pago';
  return 'desconocido';
}

/**
 * Extrae el `orderId` de descripciones como `Orden No216` o `Orden 216`.
 * El checkout envía `Orden No${id}` (checkout.component.ts), que es como
 * aparece en la columna `Descripción` del Excel.
 */
function extraerOrderId(descripcion: string | null): number | null {
  const t = normalizar(descripcion);
  if (!t) return null;
  const coincidencia = /orden\s*(?:n[o°º.]*)?\s*(\d{1,9})/.exec(t);
  if (coincidencia) return Number(coincidencia[1]);
  const soloNumero = /^#?\s*(\d{1,9})$/.exec(t);
  return soloNumero ? Number(soloNumero[1]) : null;
}

// ── Servicio ─────────────────────────────────────────────────────────

/**
 * Lee el `.xlsx` que envía EnZona y lo convierte en filas normalizadas.
 *
 * El archivo no es una tabla plana: empieza con un bloque de resumen (totales
 * y filtros del periodo), luego una fila en blanco y después la tabla real.
 * Por eso primero se localiza la fila de encabezado y después se leen las filas
 * de datos, en vez de asumir posiciones fijas.
 */
@Injectable()
export class ReconciliationParserService {
  private readonly logger = new Logger(ReconciliationParserService.name);

  async parsear(buffer: Buffer, nombreArchivo: string): Promise<ExcelEnzona> {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer as any);
    } catch (err: any) {
      this.logger.warn(`No se pudo leer el archivo "${nombreArchivo}": ${err?.message}`);
      throw new BadRequestException(
        'El archivo no se pudo leer como Excel (.xlsx). Verifique que no esté dañado.',
      );
    }

    const hoja = workbook.worksheets[0];
    if (!hoja) {
      throw new BadRequestException('El Excel no tiene hojas de cálculo.');
    }

    const encabezado = this.localizarEncabezado(hoja);
    const filas = this.leerFilas(hoja, encabezado.fila);
    if (filas.length === 0) {
      throw new BadRequestException(
        `El Excel no contiene transacciones (encabezado en la fila ${encabezado.fila}).`,
      );
    }

    const resumen = this.leerResumen(hoja, encabezado.fila);
    if (!resumen.fechaInicio && !resumen.fechaFin) {
      const fechas = filas.map((f) => f.fecha).filter((f): f is Date => !!f);
      if (fechas.length > 0) {
        resumen.fechaInicio = fechas.reduce((a, b) => (a < b ? a : b));
        resumen.fechaFin = fechas.reduce((a, b) => (a > b ? a : b));
      }
    }

    this.logger.log(
      `Excel parseado (${nombreArchivo}): ${filas.length} transacciones, ` +
        `encabezado en fila ${encabezado.fila}, periodo ` +
        `${resumen.fechaInicio?.toISOString().slice(0, 10) ?? '—'} → ${resumen.fechaFin?.toISOString().slice(0, 10) ?? '—'}`,
    );

    return { resumen, filas };
  }

  /**
   * Busca la fila de encabezado entre las primeras `MAX_FILAS_ESCANEO` filas.
   * Se elige la primera que reconozca al menos `COLUMNAS_MINIMAS` columnas,
   * de modo que el bloque de resumen (que repite `Estado`, `Tipo` y
   * `No. de Operación del comercio` como etiquetitas) no confunda al parser.
   */
  private localizarEncabezado(hoja: ExcelJS.Worksheet): { fila: number; columnas: Map<Campo, number> } {
    const ultimaFila = Math.min(hoja.rowCount, MAX_FILAS_ESCANEO);
    let mejor: { fila: number; columnas: Map<Campo, number> } = { fila: -1, columnas: new Map() };

    for (let fila = 1; fila <= ultimaFila; fila++) {
      const textos = this.textosDeFila(hoja, fila);
      const columnas = this.mapearColumnas(textos);
      if (columnas.size > mejor.columnas.size) mejor = { fila, columnas };
      if (columnas.size >= COLUMNAS_MINIMAS && columnas.has('monto') && columnas.has('noOperacion')) {
        return { fila, columnas };
      }
    }

    throw new BadRequestException(
      'No se encontró la fila de encabezados del reporte de EnZona. Se esperaban columnas ' +
      'como Monto, Comisión, Estado, No. de Operación, Tipo, Descripción y Fecha.',
    );
  }

  /** Asigna cada columna de texto a su campo, primero por igualdad exacta y luego por contenido. */
  private mapearColumnas(textos: Array<string | null>): Map<Campo, number> {
    const asignado = new Map<Campo, number>();

    // 1) Igualdad exacta (la forma usual del reporte).
    textos.forEach((texto, indice) => {
      const normalizado = normalizar(texto);
      if (!normalizado) return;
      for (const { campo, sinonimos } of COLUMNAS) {
        if (asignado.has(campo)) continue;
        if (sinonimos.includes(normalizado)) {
          asignado.set(campo, indice + 1);
          return;
        }
      }
    });

    // 2) Contenido, eligiendo el sinónimo más largo para no pisar otros campos.
    textos.forEach((texto, indice) => {
      const columna = indice + 1;
      if ([...asignado.values()].includes(columna)) return;
      const normalizado = normalizar(texto);
      if (normalizado.length < 5) return;

      let mejorCampo: Campo | null = null;
      let mejorLongitud = 0;
      for (const { campo, sinonimos } of COLUMNAS) {
        if (asignado.has(campo)) continue;
        for (const sinonimo of sinonimos) {
          if (sinonimo.length >= 5 && normalizado.includes(sinonimo) && sinonimo.length > mejorLongitud) {
            mejorCampo = campo;
            mejorLongitud = sinonimo.length;
          }
        }
      }
      if (mejorCampo) asignado.set(mejorCampo, columna);
    });

    return asignado;
  }

  private leerFilas(hoja: ExcelJS.Worksheet, filaEncabezado: number): FilaEnzona[] {
    const columnas = this.mapearColumnas(this.textosDeFila(hoja, filaEncabezado));
    const ultimaFila = Math.min(hoja.rowCount, filaEncabezado + MAX_FILAS);
    const filas: FilaEnzona[] = [];

    for (let fila = filaEncabezado + 1; fila <= ultimaFila; fila++) {
      const obtener = (campo: Campo): string | null => {
        const columna = columnas.get(campo);
        return columna ? textoCelda(hoja.getRow(fila).getCell(columna)) : null;
      };
      const celda = (campo: Campo): ExcelJS.Cell | null => {
        const columna = columnas.get(campo);
        return columna ? hoja.getRow(fila).getCell(columna) : null;
      };

      const montoCelda = celda('monto');
      const monto = montoCelda ? numeroCelda(montoCelda) : null;
      const noOperacion = obtener('noOperacion');

      if (monto === null && !noOperacion) continue; // fila en blanco o fuera de la tabla
      if (monto === null) continue;

      const comisionCelda = celda('comision');
      const fechaCeldaCol = celda('fecha');
      const descripcion = obtener('descripcion');
      const tipo = obtener('tipo');

      filas.push({
        fila,
        usuario: obtener('usuario'),
        monto,
        comision: comisionCelda ? (numeroCelda(comisionCelda) ?? 0) : 0,
        estado: obtener('estado'),
        estadoNormalizado: normalizarEstado(obtener('estado')),
        noOperacion: noOperacion?.trim() || null,
        noOperacionComercio: obtener('noOperacionComercio')?.trim() || null,
        tipo,
        tipoNormalizado: normalizarTipo(tipo),
        descripcion,
        fecha: fechaCeldaCol ? fechaCelda(fechaCeldaCol) : null,
        orderId: extraerOrderId(descripcion),
      });
    }

    return filas;
  }

  /** Lee el bloque de resumen situado por encima del encabezado. */
  private leerResumen(hoja: ExcelJS.Worksheet, filaEncabezado: number): ResumenEnzona {
    const resumen: ResumenEnzona = {
      comercio: null,
      fechaInicio: null,
      fechaFin: null,
      operaciones: 0,
      montoTotal: 0,
      totalDevuelto: 0,
      totalComisiones: 0,
      gananciaNeta: null,
    };

    const ultimaFila = Math.min(filaEncabezado, MAX_FILAS_ESCANEO);
    const ultimaColumna = Math.min(hoja.columnCount, MAX_COLUMNAS);

    for (let fila = 1; fila < ultimaFila; fila++) {
      for (let columna = 1; columna <= ultimaColumna; columna++) {
        const celda = hoja.getRow(fila).getCell(columna);
        const etiqueta = normalizar(textoCelda(celda));
        if (!etiqueta) continue;

        for (const { clave, etiquetas, tipo } of ETIQUETAS_RESUMEN) {
          if (!etiquetas.some((e) => etiqueta === e || etiqueta.startsWith(e))) continue;
          // El valor suele estar a la derecha; en las fechas, debajo.
          const candidatas = [
            hoja.getRow(fila).getCell(columna + 1),
            hoja.getRow(fila + 1).getCell(columna),
          ];
          this.asignarResumen(resumen, clave, tipo, candidatas);
        }
      }
    }

    return resumen;
  }

  private asignarResumen(
    resumen: ResumenEnzona,
    clave: keyof ResumenEnzona | 'perdidas',
    tipo: 'num' | 'txt' | 'fecha',
    celdas: ExcelJS.Cell[],
  ): void {
    for (const celda of celdas) {
      if (tipo === 'fecha') {
        const fecha = fechaCelda(celda);
        if (fecha) {
          if (clave === 'fechaInicio' && !resumen.fechaInicio) resumen.fechaInicio = fecha;
          if (clave === 'fechaFin' && !resumen.fechaFin) resumen.fechaFin = fecha;
        }
        continue;
      }

      if (tipo === 'txt') {
        const texto = textoCelda(celda);
        if (texto && normalizar(texto) !== '' && clave === 'comercio' && !resumen.comercio) {
          // El nombre real del comercio vive en la celda de al lado del valor numérico.
          if (!/^\d+[.,]?\d*$/.test(texto)) resumen.comercio = texto;
        }
        continue;
      }

      const numero = numeroCelda(celda);
      if (numero === null) continue;
      if (clave === 'operaciones' && resumen.operaciones === 0) resumen.operaciones = numero;
      if (clave === 'montoTotal' && resumen.montoTotal === 0) resumen.montoTotal = numero;
      if (clave === 'totalDevuelto' && resumen.totalDevuelto === 0) resumen.totalDevuelto = numero;
      if (clave === 'totalComisiones' && resumen.totalComisiones === 0) resumen.totalComisiones = numero;
      if (clave === 'gananciaNeta' && resumen.gananciaNeta === null) resumen.gananciaNeta = numero;
    }
  }

  private textosDeFila(hoja: ExcelJS.Worksheet, fila: number): Array<string | null> {
    const ultimaColumna = Math.min(Math.max(hoja.columnCount, COLUMNAS.length), MAX_COLUMNAS);
    const textos: Array<string | null> = [];
    const registro = hoja.getRow(fila);
    for (let columna = 1; columna <= ultimaColumna; columna++) {
      textos.push(textoCelda(registro.getCell(columna)));
    }
    return textos;
  }
}