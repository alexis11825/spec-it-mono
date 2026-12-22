import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { AnalyticsSnapshot } from './analytics-snapshot.entity';

// ── Contratos de la API de análisis ──────────────────────────────

export interface PeriodoRango {
  desde: string;
  hasta: string;
}

export interface KpiComparativo {
  clave: string;
  actual: number;
  anterior: number;
  interanual: number | null;
  variacionPct: number | null;
  variacionYoYPct: number | null;
}

export interface PuntoSerieComparada {
  etiqueta: string;
  actual: number;
  anterior: number;
}

export interface PuntoSerieMensual {
  mes: string;
  actual: number;
  interanual: number;
}

export interface DesgloseComparado {
  clave: string;
  etiqueta: string;
  actual: number;
  anterior: number;
  pedidosActual: number;
  pedidosAnterior: number;
  unidadesActual?: number;
  unidadesAnterior?: number;
  variacionPct: number | null;
}

export interface MargenCategoria {
  categoria: string;
  ingresos: number;
  costo: number;
  margen: number;
  margenPct: number | null;
  unidades: number;
  coberturaCoste: number;
}

/** Etiqueta de las ventas cuyo producto no tiene proveedor sincronizado. */
const SIN_PROVEEDOR = 'Sin proveedor';

export interface ProveedorVentas {
  proveedor: string;
  productos: number;
  pedidos: number;
  unidades: number;
  ingresos: number;
  costo: number;
  margen: number;
  margenPct: number | null;
  coberturaCoste: number;
}

export interface AnalisisProveedores {
  proveedores: ProveedorVentas[];
  totales: {
    proveedores: number;
    ingresos: number;
    costo: number;
    margen: number;
    ingresosSinProveedor: number;
    unidadesSinProveedor: number;
  };
}

export interface CompraProveedor {
  proveedor: string;
  supplierId: number | null;
  moneda: string;
  compras: number;
  lineas: number;
  unidadesCompradas: number;
  productos: number;
  ultimaCompra: string | null;
  unidadesVendidas: number;
  coberturaVenta: number | null;
}

export interface AnalisisComprasProveedores {
  periodo: PeriodoRango;
  compras: CompraProveedor[];
  totales: {
    monedas: Array<{ moneda: string; total: number }>;
    lineas: number;
    proveedores: number;
    ultimaCompra: string | null;
  };
}

export interface AnalisisComparativas {
  periodo: { dias: number; actual: PeriodoRango; anterior: PeriodoRango; interanual: PeriodoRango };
  kpis: KpiComparativo[];
  serieDiaria: PuntoSerieComparada[];
  serieMensual: PuntoSerieMensual[];
  porLocalidad: DesgloseComparado[];
  porMetodoPago: DesgloseComparado[];
  porCategoria: DesgloseComparado[];
  porProducto: DesgloseComparado[];
  margenPorCategoria: MargenCategoria[];
}

export interface ClienteTop {
  userId: number;
  nombre: string | null;
  email: string | null;
  pedidos: number;
  totalGastado: number;
  ticketPromedio: number;
  ultimaCompra: string;
}

export interface ClienteRiesgo {
  userId: number;
  nombre: string | null;
  email: string | null;
  pedidos: number;
  totalGastado: number;
  ultimaCompra: string;
  diasSinComprar: number;
}

export interface CohorteMes {
  cohorte: string;
  clientes: number;
  retencion: number[];
}

export interface AnalisisClientes {
  totalClientes: number;
  nuevos: number;
  recurrentes: number;
  tasaRecompra: number;
  pedidosPorCliente: number;
  medianaDiasEntreCompras: number | null;
  nuevosPeriodo: number;
  nuevosPeriodoAnterior: number;
  cohortes: CohorteMes[];
  topClientes: ClienteTop[];
  enRiesgo: ClienteRiesgo[];
}

export interface CuponDetalle {
  code: string;
  usos: number;
  ingresos: number;
  descuento: number;
  descuentoMedioPct: number;
  ticketPromedio: number;
  tasaCancelacion: number;
}

export interface AnalisisCupones {
  pedidosConCupon: number;
  tasaUso: number;
  descuentoTotal: number;
  descuentoPromedio: number;
  ticketConCupon: number;
  ticketSinCupon: number;
  pedidosEnvioGratis: number;
  ingresoEnvioGratis: number;
  cupones: CuponDetalle[];
}

export interface PagoMetodo {
  metodo: string;
  pagos: number;
  completados: number;
  fallidos: number;
  pendientes: number;
  reembolsados: number;
  tasaExito: number;
  montoCompletado: number;
  montoReembolsado: number;
}

export interface AnalisisPagos {
  pagos: number;
  completados: number;
  fallidos: number;
  pendientes: number;
  reembolsados: number;
  tasaExito: number;
  montoCompletado: number;
  montoReembolsado: number;
  tiempoMedioConfirmacionMin: number | null;
  pendientesVerificacion: number;
  qrEstatico: { pendientes: number; asignados: number; ignorados: number; montoPendiente: number };
  porMetodo: PagoMetodo[];
}

export interface ProductoStock {
  productId: number;
  nombre: string;
  categoria: string | null;
  stockDisponible: number;
  stockReservado: number;
  stockMinimo: number;
  vendidos30d: number;
  coberturaDias: number | null;
  valorPrecio: number;
  valorCosto: number;
  margenPct: number | null;
  sinCoste: boolean;
  estado: 'agotado' | 'bajo' | 'ok';
}

export interface RotacionCategoria {
  categoria: string;
  unidadesVendidas: number;
  stock: number;
  rotacion: number | null;
  coberturaDias: number | null;
}

export interface AnalisisStock {
  skus: number;
  activos: number;
  agotados: number;
  stockBajo: number;
  unidadesDisponibles: number;
  unidadesReservadas: number;
  valorPrecio: number;
  valorCosto: number;
  coberturaCoste: number;
  sinVentas30d: number;
  sinVentas60d: number;
  sinVentas90d: number;
  coberturaDiasGlobal: number | null;
  productos: ProductoStock[];
  rotacionPorCategoria: RotacionCategoria[];
}

export interface AnalisisInsight {
  id: string;
  severidad: 'info' | 'warning' | 'critical';
  titulo: string;
  detalle: string;
  valor: number | null;
  variacionPct: number | null;
  enlace: string;
}

export interface SnapshotResumen {
  id: number;
  etiqueta: string | null;
  dias: number;
  desde: string;
  hasta: string;
  createdAt: Date;
  kpis: Record<string, unknown>;
}

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(AnalyticsSnapshot)
    private readonly snapshotRepo: Repository<AnalyticsSnapshot>,
  ) {}

  // ── Utilidades de período ──────────────────────────────────────

  private diasValidos(dias: number): number {
    const n = Math.floor(Number(dias)) || 30;
    return Math.min(Math.max(n, 1), 365);
  }

  /**
   * Rango [desde, hasta] de `dias` días terminando en hoy (o desplazado
   * `desplazamientoDias` hacia atrás, o `desplazamientoAnios` años atrás).
   */
  private rango(dias: number, desplazamientoDias = 0, desplazamientoAnios = 0): { desde: Date; hasta: Date } {
    const hasta = new Date();
    hasta.setHours(23, 59, 59, 999);
    hasta.setDate(hasta.getDate() - desplazamientoDias);
    hasta.setFullYear(hasta.getFullYear() - desplazamientoAnios);

    const desde = new Date(hasta);
    desde.setDate(desde.getDate() - (dias - 1));
    desde.setHours(0, 0, 0, 0);
    return { desde, hasta };
  }

  private iso(fecha: Date): string {
    return fecha.toISOString();
  }

  private isoDia(fecha: Date): string {
    // Día calendario local: rango() construye las ventanas con medianoche
    // local, así que formatear en UTC desplazaba la serie diaria un día fuera
    // de UTC y el día en curso quedaba fuera de sus etiquetas.
    const y = fecha.getFullYear();
    const m = String(fecha.getMonth() + 1).padStart(2, '0');
    const d = String(fecha.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private num(valor: unknown): number {
    return Number(valor ?? 0) || 0;
  }

  private redondear(valor: number, decimales = 2): number {
    const factor = 10 ** decimales;
    return Math.round(valor * factor) / factor;
  }

  private variacion(actual: number, base: number): number | null {
    if (!base) return null;
    return this.redondear(((actual - base) / base) * 100, 1);
  }

  private manager() {
    return this.itemRepo.manager;
  }

  // ── Comparativas ───────────────────────────────────────────────

  private async metricasVentana(desde: Date, hasta: Date) {
    const [fila] = await this.manager().query(
      `SELECT
         COALESCE(SUM(o.total) FILTER (WHERE o.status <> 'cancelled'), 0) AS ingresos,
         COUNT(*) FILTER (WHERE o.status <> 'cancelled') AS pedidos,
         AVG(o.total) FILTER (WHERE o.status IN ('paid','shipped','delivered','refunded')) AS ticket,
         COALESCE(SUM(o.discount_amount), 0) AS descuentos,
         COALESCE(SUM(o.shipping_cost), 0) AS envio,
         COUNT(*) FILTER (WHERE o.status = 'cancelled') AS cancelados,
         COUNT(*) AS total
       FROM orders o
       WHERE o.created_at >= $1 AND o.created_at <= $2`,
      [desde, hasta],
    );
    const [unidades] = await this.manager().query(
      `SELECT COALESCE(SUM(oi.quantity), 0) AS unidades
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
        WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status <> 'cancelled'`,
      [desde, hasta],
    );
    return {
      ingresos: this.num(fila?.ingresos),
      pedidos: this.num(fila?.pedidos),
      ticket: this.num(fila?.ticket),
      descuentos: this.num(fila?.descuentos),
      envio: this.num(fila?.envio),
      cancelados: this.num(fila?.cancelados),
      total: this.num(fila?.total),
      unidades: this.num(unidades?.unidades),
    };
  }

  private async serieDias(desde: Date, hasta: Date): Promise<Map<string, number>> {
    const filas = await this.manager().query(
      `SELECT DATE(o.created_at) AS dia, COALESCE(SUM(o.total), 0) AS ingresos
         FROM orders o
        WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status <> 'cancelled'
        GROUP BY dia`,
      [desde, hasta],
    );
    const mapa = new Map<string, number>();
    for (const f of filas) {
      const clave = f.dia instanceof Date ? this.isoDia(f.dia) : String(f.dia).slice(0, 10);
      mapa.set(clave, this.num(f.ingresos));
    }
    return mapa;
  }

  private async desglose(
    desde: Date,
    hasta: Date,
    expresion: string,
    desdeTabla: string,
  ): Promise<Array<{ clave: string; etiqueta: string; ingresos: number; pedidos: number; unidades: number }>> {
    const filas = await this.manager().query(
      `SELECT ${expresion} AS etiqueta,
              COALESCE(SUM(${desdeTabla === 'items' ? 'oi.price * oi.quantity' : 'o.total'}), 0) AS ingresos,
              COUNT(DISTINCT o.id) AS pedidos,
              COALESCE(SUM(${desdeTabla === 'items' ? 'oi.quantity' : '0::numeric'}), 0) AS unidades
         FROM orders o
         ${desdeTabla === 'items' ? 'INNER JOIN order_items oi ON oi.order_id = o.id' : ''}
         ${desdeTabla === 'items' ? 'LEFT JOIN products p ON p.id = oi.product_id' : ''}
        WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status <> 'cancelled'
        GROUP BY 1`,
      [desde, hasta],
    );
    return filas.map((f: any) => ({
      clave: String(f.etiqueta ?? '—'),
      etiqueta: String(f.etiqueta ?? '—'),
      ingresos: this.num(f.ingresos),
      pedidos: this.num(f.pedidos),
      unidades: this.num(f.unidades),
    }));
  }

  private combinar(
    actual: Array<{ clave: string; etiqueta: string; ingresos: number; pedidos: number; unidades: number }>,
    anterior: Array<{ clave: string; etiqueta: string; ingresos: number; pedidos: number; unidades: number }>,
    limite = 15,
  ): DesgloseComparado[] {
    const claveAnterior = new Map(anterior.map((f) => [f.clave, f]));
    return actual
      .map((f) => {
        const prev = claveAnterior.get(f.clave);
        return {
          clave: f.clave,
          etiqueta: f.etiqueta,
          actual: this.num(f.ingresos),
          anterior: this.num(prev?.ingresos),
          pedidosActual: this.num(f.pedidos),
          pedidosAnterior: this.num(prev?.pedidos),
          unidadesActual: this.num(f.unidades),
          unidadesAnterior: this.num(prev?.unidades),
          variacionPct: this.variacion(this.num(f.ingresos), this.num(prev?.ingresos)),
        };
      })
      .sort((a, b) => b.actual - a.actual)
      .slice(0, limite);
  }

  async obtenerComparativas(diasParam: number): Promise<AnalisisComparativas> {
    const dias = this.diasValidos(diasParam);
    const actual = this.rango(dias);
    const anterior = this.rango(dias, dias);
    const interanual = this.rango(dias, 0, 1);

    const [mAct, mAnt, mYoy] = await Promise.all([
      this.metricasVentana(actual.desde, actual.hasta),
      this.metricasVentana(anterior.desde, anterior.hasta),
      this.metricasVentana(interanual.desde, interanual.hasta),
    ]);

    const kpis: KpiComparativo[] = [
      this.kpi('ingresos', mAct.ingresos, mAnt.ingresos, mYoy.ingresos),
      this.kpi('pedidos', mAct.pedidos, mAnt.pedidos, mYoy.pedidos),
      this.kpi('ticket', mAct.ticket, mAnt.ticket, mYoy.ticket),
      this.kpi('unidades', mAct.unidades, mAnt.unidades, mYoy.unidades),
      this.kpi('descuentos', mAct.descuentos, mAnt.descuentos, mYoy.descuentos),
      this.kpi('envio', mAct.envio, mAnt.envio, mYoy.envio),
      this.kpi('cancelados', mAct.cancelados, mAnt.cancelados, mYoy.cancelados),
      this.kpi(
        'tasaCancelacion',
        this.tasa(mAct.cancelados, mAct.total),
        this.tasa(mAnt.cancelados, mAnt.total),
        this.tasa(mYoy.cancelados, mYoy.total),
      ),
    ];

    const [{ serieDiaria, serieMensual }, localidad, metodo, categoria, producto, margenPorCategoria] =
      await Promise.all([
        this.series(dias, actual, anterior),
        this.compararDimensiones(actual, anterior, 'localidad'),
        this.compararDimensiones(actual, anterior, 'metodo'),
        this.compararDimensiones(actual, anterior, 'categoria'),
        this.compararDimensiones(actual, anterior, 'producto'),
        this.margenPorCategoriaRango(actual.desde, actual.hasta),
      ]);

    return {
      periodo: {
        dias,
        actual: { desde: this.iso(actual.desde), hasta: this.iso(actual.hasta) },
        anterior: { desde: this.iso(anterior.desde), hasta: this.iso(anterior.hasta) },
        interanual: { desde: this.iso(interanual.desde), hasta: this.iso(interanual.hasta) },
      },
      kpis,
      serieDiaria,
      serieMensual,
      porLocalidad: localidad,
      porMetodoPago: metodo,
      porCategoria: categoria,
      porProducto: producto,
      margenPorCategoria,
    };
  }

  private kpi(clave: string, actual: number, anterior: number, interanual: number | null): KpiComparativo {
    return {
      clave,
      actual,
      anterior,
      interanual,
      variacionPct: this.variacion(actual, anterior),
      variacionYoYPct: interanual === null ? null : this.variacion(actual, interanual),
    };
  }

  private tasa(parte: number, total: number): number {
    return total > 0 ? this.redondear((parte / total) * 100, 1) : 0;
  }

  private async series(
    dias: number,
    actual: { desde: Date; hasta: Date },
    anterior: { desde: Date; hasta: Date },
  ): Promise<{ serieDiaria: PuntoSerieComparada[]; serieMensual: PuntoSerieMensual[] }> {
    const [diasActual, diasAnterior] = await Promise.all([
      this.serieDias(actual.desde, actual.hasta),
      this.serieDias(anterior.desde, anterior.hasta),
    ]);

    const serieDiaria: PuntoSerieComparada[] = [];
    for (let i = 0; i < dias; i++) {
      const fecha = new Date(actual.desde);
      fecha.setDate(fecha.getDate() + i);
      const clave = this.isoDia(fecha);
      const fechaAnterior = new Date(anterior.desde);
      fechaAnterior.setDate(fechaAnterior.getDate() + i);
      serieDiaria.push({
        etiqueta: clave,
        actual: diasActual.get(clave) ?? 0,
        anterior: diasAnterior.get(this.isoDia(fechaAnterior)) ?? 0,
      });
    }

    const meses = 12;
    const desdeMeses = new Date(actual.hasta);
    desdeMeses.setMonth(desdeMeses.getMonth() - (meses * 2 - 1));
    desdeMeses.setDate(1);
    desdeMeses.setHours(0, 0, 0, 0);
    const filas = await this.manager().query(
      `SELECT to_char(date_trunc('month', o.created_at), 'YYYY-MM') AS mes,
              COALESCE(SUM(o.total), 0) AS ingresos
         FROM orders o
        WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status <> 'cancelled'
        GROUP BY mes`,
      [desdeMeses, actual.hasta],
    );
    const mapaMes = new Map<string, number>();
    for (const f of filas) mapaMes.set(f.mes, this.num(f.ingresos));

    const serieMensual: PuntoSerieMensual[] = [];
    for (let i = meses - 1; i >= 0; i--) {
      const ref = new Date(actual.hasta);
      ref.setDate(1);
      ref.setMonth(ref.getMonth() - i);
      const mesActualClave = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}`;
      const refYoy = new Date(ref);
      refYoy.setFullYear(refYoy.getFullYear() - 1);
      const mesYoyClave = `${refYoy.getFullYear()}-${String(refYoy.getMonth() + 1).padStart(2, '0')}`;
      serieMensual.push({
        mes: mesActualClave,
        actual: mapaMes.get(mesActualClave) ?? 0,
        interanual: mapaMes.get(mesYoyClave) ?? 0,
      });
    }

    return { serieDiaria, serieMensual };
  }

  private async compararDimensiones(
    actual: { desde: Date; hasta: Date },
    anterior: { desde: Date; hasta: Date },
    dimension: 'localidad' | 'metodo' | 'categoria' | 'producto',
  ): Promise<DesgloseComparado[]> {
    if (dimension === 'producto') {
      const [prod, prev] = await Promise.all([
        this.desgloseProducto(actual.desde, actual.hasta),
        this.desgloseProducto(anterior.desde, anterior.hasta),
      ]);
      return this.combinar(prod, prev);
    }

    const config: Record<'localidad' | 'metodo' | 'categoria', { expresion: string; tabla: string }> = {
      localidad: {
        expresion: `COALESCE(jsonb_extract_path_text(o.direccion_envio, 'municipio'), jsonb_extract_path_text(o.direccion_envio, 'ciudad'), 'Sin localidad')`,
        tabla: 'orders',
      },
      metodo: { expresion: `COALESCE(o.metodo_pago, 'Sin especificar')`, tabla: 'orders' },
      categoria: { expresion: `COALESCE(p.categoria, 'Sin categoría')`, tabla: 'items' },
    };
    const { expresion, tabla } = config[dimension];
    const [act, ant] = await Promise.all([
      this.desglose(actual.desde, actual.hasta, expresion, tabla),
      this.desglose(anterior.desde, anterior.hasta, expresion, tabla),
    ]);
    return this.combinar(act, ant);
  }

  private async desgloseProducto(desde: Date, hasta: Date) {
    const filas = await this.manager().query(
      `SELECT oi.product_id AS clave,
              COALESCE(MAX(oi.nombre), 'Producto #' || oi.product_id) AS etiqueta,
              COALESCE(SUM(oi.price * oi.quantity), 0) AS ingresos,
              COUNT(DISTINCT o.id) AS pedidos,
              COALESCE(SUM(oi.quantity), 0) AS unidades
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
        WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status <> 'cancelled'
        GROUP BY oi.product_id`,
      [desde, hasta],
    );
    return filas.map((f: any) => ({
      clave: String(f.clave),
      etiqueta: String(f.etiqueta),
      ingresos: this.num(f.ingresos),
      pedidos: this.num(f.pedidos),
      unidades: this.num(f.unidades),
    }));
  }

  private async margenPorCategoriaRango(desde: Date, hasta: Date): Promise<MargenCategoria[]> {
    const filas = await this.manager().query(
      `SELECT COALESCE(p.categoria, 'Sin categoría') AS categoria,
              COALESCE(SUM(oi.price * oi.quantity), 0) AS ingresos,
              COALESCE(SUM(p.cost_price * oi.quantity), 0) AS costo,
              COALESCE(SUM(oi.quantity), 0) AS unidades,
              COALESCE(SUM(oi.quantity) FILTER (WHERE p.cost_price > 0), 0) AS unidades_con_coste
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
         LEFT JOIN products p ON p.id = oi.product_id
        WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status <> 'cancelled'
        GROUP BY categoria
        ORDER BY ingresos DESC`,
      [desde, hasta],
    );
    return filas.map((f: any) => {
      const ingresos = this.num(f.ingresos);
      const costo = this.num(f.costo);
      const unidades = this.num(f.unidades);
      const unidadesConCoste = this.num(f.unidades_con_coste);
      const margen = ingresos - costo;
      return {
        categoria: String(f.categoria ?? 'Sin categoría'),
        ingresos: this.redondear(ingresos),
        costo: this.redondear(costo),
        margen: this.redondear(margen),
        margenPct: ingresos > 0 && costo > 0 ? this.redondear((margen / ingresos) * 100, 1) : null,
        unidades,
        coberturaCoste: unidades > 0 ? this.redondear((unidadesConCoste / unidades) * 100, 1) : 0,
      };
    });
  }

  // ── Clientes y retención ───────────────────────────────────────

  async obtenerClientes(diasParam: number): Promise<AnalisisClientes> {
    const dias = this.diasValidos(diasParam);
    const actual = this.rango(dias);
    const anterior = this.rango(dias, dias);

    const [resumen] = await this.manager().query(
      `WITH pedidos_periodo AS (
         SELECT o.user_id, COUNT(*) AS pedidos
           FROM orders o
          WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status <> 'cancelled'
          GROUP BY o.user_id
       ),
       primera_orden AS (
         SELECT o.user_id, MIN(o.created_at) AS primera
           FROM orders o
          WHERE o.status <> 'cancelled'
          GROUP BY o.user_id
       )
       SELECT
         (SELECT COUNT(*) FROM users) AS total_clientes,
         (SELECT COUNT(*) FROM pedidos_periodo) AS clientes_periodo,
         (SELECT COALESCE(SUM(pedidos), 0) FROM pedidos_periodo) AS pedidos_periodo,
         (SELECT COUNT(*) FROM primera_orden WHERE primera >= $1 AND primera <= $2) AS nuevos,
         (SELECT COUNT(*) FROM pedidos_periodo pp JOIN primera_orden po ON po.user_id = pp.user_id WHERE po.primera < $1) AS recurrentes,
         (SELECT COUNT(*) FROM pedidos_periodo WHERE pedidos >= 2) AS recompra`,
      [actual.desde, actual.hasta],
    );

    const [nuevosAnterior] = await this.manager().query(
      `SELECT COUNT(*) AS nuevos FROM (
         SELECT o.user_id, MIN(o.created_at) AS primera
           FROM orders o WHERE o.status <> 'cancelled'
          GROUP BY o.user_id
       ) t WHERE t.primera >= $1 AND t.primera <= $2`,
      [anterior.desde, anterior.hasta],
    );

    const [mediana] = await this.manager().query(
      `WITH diffs AS (
         SELECT EXTRACT(EPOCH FROM (
           o.created_at - LAG(o.created_at) OVER (PARTITION BY o.user_id ORDER BY o.created_at)
         )) / 86400 AS dias
           FROM orders o
          WHERE o.status <> 'cancelled'
       )
       SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY dias) AS mediana
         FROM diffs WHERE dias IS NOT NULL`,
    );

    const cohortes = await this.obtenerCohortes();
    const topClientes = await this.obtenerTopClientes(actual.desde, actual.hasta);
    const enRiesgo = await this.obtenerClientesRiesgo();

    const clientesPeriodo = this.num(resumen?.clientes_periodo);
    const pedidosPeriodo = this.num(resumen?.pedidos_periodo);
    return {
      totalClientes: this.num(resumen?.total_clientes),
      nuevos: this.num(resumen?.nuevos),
      recurrentes: this.num(resumen?.recurrentes),
      tasaRecompra: this.tasa(this.num(resumen?.recompra), clientesPeriodo),
      pedidosPorCliente: clientesPeriodo > 0 ? this.redondear(pedidosPeriodo / clientesPeriodo, 2) : 0,
      medianaDiasEntreCompras: mediana?.mediana == null ? null : this.redondear(this.num(mediana.mediana), 1),
      nuevosPeriodo: this.num(resumen?.nuevos),
      nuevosPeriodoAnterior: this.num(nuevosAnterior?.nuevos),
      cohortes,
      topClientes,
      enRiesgo,
    };
  }

  private async obtenerCohortes(): Promise<CohorteMes[]> {
    const filas = await this.manager().query(
      `WITH primera AS (
         SELECT o.user_id, date_trunc('month', MIN(o.created_at)) AS cohorte
           FROM orders o
          WHERE o.status <> 'cancelled'
          GROUP BY o.user_id
       ),
       cohortes AS (
         SELECT cohorte, COUNT(*) AS clientes FROM primera
          GROUP BY cohorte
          ORDER BY cohorte DESC
          LIMIT 6
       )
       SELECT to_char(c.cohorte, 'YYYY-MM') AS cohorte,
              c.clientes,
              (
                SELECT json_agg(cnt ORDER BY "offset")
                  FROM (
                    SELECT EXTRACT(YEAR FROM age(date_trunc('month', o.created_at), p.cohorte)) * 12
                         + EXTRACT(MONTH FROM age(date_trunc('month', o.created_at), p.cohorte)) AS "offset",
                           COUNT(DISTINCT o.user_id) AS cnt
                      FROM orders o
                      JOIN primera p ON p.user_id = o.user_id
                     WHERE o.status <> 'cancelled'
                       AND p.cohorte = c.cohorte
                       AND o.created_at >= p.cohorte
                       AND o.created_at < p.cohorte + INTERVAL '6 months'
                     GROUP BY "offset"
                  ) sub
              ) AS retencion
         FROM cohortes c
        ORDER BY c.cohorte ASC`,
    );

    return filas.map((f: any) => {
      const retencionRaw: number[] = Array.isArray(f.retencion) ? f.retencion.map((v: any) => this.num(v)) : [];
      const retencion = Array.from({ length: 6 }, (_, i) => retencionRaw[i] ?? 0);
      return { cohorte: String(f.cohorte), clientes: this.num(f.clientes), retencion };
    });
  }

  private async obtenerTopClientes(desde: Date, hasta: Date): Promise<ClienteTop[]> {
    const filas = await this.manager().query(
      `SELECT o.user_id AS "userId",
              u.nombre,
              u.email,
              COUNT(*) AS pedidos,
              COALESCE(SUM(o.total), 0) AS "totalGastado",
              AVG(o.total) AS "ticketPromedio",
              MAX(o.created_at) AS "ultimaCompra"
         FROM orders o
         LEFT JOIN users u ON u.id = o.user_id
        WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status <> 'cancelled'
        GROUP BY o.user_id, u.nombre, u.email
        ORDER BY "totalGastado" DESC
        LIMIT 10`,
      [desde, hasta],
    );
    return filas.map((f: any) => ({
      userId: this.num(f.userId),
      nombre: f.nombre ?? null,
      email: f.email ?? null,
      pedidos: this.num(f.pedidos),
      totalGastado: this.redondear(this.num(f.totalGastado)),
      ticketPromedio: this.redondear(this.num(f.ticketPromedio)),
      ultimaCompra: f.ultimaCompra instanceof Date ? this.iso(f.ultimaCompra) : String(f.ultimaCompra),
    }));
  }

  private async obtenerClientesRiesgo(): Promise<ClienteRiesgo[]> {
    const filas = await this.manager().query(
      `SELECT o.user_id AS "userId",
              u.nombre,
              u.email,
              COUNT(*) AS pedidos,
              COALESCE(SUM(o.total), 0) AS "totalGastado",
              MAX(o.created_at) AS "ultimaCompra",
              FLOOR(EXTRACT(EPOCH FROM (NOW() - MAX(o.created_at))) / 86400) AS "diasSinComprar"
         FROM orders o
         LEFT JOIN users u ON u.id = o.user_id
        WHERE o.status <> 'cancelled'
        GROUP BY o.user_id, u.nombre, u.email
       HAVING MAX(o.created_at) < NOW() - INTERVAL '60 days'
          AND MAX(o.created_at) >= NOW() - INTERVAL '180 days'
        ORDER BY "totalGastado" DESC
        LIMIT 15`,
    );
    return filas.map((f: any) => ({
      userId: this.num(f.userId),
      nombre: f.nombre ?? null,
      email: f.email ?? null,
      pedidos: this.num(f.pedidos),
      totalGastado: this.redondear(this.num(f.totalGastado)),
      ultimaCompra: f.ultimaCompra instanceof Date ? this.iso(f.ultimaCompra) : String(f.ultimaCompra),
      diasSinComprar: this.num(f.diasSinComprar),
    }));
  }

  // ── Cupones y descuentos ───────────────────────────────────────

  async obtenerCupones(diasParam: number): Promise<AnalisisCupones> {
    const dias = this.diasValidos(diasParam);
    const { desde, hasta } = this.rango(dias);

    const [resumen] = await this.manager().query(
      `SELECT
         COUNT(*) FILTER (WHERE o.coupon_code IS NOT NULL AND o.status <> 'cancelled') AS "pedidosConCupon",
         COUNT(*) FILTER (WHERE o.status <> 'cancelled') AS "pedidosTotales",
         COALESCE(SUM(o.discount_amount), 0) AS "descuentoTotal",
         AVG(o.discount_amount) FILTER (WHERE o.coupon_code IS NOT NULL) AS "descuentoPromedio",
         AVG(o.total) FILTER (WHERE o.coupon_code IS NOT NULL) AS "ticketConCupon",
         AVG(o.total) FILTER (WHERE o.coupon_code IS NULL AND o.status <> 'cancelled') AS "ticketSinCupon",
         COUNT(*) FILTER (WHERE o.free_shipping AND o.status <> 'cancelled') AS "pedidosEnvioGratis",
         COALESCE(SUM(o.shipping_cost) FILTER (WHERE o.free_shipping), 0) AS "ingresoEnvioGratis"
       FROM orders o
      WHERE o.created_at >= $1 AND o.created_at <= $2`,
      [desde, hasta],
    );

    const filas = await this.manager().query(
      `SELECT o.coupon_code AS code,
              COUNT(*) FILTER (WHERE o.status <> 'cancelled') AS usos,
              COALESCE(SUM(o.total) FILTER (WHERE o.status <> 'cancelled'), 0) AS ingresos,
              COALESCE(SUM(o.discount_amount), 0) AS descuento,
              AVG(o.discount_percent) AS "descuentoMedioPct",
              AVG(o.total) FILTER (WHERE o.status <> 'cancelled') AS "ticketPromedio",
              COUNT(*) FILTER (WHERE o.status = 'cancelled') AS cancelados,
              COUNT(*) AS total
         FROM orders o
        WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.coupon_code IS NOT NULL
        GROUP BY o.coupon_code
        ORDER BY ingresos DESC`,
      [desde, hasta],
    );

    return {
      pedidosConCupon: this.num(resumen?.pedidosConCupon),
      tasaUso: this.tasa(this.num(resumen?.pedidosConCupon), this.num(resumen?.pedidosTotales)),
      descuentoTotal: this.redondear(this.num(resumen?.descuentoTotal)),
      descuentoPromedio: this.redondear(this.num(resumen?.descuentoPromedio)),
      ticketConCupon: this.redondear(this.num(resumen?.ticketConCupon)),
      ticketSinCupon: this.redondear(this.num(resumen?.ticketSinCupon)),
      pedidosEnvioGratis: this.num(resumen?.pedidosEnvioGratis),
      ingresoEnvioGratis: this.redondear(this.num(resumen?.ingresoEnvioGratis)),
      cupones: filas.map((f: any) => ({
        code: String(f.code),
        usos: this.num(f.usos),
        ingresos: this.redondear(this.num(f.ingresos)),
        descuento: this.redondear(this.num(f.descuento)),
        descuentoMedioPct: this.redondear(this.num(f.descuentoMedioPct), 1),
        ticketPromedio: this.redondear(this.num(f.ticketPromedio)),
        tasaCancelacion: this.tasa(this.num(f.cancelados), this.num(f.total)),
      })),
    };
  }

  // ── Pagos y cobros ─────────────────────────────────────────────

  async obtenerPagos(diasParam: number): Promise<AnalisisPagos> {
    const dias = this.diasValidos(diasParam);
    const { desde, hasta } = this.rango(dias);

    const [resumen] = await this.manager().query(
      `SELECT
         COUNT(*) AS pagos,
         COUNT(*) FILTER (WHERE status = 'completed') AS completados,
         COUNT(*) FILTER (WHERE status = 'failed') AS fallidos,
         COUNT(*) FILTER (WHERE status IN ('pending','pending_verification')) AS pendientes,
         COUNT(*) FILTER (WHERE status = 'refunded') AS reembolsados,
         COALESCE(SUM(amount) FILTER (WHERE status = 'completed'), 0) AS "montoCompletado",
         COALESCE(SUM(amount) FILTER (WHERE status = 'refunded'), 0) AS "montoReembolsado",
         AVG(EXTRACT(EPOCH FROM (webhook_received_at - created_at)) / 60)
           FILTER (WHERE status = 'completed' AND webhook_received_at IS NOT NULL) AS "tiempoConfirmacion"
       FROM payments
      WHERE created_at >= $1 AND created_at <= $2`,
      [desde, hasta],
    );

    const [pendientes] = await this.manager().query(
      `SELECT COUNT(*) AS pendientes FROM payments WHERE status = 'pending_verification'`,
    );

    const filas = await this.manager().query(
      `SELECT COALESCE(method, 'sin_metodo') AS metodo,
              COUNT(*) AS pagos,
              COUNT(*) FILTER (WHERE status = 'completed') AS completados,
              COUNT(*) FILTER (WHERE status = 'failed') AS fallidos,
              COUNT(*) FILTER (WHERE status IN ('pending','pending_verification')) AS pendientes,
              COUNT(*) FILTER (WHERE status = 'refunded') AS reembolsados,
              COALESCE(SUM(amount) FILTER (WHERE status = 'completed'), 0) AS "montoCompletado",
              COALESCE(SUM(amount) FILTER (WHERE status = 'refunded'), 0) AS "montoReembolsado"
         FROM payments
        WHERE created_at >= $1 AND created_at <= $2
        GROUP BY method
        ORDER BY pagos DESC`,
      [desde, hasta],
    );

    const [qr] = await this.manager().query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'unassigned') AS pendientes,
         COUNT(*) FILTER (WHERE status = 'assigned') AS asignados,
         COUNT(*) FILTER (WHERE status = 'ignored') AS ignorados,
         COALESCE(SUM(amount) FILTER (WHERE status = 'unassigned'), 0) AS "montoPendiente"
       FROM static_qr_payments
      WHERE received_at >= $1 AND received_at <= $2`,
      [desde, hasta],
    );

    const completados = this.num(resumen?.completados);
    const fallidos = this.num(resumen?.fallidos);
    return {
      pagos: this.num(resumen?.pagos),
      completados,
      fallidos,
      pendientes: this.num(resumen?.pendientes),
      reembolsados: this.num(resumen?.reembolsados),
      tasaExito: this.tasa(completados, completados + fallidos),
      montoCompletado: this.redondear(this.num(resumen?.montoCompletado)),
      montoReembolsado: this.redondear(this.num(resumen?.montoReembolsado)),
      tiempoMedioConfirmacionMin:
        resumen?.tiempoConfirmacion == null ? null : this.redondear(this.num(resumen.tiempoConfirmacion), 1),
      pendientesVerificacion: this.num(pendientes?.pendientes),
      qrEstatico: {
        pendientes: this.num(qr?.pendientes),
        asignados: this.num(qr?.asignados),
        ignorados: this.num(qr?.ignorados),
        montoPendiente: this.redondear(this.num(qr?.montoPendiente)),
      },
      porMetodo: filas.map((f: any) => {
        const comp = this.num(f.completados);
        const fall = this.num(f.fallidos);
        return {
          metodo: String(f.metodo),
          pagos: this.num(f.pagos),
          completados: comp,
          fallidos: fall,
          pendientes: this.num(f.pendientes),
          reembolsados: this.num(f.reembolsados),
          tasaExito: this.tasa(comp, comp + fall),
          montoCompletado: this.redondear(this.num(f.montoCompletado)),
          montoReembolsado: this.redondear(this.num(f.montoReembolsado)),
        };
      }),
    };
  }

  // ── Stock y catálogo ───────────────────────────────────────────

  async obtenerStock(diasParam = 30): Promise<AnalisisStock> {
    const dias = this.diasValidos(diasParam);
    const { desde, hasta } = this.rango(dias);

    const filas = await this.manager().query(
      `SELECT p.id AS "productId",
              p.nombre,
              p.categoria,
              COALESCE(p.precio, 0) AS precio,
              COALESCE(p.cost_price, 0) AS costo,
              COALESCE(i.stock_disponible, p.stock, 0) AS disponible,
              COALESCE(i.stock_reservado, 0) AS reservado,
              COALESCE(i.stock_minimo, 0) AS minimo,
              COALESCE(v.unidades, 0) AS "vendidos30d"
         FROM products p
         LEFT JOIN inventory_items i ON i.product_id = p.id
         LEFT JOIN (
              SELECT oi.product_id AS product_id, SUM(oi.quantity) AS unidades
                FROM order_items oi
                INNER JOIN orders o ON o.id = oi.order_id
               WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status <> 'cancelled'
               GROUP BY oi.product_id
         ) v ON v.product_id = p.id
        WHERE p.activo = true
        ORDER BY "vendidos30d" DESC`,
      [desde, hasta],
    );

    const productos: ProductoStock[] = filas.map((f: any) => {
      const disponible = this.num(f.disponible);
      const precio = this.num(f.precio);
      const costo = this.num(f.costo);
      const vendidos30d = this.num(f.vendidos30d);
      const minimo = this.num(f.minimo);
      const coberturaDias = vendidos30d > 0 ? this.redondear(disponible / (vendidos30d / 30), 1) : null;
      const estado: ProductoStock['estado'] =
        disponible <= 0 ? 'agotado' : minimo > 0 && disponible <= minimo ? 'bajo' : 'ok';
      return {
        productId: this.num(f.productId),
        nombre: String(f.nombre),
        categoria: f.categoria ?? null,
        stockDisponible: disponible,
        stockReservado: this.num(f.reservado),
        stockMinimo: minimo,
        vendidos30d,
        coberturaDias,
        valorPrecio: this.redondear(disponible * precio),
        valorCosto: this.redondear(disponible * costo),
        margenPct: costo > 0 && precio > 0 ? this.redondear(((precio - costo) / precio) * 100, 1) : null,
        sinCoste: costo <= 0,
        estado,
      };
    });

    const sinVentas = async (ventanaDias: number): Promise<number> => {
      const r = this.rango(ventanaDias);
      const [fila] = await this.manager().query(
        `SELECT COUNT(*) AS total
           FROM products p
          WHERE p.activo = true
            AND NOT EXISTS (
              SELECT 1 FROM order_items oi
                INNER JOIN orders o ON o.id = oi.order_id
               WHERE oi.product_id = p.id AND o.status <> 'cancelled'
                 AND o.created_at >= $1 AND o.created_at <= $2
            )`,
        [r.desde, r.hasta],
      );
      return this.num(fila?.total);
    };

    const unidadesDisponibles = productos.reduce((s, p) => s + p.stockDisponible, 0);
    const vendidosTotal = productos.reduce((s, p) => s + p.vendidos30d, 0);
    const conCoste = productos.filter((p) => !p.sinCoste);

    const rotacionMap = new Map<string, { unidades: number; stock: number }>();
    for (const p of productos) {
      const cat = p.categoria ?? 'Sin categoría';
      const acc = rotacionMap.get(cat) ?? { unidades: 0, stock: 0 };
      acc.unidades += p.vendidos30d;
      acc.stock += p.stockDisponible;
      rotacionMap.set(cat, acc);
    }

    const [sin30, sin60, sin90] = await Promise.all([sinVentas(30), sinVentas(60), sinVentas(90)]);

    return {
      skus: productos.length,
      activos: productos.length,
      agotados: productos.filter((p) => p.estado === 'agotado').length,
      stockBajo: productos.filter((p) => p.estado === 'bajo').length,
      unidadesDisponibles,
      unidadesReservadas: productos.reduce((s, p) => s + p.stockReservado, 0),
      valorPrecio: this.redondear(productos.reduce((s, p) => s + p.valorPrecio, 0)),
      valorCosto: this.redondear(productos.reduce((s, p) => s + p.valorCosto, 0)),
      coberturaCoste: productos.length > 0 ? this.redondear((conCoste.length / productos.length) * 100, 1) : 0,
      sinVentas30d: sin30,
      sinVentas60d: sin60,
      sinVentas90d: sin90,
      coberturaDiasGlobal: vendidosTotal > 0 ? this.redondear(unidadesDisponibles / (vendidosTotal / 30), 1) : null,
      productos: productos.slice(0, 100),
      rotacionPorCategoria: Array.from(rotacionMap.entries())
        .map(([categoria, v]) => ({
          categoria,
          unidadesVendidas: v.unidades,
          stock: v.stock,
          rotacion: v.stock > 0 ? this.redondear(v.unidades / v.stock, 2) : null,
          coberturaDias: v.unidades > 0 ? this.redondear(v.stock / (v.unidades / 30), 1) : null,
        }))
        .sort((a, b) => b.unidadesVendidas - a.unidadesVendidas),
    };
  }

  // ── Proveedores ───────────────────────────────────────────────

  /**
   * Ventas atribuidas al proveedor principal de cada producto. El proveedor se
   * resuelve con el `supplier_name` que sincroniza product-service desde Odoo,
   * así que las ventas históricas se reatribuyen si el producto cambia de
   * proveedor. Un producto sin coste (`cost_price = 0`) no entra en el margen y
   * se reporta en `coberturaCoste`.
   */
  async obtenerProveedores(diasParam = 30): Promise<AnalisisProveedores> {
    const dias = this.diasValidos(diasParam);
    const { desde, hasta } = this.rango(dias);

    const filas = await this.manager().query(
      `SELECT COALESCE(p.supplier_name, '${SIN_PROVEEDOR}') AS proveedor,
              COUNT(DISTINCT oi.product_id) AS productos,
              COUNT(DISTINCT o.id) AS pedidos,
              COALESCE(SUM(oi.quantity), 0) AS unidades,
              COALESCE(SUM(oi.price * oi.quantity), 0) AS ingresos,
              COALESCE(SUM(COALESCE(p.cost_price, 0) * oi.quantity), 0) AS costo,
              COALESCE(SUM(oi.quantity) FILTER (WHERE p.cost_price > 0), 0) AS unidades_con_coste
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
         LEFT JOIN products p ON p.id = oi.product_id
        WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status <> 'cancelled'
        GROUP BY 1
        ORDER BY ingresos DESC`,
      [desde, hasta],
    );

    const proveedores: ProveedorVentas[] = filas.map((f: any) => {
      const ingresos = this.num(f.ingresos);
      const costo = this.num(f.costo);
      const unidades = this.num(f.unidades);
      const unidadesConCoste = this.num(f.unidades_con_coste);
      const margen = ingresos - costo;
      return {
        proveedor: String(f.proveedor ?? SIN_PROVEEDOR),
        productos: this.num(f.productos),
        pedidos: this.num(f.pedidos),
        unidades,
        ingresos: this.redondear(ingresos),
        costo: this.redondear(costo),
        margen: this.redondear(margen),
        margenPct: ingresos > 0 && costo > 0 ? this.redondear((margen / ingresos) * 100, 1) : null,
        coberturaCoste: unidades > 0 ? this.redondear((unidadesConCoste / unidades) * 100, 1) : 0,
      };
    });

    const sinProveedor = proveedores.find((p) => p.proveedor === SIN_PROVEEDOR);

    return {
      proveedores,
      totales: {
        proveedores: proveedores.filter((p) => p.proveedor !== SIN_PROVEEDOR).length,
        ingresos: this.redondear(proveedores.reduce((s, p) => s + p.ingresos, 0)),
        costo: this.redondear(proveedores.reduce((s, p) => s + p.costo, 0)),
        margen: this.redondear(proveedores.reduce((s, p) => s + p.margen, 0)),
        ingresosSinProveedor: sinProveedor?.ingresos ?? 0,
        unidadesSinProveedor: sinProveedor?.unidades ?? 0,
      },
    };
  }

  // ── Compras a proveedores (purchase.order de Odoo) ────────────

  /**
   * Compras reales por proveedor desde `supplier_purchases`, que sincroniza
   * product-service desde Odoo (`purchase.order`). Los importes se agrupan por
   * moneda y **no se suman entre monedas**; las unidades compradas se comparan
   * con las vendidas del mismo período porque las unidades no dependen de la
   * divisa.
   */
  async obtenerComprasProveedores(diasParam = 90): Promise<AnalisisComprasProveedores> {
    const dias = this.diasValidos(diasParam);
    const { desde, hasta } = this.rango(dias);

    const filas = await this.manager().query(
      `WITH compras AS (
              SELECT COALESCE(sp.supplier_name, '${SIN_PROVEEDOR}') AS proveedor,
                     sp.supplier_id AS "supplierId",
                     sp.currency AS moneda,
                     COALESCE(SUM(sp.subtotal), 0) AS compras,
                     COUNT(*) AS lineas,
                     COALESCE(SUM(sp.qty), 0) AS unidades,
                     COUNT(DISTINCT sp.product_odoo_id) AS productos,
                     MAX(sp.ordered_at) AS "ultimaCompra"
                FROM supplier_purchases sp
               WHERE sp.ordered_at >= $1 AND sp.ordered_at <= $2
                 AND sp.state IN ('purchase', 'done')
               GROUP BY 1, 2, 3
       ),
       ventas AS (
              SELECT COALESCE(p.supplier_name, '${SIN_PROVEEDOR}') AS proveedor,
                     COALESCE(SUM(oi.quantity), 0) AS unidades
                FROM order_items oi
                INNER JOIN orders o ON o.id = oi.order_id
                LEFT JOIN products p ON p.id = oi.product_id
               WHERE o.created_at >= $1 AND o.created_at <= $2 AND o.status <> 'cancelled'
               GROUP BY 1
       )
       SELECT c.*, COALESCE(v.unidades, 0) AS "unidadesVendidas"
         FROM compras c
         LEFT JOIN ventas v ON v.proveedor = c.proveedor
        ORDER BY c.compras DESC`,
      [desde, hasta],
    );

    const compras: CompraProveedor[] = filas.map((f: any) => {
      const compradas = this.num(f.unidades);
      const vendidas = this.num(f.unidadesVendidas);
      return {
        proveedor: String(f.proveedor ?? SIN_PROVEEDOR),
        supplierId: f.supplierId ? this.num(f.supplierId) : null,
        moneda: String(f.moneda ?? 'CUP'),
        compras: this.redondear(this.num(f.compras)),
        lineas: this.num(f.lineas),
        unidadesCompradas: compradas,
        productos: this.num(f.productos),
        ultimaCompra: f.ultimaCompra ? new Date(f.ultimaCompra).toISOString() : null,
        unidadesVendidas: vendidas,
        coberturaVenta: compradas > 0 ? this.redondear((vendidas / compradas) * 100, 1) : null,
      };
    });

    const porMoneda = new Map<string, number>();
    for (const fila of compras) {
      porMoneda.set(fila.moneda, (porMoneda.get(fila.moneda) ?? 0) + fila.compras);
    }
    const ultimaCompra = compras.reduce<string | null>((max, c) => {
      if (!c.ultimaCompra) return max;
      return !max || c.ultimaCompra > max ? c.ultimaCompra : max;
    }, null);

    return {
      periodo: { desde: this.iso(desde), hasta: this.iso(hasta) },
      compras,
      totales: {
        monedas: [...porMoneda.entries()].map(([moneda, total]) => ({
          moneda,
          total: this.redondear(total),
        })),
        lineas: compras.reduce((s, c) => s + c.lineas, 0),
        proveedores: new Set(compras.map((c) => c.proveedor)).size,
        ultimaCompra,
      },
    };
  }

  // ── Insights automáticos ───────────────────────────────────────

  async obtenerInsights(diasParam: number): Promise<AnalisisInsight[]> {
    const dias = this.diasValidos(diasParam);
    const [comparativas, pagos, clientes, stock] = await Promise.all([
      this.obtenerComparativas(dias),
      this.obtenerPagos(dias),
      this.obtenerClientes(dias),
      this.obtenerStock(30),
    ]);

    const insights: AnalisisInsight[] = [];
    const kpi = (clave: string) => comparativas.kpis.find((k) => k.clave === clave);

    const ventas = kpi('ingresos');
    if (ventas?.variacionPct != null && ventas.variacionPct <= -10) {
      insights.push({
        id: 'ventas-caida',
        severidad: ventas.variacionPct <= -25 ? 'critical' : 'warning',
        titulo: 'Caída de ventas',
        detalle: `Los ingresos del período cayeron ${Math.abs(ventas.variacionPct)}% frente al período anterior.`,
        valor: ventas.actual,
        variacionPct: ventas.variacionPct,
        enlace: 'comparativas',
      });
    } else if (ventas?.variacionPct != null && ventas.variacionPct >= 10) {
      insights.push({
        id: 'ventas-subida',
        severidad: 'info',
        titulo: 'Ventas al alza',
        detalle: `Los ingresos crecieron ${ventas.variacionPct}% frente al período anterior.`,
        valor: ventas.actual,
        variacionPct: ventas.variacionPct,
        enlace: 'comparativas',
      });
    }

    const peorCategoria = comparativas.porCategoria
      .filter((c) => c.variacionPct != null && c.anterior > 0)
      .sort((a, b) => (a.variacionPct ?? 0) - (b.variacionPct ?? 0))[0];
    if (peorCategoria && (peorCategoria.variacionPct ?? 0) <= -20) {
      insights.push({
        id: 'categoria-caida',
        severidad: 'warning',
        titulo: `La categoría «${peorCategoria.etiqueta}» cae`,
        detalle: `${peorCategoria.etiqueta} cayó ${Math.abs(peorCategoria.variacionPct!)}% respecto al período anterior.`,
        valor: peorCategoria.actual,
        variacionPct: peorCategoria.variacionPct,
        enlace: 'comparativas',
      });
    }

    const agotadosConVentas = stock.productos.filter((p) => p.estado === 'agotado' && p.vendidos30d > 0);
    if (agotadosConVentas.length > 0) {
      insights.push({
        id: 'ruptura-stock',
        severidad: 'critical',
        titulo: 'Productos agotados con demanda',
        detalle: `${agotadosConVentas.length} producto(s) sin stock vendieron en los últimos 30 días.`,
        valor: agotadosConVentas.length,
        variacionPct: null,
        enlace: 'stock',
      });
    }

    const totalFallos = pagos.fallidos;
    const tasaFallo = pagos.completados + pagos.fallidos > 0
      ? (totalFallos / (pagos.completados + pagos.fallidos)) * 100
      : 0;
    if (tasaFallo >= 10) {
      insights.push({
        id: 'fallo-pagos',
        severidad: tasaFallo >= 20 ? 'critical' : 'warning',
        titulo: 'Tasa de fallo de pagos elevada',
        detalle: `El ${this.redondear(tasaFallo, 1)}% de los intentos de pago fallaron en el período.`,
        valor: totalFallos,
        variacionPct: null,
        enlace: 'pagos',
      });
    }

    if (clientes.enRiesgo.length > 0) {
      insights.push({
        id: 'clientes-riesgo',
        severidad: 'warning',
        titulo: 'Clientes en riesgo de abandono',
        detalle: `${clientes.enRiesgo.length} cliente(s) relevantes llevan más de 60 días sin comprar.`,
        valor: clientes.enRiesgo.length,
        variacionPct: null,
        enlace: 'clientes',
      });
    }

    return insights;
  }

  // ── Snapshots ──────────────────────────────────────────────────

  /** Resumen compacto de KPIs que se guarda en un snapshot. */
  private resumenKpiSnapshot(comparativas: AnalisisComparativas): Record<string, unknown> {
    const kpis = comparativas.kpis.map((k) => ({
      clave: k.clave,
      actual: k.actual,
      anterior: k.anterior,
      variacionPct: k.variacionPct,
    }));
    return {
      kpis,
      margenPorCategoria: comparativas.margenPorCategoria.slice(0, 5),
      topProductos: comparativas.porProducto.slice(0, 5),
    };
  }

  async crearSnapshot(etiqueta: string | undefined, diasParam: number): Promise<SnapshotResumen> {
    const dias = this.diasValidos(diasParam);
    const comparativas = await this.obtenerComparativas(dias);
    const guardado = await this.snapshotRepo.save(
      this.snapshotRepo.create({
        etiqueta: etiqueta?.trim() || null,
        dias,
        desde: this.isoDia(new Date(comparativas.periodo.actual.desde)),
        hasta: this.isoDia(new Date(comparativas.periodo.actual.hasta)),
        kpis: this.resumenKpiSnapshot(comparativas),
        creadoPor: null,
      }),
    );
    return this.aSnapshotResumen(guardado);
  }

  async listarSnapshots(): Promise<SnapshotResumen[]> {
    const filas = await this.snapshotRepo.find({ order: { createdAt: 'DESC' }, take: 50 });
    return filas.map((f) => this.aSnapshotResumen(f));
  }

  async obtenerSnapshot(id: number): Promise<SnapshotResumen> {
    const fila = await this.snapshotRepo.findOneBy({ id });
    if (!fila) throw new NotFoundException(`Snapshot #${id} no encontrado`);
    return this.aSnapshotResumen(fila);
  }

  async eliminarSnapshot(id: number): Promise<{ id: number; eliminado: boolean }> {
    const resultado = await this.snapshotRepo.delete({ id });
    if (!resultado.affected) throw new NotFoundException(`Snapshot #${id} no encontrado`);
    return { id, eliminado: true };
  }

  private aSnapshotResumen(entidad: AnalyticsSnapshot): SnapshotResumen {
    return {
      id: entidad.id,
      etiqueta: entidad.etiqueta,
      dias: entidad.dias,
      desde: String(entidad.desde),
      hasta: String(entidad.hasta),
      createdAt: entidad.createdAt,
      kpis: entidad.kpis ?? {},
    };
  }
}
