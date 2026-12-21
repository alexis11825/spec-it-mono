/**
 * Tipos y constantes compartidos del módulo de conciliación EnZona.
 *
 * La conciliación es de solo lectura: cruza las transacciones del Excel mensual
 * de EnZona contra los pagos locales y reporta diferencias. Nunca escribe en
 * `payments` ni en `orders`.
 */

/** Categorías de diferencia que puede reportar una corrida. */
export type CategoriaConciliacion =
  | 'SIN_REGISTRO_EN_ENZONA'
  | 'SIN_REGISTRO_EN_VENTAS'
  | 'DIFERENCIA_IMPORTE'
  | 'ESTADO_CONFLICTIVO'
  | 'DEVOLUCION_NO_REFLEJADA'
  | 'DEVOLUCION_NO_ENCONTRADA';

/** Orden en que se muestran las categorías en la UI y en el export. */
export const CATEGORIAS_CONCILIACION: CategoriaConciliacion[] = [
  'SIN_REGISTRO_EN_ENZONA',
  'SIN_REGISTRO_EN_VENTAS',
  'DIFERENCIA_IMPORTE',
  'ESTADO_CONFLICTIVO',
  'DEVOLUCION_NO_REFLEJADA',
  'DEVOLUCION_NO_ENCONTRADA',
];

/** Prioridad de resolución cuando una fila puede reportar dos categorías. */
export const SEVERIDAD_POR_CATEGORIA: Record<CategoriaConciliacion, 'alta' | 'media' | 'baja'> = {
  SIN_REGISTRO_EN_ENZONA: 'alta',
  SIN_REGISTRO_EN_VENTAS: 'alta',
  ESTADO_CONFLICTIVO: 'alta',
  DEVOLUCION_NO_REFLEJADA: 'alta',
  DIFERENCIA_IMPORTE: 'media',
  DEVOLUCION_NO_ENCONTRADA: 'baja',
};

/** Métodos de pago locales que se concilian contra los reportes de EnZona. */
export const METODOS_ENZONA = ['enzona', 'enzona_qr', 'transfermovil'];

/** Estado de una transacción según EnZona, normalizado. */
export type EstadoEnzona = 'aceptada' | 'fallida' | 'pendiente' | 'desconocido';

/** Tipo de operación según EnZona, normalizado. */
export type TipoEnzona = 'pago' | 'devolucion' | 'desconocido';

/** Fila de transacción ya normalizada del Excel de EnZona. */
export interface FilaEnzona {
  /** Fila original en la hoja (1-based), para trazabilidad. */
  fila: number;
  usuario: string | null;
  monto: number;
  comision: number;
  /** Texto tal como viene en el Excel (p. ej. "Aceptada"). */
  estado: string | null;
  estadoNormalizado: EstadoEnzona;
  noOperacion: string | null;
  noOperacionComercio: string | null;
  /** Texto tal como viene en el Excel (p. ej. "Pago a Comercio por QR"). */
  tipo: string | null;
  tipoNormalizado: TipoEnzona;
  descripcion: string | null;
  fecha: Date | null;
  /** `orderId` extraído de la descripción (`Orden No216`). */
  orderId: number | null;
}

/** Resumen del bloque superior del Excel (totales y filtros del periodo). */
export interface ResumenEnzona {
  comercio: string | null;
  fechaInicio: Date | null;
  fechaFin: Date | null;
  operaciones: number;
  montoTotal: number;
  totalDevuelto: number;
  totalComisiones: number;
  gananciaNeta: number | null;
}

/** Excel de EnZona ya interpretado. */
export interface ExcelEnzona {
  resumen: ResumenEnzona;
  filas: FilaEnzona[];
}

/** Diferencia en memoria antes de persistirla. */
export interface DiferenciaConciliacion {
  categoria: CategoriaConciliacion;
  severidad: 'alta' | 'media' | 'baja';
  orderId: number | null;
  paymentId: number | null;
  montoEnzona: number | null;
  montoLocal: number | null;
  diferencia: number | null;
  estadoEnzona: string | null;
  estadoLocal: string | null;
  tipoEnzona: string | null;
  noOperacion: string | null;
  noOperacionComercio: string | null;
  descripcion: string | null;
  fechaEnzona: Date | null;
  usuario: string | null;
  comision: number | null;
  detalle: Record<string, unknown> | null;
}

/** Totales de una corrida, listos para responder al panel. */
export interface TotalesConciliacion {
  /** Filas del Excel clasificadas como pagos a comercio. */
  enzonaPagos: number;
  enzonaDevoluciones: number;
  enzonaMontoPagos: number;
  enzonaMontoDevoluciones: number;
  enzonaComisiones: number;
  /** Pagos locales EnZona dentro del periodo. */
  localPagos: number;
  localMonto: number;
  localReembolsos: number;
  localMontoReembolsado: number;
  porCategoria: Record<CategoriaConciliacion, number>;
  totalDiferencias: number;
}
