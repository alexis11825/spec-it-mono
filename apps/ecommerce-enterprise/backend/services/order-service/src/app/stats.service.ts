import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { Order, OrderStatus } from './order.entity';
import { OrderItem } from './order-item.entity';
import { FunnelEvent, FUNNEL_EVENT_TYPES, FunnelEventType } from './funnel-event.entity';

export interface RevenueDataPoint {
  date: string;
  revenue: number;
  orderCount: number;
}

export interface MonthlyRevenuePoint {
  month: string;
  revenue: number;
  orderCount: number;
}

export interface OrdersByStatus {
  draft: number;
  confirmed: number;
  pending_verification: number;
  paid: number;
  shipped: number;
  delivered: number;
  cancelled: number;
  refunded: number;
}

export interface ResumenKpis {
  ventasHoy: number;
  ventasMes: number;
  ventasMesAnterior: number;
  ordenesHoy: number;
  ordenesMes: number;
  ordenesMesAnterior: number;
  ticketPromedioMes: number;
}

export interface TopCategory {
  categoria: string;
  totalVendido: number;
  ingresos: number;
  ordenes: number;
}

export interface EmbudoConversion {
  visitas: number;
  carrito: number;
  checkout: number;
  compra: number;
  tasaVisitaCarrito: number;
  tasaCarritoCheckout: number;
  tasaCheckoutCompra: number;
}

export interface TopProduct {
  productId: number;
  nombre: string;
  totalVendido: number;
  ingresos: number;
}

export interface TicketPromedioDataPoint {
  date: string;
  ticketPromedio: number;
}

export interface VentasPorLocalidad {
  localidad: string;
  ordenes: number;
  ingresos: number;
}

export interface VentasPorMetodoPago {
  metodoPago: string;
  ordenes: number;
  ingresos: number;
}

export interface PedidosPorTipoEnvio {
  tipo: string;
  pedidos: number;
}

export interface EnviosPorLocalidad {
  localidad: string;
  pedidos: number;
  enviados: number;
  entregados: number;
  tasaEntrega: number;
  diasEntrega: number | null;
}

export interface MetricasEnvio {
  pedidos: number;
  enTransito: number;
  entregados: number;
  pendientesEnvio: number;
  pendientesEnvio48h: number;
  tasaEntrega: number;
  medianaEntregaDias: number | null;
  ingresoEnvio: number;
  pedidosEnvioGratis: number;
  porTipo: PedidosPorTipoEnvio[];
  porLocalidad: EnviosPorLocalidad[];
}

@Injectable()
export class StatsService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(FunnelEvent)
    private readonly funnelRepo: Repository<FunnelEvent>,
  ) {}

  async obtenerIngresos(days: number): Promise<RevenueDataPoint[]> {
    const desde = new Date();
    desde.setDate(desde.getDate() - days);
    desde.setHours(0, 0, 0, 0);

    const orders = await this.orderRepo
      .createQueryBuilder('o')
      .select("DATE(o.created_at)", 'date')
      .addSelect('COALESCE(SUM(o.total), 0)', 'revenue')
      .addSelect('COUNT(o.id)', 'orderCount')
      .where('o.created_at >= :desde', { desde })
      .andWhere('o.status != :cancelled', { cancelled: 'cancelled' })
      .groupBy('date')
      .orderBy('date', 'ASC')
      .getRawMany();

    const result: RevenueDataPoint[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const found = orders.find((o: any) => o.date === dateStr);
      result.push({
        date: dateStr,
        revenue: Number(found?.revenue ?? 0),
        orderCount: Number(found?.orderCount ?? 0),
      });
    }
    return result;
  }

  async obtenerOrdenesPorEstado(): Promise<OrdersByStatus> {
    const raw = await this.orderRepo
      .createQueryBuilder('o')
      .select('o.status', 'status')
      .addSelect('COUNT(o.id)', 'count')
      .groupBy('o.status')
      .getRawMany();

    const result: OrdersByStatus = {
      draft: 0,
      confirmed: 0,
      pending_verification: 0,
      paid: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
      refunded: 0,
    };
    for (const row of raw) {
      const status = row.status as OrderStatus;
      if (status in result) {
        result[status] = Number(row.count);
      }
    }
    return result;
  }

  async obtenerTopProductos(limit: number): Promise<TopProduct[]> {
    const raw = await this.itemRepo
      .createQueryBuilder('oi')
      .select('oi.product_id', 'productId')
      .addSelect('COALESCE(oi.nombre, \'\')', 'nombre')
      .addSelect('SUM(oi.quantity)', 'totalVendido')
      .addSelect('SUM(oi.price * oi.quantity)', 'ingresos')
      .innerJoin('oi.order', 'o', 'o.status != :cancelled', { cancelled: 'cancelled' })
      .groupBy('oi.product_id')
      .addGroupBy('oi.nombre')
      .orderBy('"totalVendido"', 'DESC')
      .limit(limit)
      .getRawMany();

    return raw.map((r: any) => ({
      productId: Number(r.productId),
      nombre: r.nombre || `Producto #${r.productId}`,
      totalVendido: Number(r.totalVendido),
      ingresos: Number(r.ingresos),
    }));
  }

  async obtenerTicketPromedio(days: number): Promise<TicketPromedioDataPoint[]> {
    const desde = new Date();
    desde.setDate(desde.getDate() - days);
    desde.setHours(0, 0, 0, 0);

    const raw = await this.orderRepo
      .createQueryBuilder('o')
      .select("DATE(o.created_at)", 'date')
      .addSelect('AVG(o.total)', 'ticketPromedio')
      .where('o.created_at >= :desde', { desde })
      .andWhere('o.status IN (:...statuses)', { statuses: ['paid', 'shipped', 'delivered', 'refunded'] })
      .groupBy('date')
      .orderBy('date', 'ASC')
      .getRawMany();

    const result: TicketPromedioDataPoint[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const found = raw.find((r: any) => r.date === dateStr);
      result.push({
        date: dateStr,
        ticketPromedio: found ? Number(found.ticketPromedio) : 0,
      });
    }
    return result;
  }

  /**
   * Ventas por localidad. La localidad es el municipio o pueblo elegido en el
   * checkout (`direccion_envio.municipio`); en las provincias con pueblos de
   * tarifa propia guarda el nombre del pueblo.
   */
  async obtenerVentasPorLocalidad(): Promise<VentasPorLocalidad[]> {
    const localidadSql = `COALESCE(
        jsonb_extract_path_text(o.direccion_envio, 'municipio'),
        jsonb_extract_path_text(o.direccion_envio, 'ciudad')
      )`;

    const raw = await this.orderRepo
      .createQueryBuilder('o')
      .select(localidadSql, 'localidad')
      .addSelect('COUNT(o.id)', 'ordenes')
      .addSelect('SUM(o.total)', 'ingresos')
      .where('o.status IN (:...statuses)', { statuses: ['paid', 'shipped', 'delivered', 'refunded'] })
      .andWhere(`${localidadSql} IS NOT NULL`)
      .groupBy('localidad')
      .orderBy('"ingresos"', 'DESC')
      .getRawMany();

    return raw.map((r: any) => ({
      localidad: r.localidad || 'Sin localidad',
      ordenes: Number(r.ordenes),
      ingresos: Number(r.ingresos),
    }));
  }

  async obtenerVentasPorMetodoPago(): Promise<VentasPorMetodoPago[]> {
    const raw = await this.orderRepo
      .createQueryBuilder('o')
      .select('o.metodoPago', 'metodoPago')
      .addSelect('COUNT(o.id)', 'ordenes')
      .addSelect('SUM(o.total)', 'ingresos')
      .where('o.status IN (:...statuses)', { statuses: ['paid', 'shipped', 'delivered', 'refunded'] })
      .andWhere('o.metodoPago IS NOT NULL')
      .groupBy('"metodoPago"')
      .orderBy('"ingresos"', 'DESC')
      .getRawMany();

    return raw.map((r: any) => ({
      metodoPago: r.metodoPago || 'Sin especificar',
      ordenes: Number(r.ordenes),
      ingresos: Number(r.ingresos),
    }));
  }

  /**
   * Ingresos y pedidos de los últimos `months` meses, agrupados por mes
   * ('YYYY-MM'). Los meses sin datos se rellenan con ceros para que el
   * gráfico del dashboard muestre la serie continua.
   */
  async obtenerIngresosMensuales(months: number): Promise<MonthlyRevenuePoint[]> {
    const inicio = new Date();
    inicio.setDate(1);
    inicio.setHours(0, 0, 0, 0);
    inicio.setMonth(inicio.getMonth() - (months - 1));

    const raw = await this.orderRepo
      .createQueryBuilder('o')
      .select("to_char(date_trunc('month', o.created_at), 'YYYY-MM')", 'month')
      .addSelect('COALESCE(SUM(o.total), 0)', 'revenue')
      .addSelect('COUNT(o.id)', 'orderCount')
      .where('o.created_at >= :inicio', { inicio })
      .andWhere('o.status != :cancelled', { cancelled: 'cancelled' })
      .groupBy('month')
      .orderBy('month', 'ASC')
      .getRawMany();

    const result: MonthlyRevenuePoint[] = [];
    const cursor = new Date(inicio);
    for (let i = 0; i < months; i++) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      const found = raw.find((r: any) => r.month === key);
      result.push({
        month: key,
        revenue: Number(found?.revenue ?? 0),
        orderCount: Number(found?.orderCount ?? 0),
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return result;
  }

  /**
   * Tarjetas de KPI del dashboard: ventas y pedidos de hoy y del mes en
   * curso vs el mes anterior, más el ticket promedio del mes.
   * Se calculan en una sola consulta con FILTER para evitar carreras entre
   * varias lecturas (la medianoche podría partir una lectura de otra).
   */
  async obtenerResumenKpis(): Promise<ResumenKpis> {
    const ahora = new Date();
    const hoy = new Date(ahora);
    hoy.setHours(0, 0, 0, 0);
    const mesInicio = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const mesAnteriorInicio = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);

    const raw = await this.orderRepo
      .createQueryBuilder('o')
      .select(
        "COALESCE(SUM(o.total) FILTER (WHERE o.created_at >= :hoy AND o.status != :cancelled), 0)",
        'ventasHoy',
      )
      .addSelect(
        "COALESCE(SUM(o.total) FILTER (WHERE o.created_at >= :mesInicio AND o.status != :cancelled), 0)",
        'ventasMes',
      )
      .addSelect(
        "COALESCE(SUM(o.total) FILTER (WHERE o.created_at >= :mesAnteriorInicio AND o.created_at < :mesInicio AND o.status != :cancelled), 0)",
        'ventasMesAnterior',
      )
      .addSelect(
        "COUNT(o.id) FILTER (WHERE o.created_at >= :hoy AND o.status != :cancelled)",
        'ordenesHoy',
      )
      .addSelect(
        "COUNT(o.id) FILTER (WHERE o.created_at >= :mesInicio AND o.status != :cancelled)",
        'ordenesMes',
      )
      .addSelect(
        "COUNT(o.id) FILTER (WHERE o.created_at >= :mesAnteriorInicio AND o.created_at < :mesInicio AND o.status != :cancelled)",
        'ordenesMesAnterior',
      )
      .addSelect(
        "AVG(o.total) FILTER (WHERE o.created_at >= :mesInicio AND o.status IN ('paid', 'shipped', 'delivered', 'refunded'))",
        'ticketPromedioMes',
      )
      .setParameters({ hoy, mesInicio, mesAnteriorInicio, cancelled: 'cancelled' })
      .getRawOne();

    return {
      ventasHoy: Number(raw?.ventasHoy ?? 0),
      ventasMes: Number(raw?.ventasMes ?? 0),
      ventasMesAnterior: Number(raw?.ventasMesAnterior ?? 0),
      ordenesHoy: Number(raw?.ordenesHoy ?? 0),
      ordenesMes: Number(raw?.ordenesMes ?? 0),
      ordenesMesAnterior: Number(raw?.ordenesMesAnterior ?? 0),
      ticketPromedioMes: Number(raw?.ticketPromedioMes ?? 0),
    };
  }

  /**
   * Top categorías de productos vendidos. Aprovecha que todos los
   * microservicios comparten la misma base de datos: hace JOIN contra
   * products.categoria para agrupar las ventas por categoría.
   */
  async obtenerTopCategorias(limit: number): Promise<TopCategory[]> {
    const raw: any[] = await this.itemRepo.manager.query(
      `SELECT COALESCE(p.categoria, 'Sin categoría') AS categoria,
              SUM(oi.quantity) AS "totalVendido",
              SUM(oi.price * oi.quantity) AS ingresos,
              COUNT(DISTINCT o.id) AS ordenes
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id AND o.status <> $1
         LEFT JOIN products p ON p.id = oi.product_id
        GROUP BY 1
        ORDER BY "totalVendido" DESC
        LIMIT $2`,
      ['cancelled', limit],
    );

    return raw.map((r: any) => ({
      categoria: r.categoria || 'Sin categoría',
      totalVendido: Number(r.totalVendido),
      ingresos: Number(r.ingresos),
      ordenes: Number(r.ordenes),
    }));
  }

  /** Registra un evento del embudo de conversión enviado por el frontend. */
  async registrarEvento(dto: {
    evento: string;
    sessionId?: string;
    userId?: number;
    path?: string;
  }): Promise<void> {
    if (!FUNNEL_EVENT_TYPES.includes(dto.evento as FunnelEventType)) {
      throw new BadRequestException(`Evento de embudo inválido: "${dto.evento}"`);
    }
    await this.funnelRepo.save(
      this.funnelRepo.create({
        eventType: dto.evento as FunnelEventType,
        sessionId: dto.sessionId ?? null,
        userId: dto.userId ?? null,
        path: dto.path ?? null,
      }),
    );
  }

  /**
   * Embudo de conversión visitas → carrito → checkout → compra del período.
   * Las primeras etapas vienen del registro de eventos del frontend; la
   * compra se deriva de las órdenes pagadas como fuente confiable.
   */
  async obtenerEmbudo(dias: number): Promise<EmbudoConversion> {
    const desde = new Date();
    desde.setDate(desde.getDate() - dias);
    desde.setHours(0, 0, 0, 0);

    const contar = (tipo: FunnelEventType) =>
      this.funnelRepo.count({ where: { eventType: tipo, createdAt: MoreThanOrEqual(desde) } });

    const [visitas, carrito, checkout, compraRaw] = await Promise.all([
      contar('visit'),
      contar('cart'),
      contar('checkout'),
      this.orderRepo
        .createQueryBuilder('o')
        .select('COUNT(o.id)', 'count')
        .where('o.created_at >= :desde', { desde })
        .andWhere('o.status IN (:...statuses)', { statuses: ['paid', 'shipped', 'delivered'] })
        .getRawOne(),
    ]);

    const compra = Number(compraRaw?.count ?? 0);
    const porcentaje = (desdeEtapa: number, hastaEtapa: number): number =>
      desdeEtapa > 0 ? Math.round((hastaEtapa / desdeEtapa) * 1000) / 10 : 0;

    return {
      visitas,
      carrito,
      checkout,
      compra,
      tasaVisitaCarrito: porcentaje(visitas, carrito),
      tasaCarritoCheckout: porcentaje(carrito, checkout),
      tasaCheckoutCompra: porcentaje(checkout, compra),
    };
  }

  /**
   * Métricas de envío y entrega del período: volumen por tipo de envío,
   * backlog (pendientes de enviar y en tránsito) y tiempos de entrega.
   * Los tiempos solo se promedian sobre órdenes ya enviadas/entregadas,
   * para no mezclar el backlog con los pedidos que aún no salieron.
   */
  async obtenerMetricasEnvio(days: number): Promise<MetricasEnvio> {
    const dias = Math.min(Math.max(Number(days) || 30, 1), 365);
    const desde = new Date();
    desde.setDate(desde.getDate() - dias);
    desde.setHours(0, 0, 0, 0);

    const [resumen, tiposRaw, localidadesRaw] = await Promise.all([
      this.orderRepo
        .createQueryBuilder('o')
        .select('COUNT(*)', 'pedidos')
        .addSelect('COUNT(*) FILTER (WHERE o.shipped_at IS NOT NULL)', 'enviados')
        .addSelect('COUNT(*) FILTER (WHERE o.delivered_at IS NOT NULL)', 'entregados')
        .addSelect(
          "COUNT(*) FILTER (WHERE o.status = 'shipped' AND o.delivered_at IS NULL)",
          'enTransito',
        )
        .addSelect(
          "COUNT(*) FILTER (WHERE o.status = 'paid' AND o.shipped_at IS NULL)",
          'pendientesEnvio',
        )
        .addSelect(
          "COUNT(*) FILTER (WHERE o.status = 'paid' AND o.shipped_at IS NULL AND o.created_at < NOW() - INTERVAL '48 hours')",
          'pendientesEnvio48h',
        )
        .addSelect('COALESCE(SUM(o.shipping_cost), 0)', 'ingresoEnvio')
        .addSelect('COUNT(*) FILTER (WHERE o.free_shipping)', 'pedidosEnvioGratis')
        .addSelect(
          `percentile_cont(0.5) WITHIN GROUP (
             ORDER BY EXTRACT(EPOCH FROM (o.delivered_at - o.shipped_at)) / 86400
           ) FILTER (WHERE o.delivered_at IS NOT NULL AND o.shipped_at IS NOT NULL)`,
          'medianaEntregaDias',
        )
        .where('o.created_at >= :desde', { desde })
        .andWhere('o.status != :cancelled', { cancelled: 'cancelled' })
        .getRawOne(),

      this.orderRepo
        .createQueryBuilder('o')
        .select(
          `COALESCE(jsonb_extract_path_text(o.direccion_envio, 'metodoEnvio'), o.tipo_envio, 'domicilio')`,
          'tipo',
        )
        .addSelect('COUNT(*)', 'pedidos')
        .where('o.created_at >= :desde', { desde })
        .andWhere('o.status != :cancelled', { cancelled: 'cancelled' })
        .groupBy('tipo')
        .orderBy('"pedidos"', 'DESC')
        .getRawMany(),

      this.orderRepo
        .createQueryBuilder('o')
        .select(
          `COALESCE(
             jsonb_extract_path_text(o.direccion_envio, 'municipio'),
             jsonb_extract_path_text(o.direccion_envio, 'ciudad'),
             'Sin localidad'
           )`,
          'localidad',
        )
        .addSelect('COUNT(*)', 'pedidos')
        .addSelect('COUNT(*) FILTER (WHERE o.shipped_at IS NOT NULL)', 'enviados')
        .addSelect('COUNT(*) FILTER (WHERE o.delivered_at IS NOT NULL)', 'entregados')
        .addSelect(
          `percentile_cont(0.5) WITHIN GROUP (
             ORDER BY EXTRACT(EPOCH FROM (o.delivered_at - o.shipped_at)) / 86400
           ) FILTER (WHERE o.delivered_at IS NOT NULL AND o.shipped_at IS NOT NULL)`,
          'diasEntrega',
        )
        .where('o.created_at >= :desde', { desde })
        .andWhere('o.status != :cancelled', { cancelled: 'cancelled' })
        .groupBy('localidad')
        .orderBy('"pedidos"', 'DESC')
        .getRawMany(),
    ]);

    const enviados = Number(resumen?.enviados ?? 0);
    const entregados = Number(resumen?.entregados ?? 0);

    return {
      pedidos: Number(resumen?.pedidos ?? 0),
      enTransito: Number(resumen?.enTransito ?? 0),
      entregados,
      pendientesEnvio: Number(resumen?.pendientesEnvio ?? 0),
      pendientesEnvio48h: Number(resumen?.pendientesEnvio48h ?? 0),
      tasaEntrega: this.calcularPorcentaje(entregados, enviados),
      medianaEntregaDias: this.aDias(resumen?.medianaEntregaDias),
      ingresoEnvio: Number(resumen?.ingresoEnvio ?? 0),
      pedidosEnvioGratis: Number(resumen?.pedidosEnvioGratis ?? 0),
      porTipo: (tiposRaw ?? []).map((r: any) => ({
        tipo: r.tipo || 'domicilio',
        pedidos: Number(r.pedidos ?? 0),
      })),
      porLocalidad: (localidadesRaw ?? []).map((r: any) => {
        const enviadosLocalidad = Number(r.enviados ?? 0);
        const entregadosLocalidad = Number(r.entregados ?? 0);
        return {
          localidad: r.localidad || 'Sin localidad',
          pedidos: Number(r.pedidos ?? 0),
          enviados: enviadosLocalidad,
          entregados: entregadosLocalidad,
          tasaEntrega: this.calcularPorcentaje(entregadosLocalidad, enviadosLocalidad),
          diasEntrega: this.aDias(r.diasEntrega),
        };
      }),
    };
  }

  private calcularPorcentaje(parte: number, total: number): number {
    return total > 0 ? this.redondear((parte / total) * 100) : 0;
  }

  private aDias(valor: unknown): number | null {
    return valor === null || valor === undefined ? null : this.redondear(Number(valor));
  }

  private redondear(valor: number, decimales = 1): number {
    const factor = 10 ** decimales;
    return Math.round(valor * factor) / factor;
  }
}
