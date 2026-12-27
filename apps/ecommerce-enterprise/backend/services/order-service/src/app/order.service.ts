import { Injectable, Logger, NotFoundException, ConflictException, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { Order, OrderStatus } from './order.entity';
import { OrderItem } from './order-item.entity';
import { Coupon } from './coupon.entity';
import { CouponUsage } from './coupon-usage.entity';
import { CouponService, CuponValidado } from './coupon.service';
import { OutboxService } from '@project/outbox';
import { EventChannels } from '@project/redis';
import { OrderStatusHistory } from './order-status-history.entity';

export interface ItemOrden {
  productId: number;
  quantity: number;
  price: number;
  nombre?: string;
}

export interface OpcionesReactivacion {
  force?: boolean;
  reason?: string;
}

/** Estado del envío tal como se expone en la página pública de seguimiento. */
export type EstadoPublicoEnvio =
  | 'en_preparacion'
  | 'en_camino'
  | 'entregado'
  | 'cancelado'
  | 'reembolsado';

/**
 * Vista pública del seguimiento. Sólo incluye lo necesario para que el cliente
 * sepa dónde está su paquete: nunca email, dirección, importes ni id interno.
 */
export interface SeguimientoPublico {
  codigo: string;
  estado: EstadoPublicoEnvio;
  transportista: string | null;
  fechaEnvio: Date | null;
  fechaEntrega: Date | null;
  actualizadoEl: Date;
}

/**
 * Estados desde los que se puede reactivar/confirmar el pago de una orden
 * atascada. `pending` es un valor legacy que algunas órdenes antiguas
 * conservaron y no está en el mapa general de transiciones.
 */
const ESTADOS_REACTIVABLES = ['cancelled', 'pending', 'pending_verification', 'confirmed'] as const;
type EstadoReactivable = (typeof ESTADOS_REACTIVABLES)[number];

/** `2026-12-16` (input de fecha del panel) sin hora: significa el día completo. */
const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function esFechaSinHora(valor: string): boolean {
  return SOLO_FECHA.test(valor.trim());
}

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(OrderStatusHistory)
    private readonly historyRepo: Repository<OrderStatusHistory>,
    private readonly dataSource: DataSource,
    private readonly outboxService: OutboxService,
    private readonly couponService: CouponService,
    private readonly config: ConfigService,
  ) {}

  async count(): Promise<number> {
    return this.orderRepo.count();
  }

  async obtenerTodas(
    userId?: number,
    page?: number,
    limit?: number,
    filtros?: { status?: string; from?: string; to?: string; q?: string },
  ): Promise<{ data: Order[]; total: number; page: number; limit: number }> {
    const qb = this.orderRepo
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.items', 'items')
      .orderBy('o.id', 'DESC');

    if (userId) qb.andWhere('o.user_id = :userId', { userId });
    if (filtros?.status && filtros.status !== 'all') {
      qb.andWhere('o.status = :status', { status: filtros.status });
    }
    // Una fecha sin hora se interpreta como el día completo: `to=2026-12-31`
    // incluye lo vendido durante el 31, no sólo hasta su medianoche.
    if (filtros?.from) {
      const desde = filtros.from.trim();
      qb.andWhere(
        esFechaSinHora(desde) ? 'o.created_at >= CAST(:from AS date)' : 'o.created_at >= :from',
        { from: desde },
      );
    }
    if (filtros?.to) {
      const hasta = filtros.to.trim();
      qb.andWhere(
        esFechaSinHora(hasta)
          ? "o.created_at < CAST(:to AS date) + INTERVAL '1 day'"
          : 'o.created_at <= :to',
        { to: hasta },
      );
    }
    // Buscador del panel: número de orden, cliente, nombre o email. El join a
    // `users` es el mismo patrón que usa AnalyticsService para leer esa tabla.
    if (filtros?.q) {
      const qLike = `%${filtros.q.replace(/[\\%_]/g, c => `\\${c}`)}%`;
      qb.leftJoin('users', 'u', 'u.id = o.user_id');
      qb.andWhere(
        `(o.id::text LIKE :qLike
          OR o.user_id::text LIKE :qLike
          OR u.email ILIKE :qLike
          OR u.nombre ILIKE :qLike
          OR (u.nombre || ' ' || COALESCE(u.apellido, '')) ILIKE :qLike)`,
        { qLike },
      );
    }

    if (page && limit) {
      qb.skip((page - 1) * limit).take(limit);
    } else if (limit) {
      qb.take(limit);
    }

    const [data, total] = await qb.getManyAndCount();
    return { data, total, page: page ?? 1, limit: limit ?? total };
  }

  /**
   * Exporta órdenes a CSV.
   * - tipo 'ventas': todas las órdenes pagadas o posteriores (ventas reales).
   * - tipo 'facturas': órdenes con pago completado (facturables), incluye tracking.
   * - tipo 'todos': todos los pedidos sin filtrar por estado (incluye borradores y cancelados).
   */
  async exportarCsv(tipo: 'ventas' | 'facturas' | 'todos'): Promise<string> {
    const estadosFactura: OrderStatus[] = ['paid', 'shipped', 'delivered', 'refunded'];
    const estadosVenta: OrderStatus[] = ['paid', 'shipped', 'delivered', 'refunded'];
    const where = tipo === 'todos'
      ? {}
      : { status: In(tipo === 'facturas' ? estadosFactura : estadosVenta) };
    const ordenes = await this.orderRepo.find({
      where,
      relations: ['items'],
      order: { createdAt: 'DESC' },
    });

    const esc = (v: unknown): string => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const f2 = (n: number) => Number(n).toFixed(2);
    const fecha = (d: Date) => d?.toISOString() ?? '';

    const cabecera = [
      'id', 'fecha', 'cliente_id', 'estado', 'metodo_pago', 'productos',
      'subtotal', 'descuento', 'costo_envio', 'total', 'moneda',
      'tracking', 'mensajeria', 'enviada_el',
    ].join(',');

    const filas = ordenes.map(o => [
      o.id,
      fecha(o.createdAt),
      o.userId,
      o.status,
      o.metodoPago ?? '',
      (o.items ?? []).map(i => `${i.nombre || 'Producto #' + i.productId} x${i.quantity}`).join(' | '),
      f2(Number(o.subtotal)),
      f2(Number(o.discountAmount)),
      f2(Number(o.shippingCost ?? 0)),
      f2(Number(o.total)),
      o.currency,
      o.trackingNumber ?? '',
      o.carrier ?? '',
      fecha(o.shippedAt),
    ].map(esc).join(','));

    return [cabecera, ...filas].join('\n');
  }

  async obtenerPorId(id: number): Promise<Order> {
    const orden = await this.orderRepo.findOne({
      where: { id },
      relations: ['items'],
    });
    if (!orden) throw new NotFoundException(`Orden #${id} no encontrada`);
    return orden;
  }

  async obtenerPorIdYUserId(id: number, userId: number): Promise<Order> {
    const orden = await this.orderRepo.findOne({
      where: { id, userId },
      relations: ['items'],
    });
    if (!orden) throw new NotFoundException(`Orden #${id} no encontrada o sin permisos`);
    return orden;
  }

  async crear(dto: { items: ItemOrden[]; userId: number; currency?: string; direccionEnvio?: Record<string, unknown>; metodoPago?: string; notas?: string; couponCode?: string; discountPercent?: number; discountAmount?: number; freeShipping?: boolean; tipoEnvio?: string; puntoRecogidaId?: number; shippingCost?: number; idempotencyKey?: string }): Promise<Order> {
    const idempotencyKey = dto.idempotencyKey?.trim() || null;

    // 1. Misma clave = misma compra. Se consulta ANTES de validar el cupón
    // (el primer intento ya consumió el uso) y antes de cualquier cálculo.
    if (idempotencyKey) {
      const existente = await this.buscarPorIdempotencia(dto.userId, idempotencyKey);
      if (existente) {
        if (existente.status === 'cancelled' || existente.status === 'refunded') {
          // Reutilizarla cobraría una orden muerta: el cliente debe iniciar
          // un checkout nuevo (el frontend rota la clave y reintenta).
          throw new ConflictException({
            statusCode: 409,
            code: 'ORDER_IDEMPOTENCY_STALE',
            orderId: existente.id,
            message: `Esta compra ya generó la orden #${existente.id}, que está ${existente.status}. Inicia un checkout nuevo para volver a comprar.`,
          });
        }
        this.logger.log(
          `Idempotencia: la clave ${idempotencyKey} reutiliza la orden #${existente.id} (${existente.status})`,
        );
        return existente;
      }
    }

    const subtotal = dto.items.reduce((sum, item) => sum + item.price * item.quantity, 0);

    // El descuento SIEMPRE se calcula en el servidor validando el cupón real.
    // Los valores de descuento enviados por el cliente se ignoran: confiar en
    // ellos permitía descuentos inventados y totales negativos.
    let discountPercent = 0;
    let discountAmount = 0;
    let freeShipping = false;
    let cuponValidado: CuponValidado | null = null;

    if (dto.couponCode) {
      cuponValidado = await this.couponService.validarCupon(dto.couponCode, subtotal, dto.userId);
      discountPercent = cuponValidado.discountPercent;
      discountAmount = Math.round(subtotal * discountPercent) / 100;
      freeShipping = cuponValidado.freeShipping;

      if (dto.discountAmount !== undefined && Math.abs(Number(dto.discountAmount) - discountAmount) > 0.01) {
        this.logger.warn(
          `Orden con cupón "${cuponValidado.code}": el cliente envió discountAmount=${dto.discountAmount} pero el servidor calculó ${discountAmount} — se usa el valor del servidor`,
        );
      }
    } else if (dto.discountAmount || dto.discountPercent || dto.freeShipping) {
      this.logger.warn(
        'Orden recibida con datos de descuento pero sin código de cupón — valores del cliente ignorados',
      );
    }

    // El costo de envío lo cotiza el cliente, pero la API re-cotiza en el gateway
    // y el envío gratis lo decide el cupón validado en el servidor.
    const shippingCost = cuponValidado?.freeShipping
      ? 0
      : Math.max(0, Math.round(Number(dto.shippingCost ?? 0) * 100) / 100);

    // El total debe coincidir con lo que cobra el pago (subtotal - descuento + envío);
    // excluir el envío hacía que el cobro y el registro divergieran. Redondeo a 2 decimales.
    const total = Math.max(0, Math.round((subtotal - discountAmount + shippingCost) * 100) / 100);
    const currency = dto.currency || 'CUP';

    // Usar queryRunner para transacción atómica
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const orden = queryRunner.manager.create(Order, {
        userId: dto.userId,
        total,
        subtotal,
        currency,
        status: 'draft',
        direccionEnvio: dto.direccionEnvio || null,
        tipoEnvio: dto.tipoEnvio || 'domicilio',
        puntoRecogidaId: dto.puntoRecogidaId || null,
        metodoPago: dto.metodoPago || null,
        notas: dto.notas || null,
        couponCode: cuponValidado?.code ?? null,
        discountPercent,
        discountAmount,
        freeShipping,
        shippingCost,
        idempotencyKey,
      });
      await queryRunner.manager.save(orden);

      const items = dto.items.map(item =>
        queryRunner.manager.create(OrderItem, {
          orderId: orden.id,
          productId: item.productId,
          nombre: item.nombre ?? null,
          price: item.price,
          quantity: item.quantity,
          currency,
        }),
      );
      await queryRunner.manager.save(items);

      // Incrementar el contador de usos del cupón dentro de la misma transacción.
      // El UPDATE condicional cierra la race condition del límite de usos.
      if (cuponValidado) {
        const resultadoCupon = await queryRunner.manager
          .createQueryBuilder()
          .update(Coupon)
          .set({ usedCount: () => 'used_count + 1' })
          .where('id = :id AND (usage_limit IS NULL OR used_count < usage_limit)', {
            id: cuponValidado.id,
          })
          .execute();

        if ((resultadoCupon.affected ?? 0) === 0) {
          throw new BadRequestException(
            `Cupón "${cuponValidado.code}" ha alcanzado el límite de usos`,
          );
        }

        // Registrar uso por usuario dentro de la misma transacción
        await queryRunner.manager
          .createQueryBuilder()
          .insert()
          .into(CouponUsage)
          .values({ userId: dto.userId, couponId: cuponValidado.id, orderId: orden.id })
          .execute();
      }

      // Guardar evento outbox dentro de la misma transacción para garantizar
      // consistencia: si la transacción falla, el evento no se publica.
      await this.outboxService.guardarTransaccional(queryRunner, 'order.created', {
        orderId: orden.id,
        ordenId: orden.id,
        items: dto.items.map(i => ({
          productId: i.productId,
          quantity: i.quantity,
          price: i.price,
        })),
        total,
      });

      await queryRunner.commitTransaction();
      orden.items = items;
      return orden;
    } catch (error: any) {
      await queryRunner.rollbackTransaction();
      // Dos altas concurrentes con la misma clave: el índice único decide y
      // la perdedora devuelve la orden que ganó (nunca un 500).
      if (idempotencyKey && this.esViolacionDeIdempotencia(error)) {
        const existente = await this.buscarPorIdempotencia(dto.userId, idempotencyKey);
        if (existente) {
          this.logger.log(`Idempotencia: la orden #${existente.id} ganó la carrera concurrente`);
          return existente;
        }
      }
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /** Orden ya creada con esta clave de idempotencia y este usuario. */
  private async buscarPorIdempotencia(userId: number, idempotencyKey: string): Promise<Order | null> {
    return this.orderRepo.findOne({
      where: { userId, idempotencyKey },
      relations: ['items'],
    });
  }

  /** ¿El error de PostgreSQL viene del índice único de idempotencia de órdenes? */
  private esViolacionDeIdempotencia(error: any): boolean {
    if (error?.code !== '23505') return false;
    const contexto = `${error?.constraint ?? ''} ${error?.detail ?? ''} ${error?.message ?? ''}`;
    return contexto.includes('ux_orders_user_idempotency') || contexto.includes('idempotency_key');
  }

  async actualizarEstado(
    id: number,
    status: string,
    outboxEvent?: { canal: string; payload: object },
    responsable?: { userId?: number; userName?: string },
  ): Promise<Order> {
    const orden = await this.obtenerPorId(id);
    const estadoAnterior = orden.status;

    // Idempotencia: los eventos de pago pueden duplicarse (webhook + polling +
    // verificación bajo demanda). Repetir el mismo estado no es un error.
    if (String(estadoAnterior) === status) {
      this.logger.log(`Orden #${id} ya está en estado ${status} — sin cambios`);
      return orden;
    }

    const transiciones: Record<string, string[]> = {
      draft: ['confirmed', 'cancelled'],
      pending: ['confirmed', 'paid', 'cancelled'],
      confirmed: ['paid', 'shipped', 'cancelled'],
      pending_verification: ['paid', 'cancelled'],
      paid: ['shipped', 'cancelled', 'refunded'],
      shipped: ['delivered', 'cancelled', 'refunded'],
      delivered: ['refunded'],
      cancelled: [],
      refunded: [],
    };
    if (!transiciones[orden.status]?.includes(status)) {
      throw new ConflictException(`Transición ${orden.status} → ${status} no válida`);
    }

    // Invariante del envío: 'shipped' exige datos de logística (guía, URL,
    // fecha). Quien pide el estado por el endpoint genérico (desplegable o
    // llamada directa a la API) se delega al flujo de envío: así no se
    // crean órdenes "Enviada" fantasma sin rastreo posible.
    if (status === 'shipped' && !orden.shippedAt) {
      return this.enviarOrden(id, {}, responsable);
    }

    if (outboxEvent) {
      const qr = this.dataSource.createQueryRunner();
      await qr.connect();
      await qr.startTransaction();
      try {
        orden.status = status as OrderStatus;
        await qr.manager.save(orden);
        try {
          await this.registrarHistorialTransaccional(qr.manager, id, estadoAnterior, status, responsable);
        } catch (historyError) {
          this.logger.warn(
            `No se pudo registrar historial para orden #${id}: ${(historyError as Error).message}. Estado actualizado igual.`,
          );
        }
        await this.outboxService.guardarTransaccional(qr, outboxEvent.canal, outboxEvent.payload);
        await qr.commitTransaction();
      } catch (error) {
        await qr.rollbackTransaction();
        throw error;
      } finally {
        await qr.release();
      }
    } else {
      const qr = this.dataSource.createQueryRunner();
      await qr.connect();
      await qr.startTransaction();
      try {
        orden.status = status as OrderStatus;
        await qr.manager.save(orden);
        try {
          await this.registrarHistorialTransaccional(qr.manager, id, estadoAnterior, status, responsable);
        } catch (historyError) {
          this.logger.warn(
            `No se pudo registrar historial para orden #${id}: ${(historyError as Error).message}. Estado actualizado igual.`,
          );
        }
        await qr.commitTransaction();
      } catch (error) {
        await qr.rollbackTransaction();
        throw error;
      } finally {
        await qr.release();
      }
    }

    return orden;
  }

  /**
   * Registra una entrada en el historial de estados de la orden.
   * Se ejecuta dentro de la transacción del cambio de estado para que el
   * historial y el estado nunca queden desincronizados.
   */
  private async registrarHistorialTransaccional(
    manager: {
      create: (entity: unknown, data: Record<string, unknown>) => unknown;
      save: (entity: unknown) => Promise<unknown>;
    },
    orderId: number,
    fromStatus: string,
    toStatus: string,
    responsable?: { userId?: number; userName?: string },
  ): Promise<void> {
    const entrada = (manager.create as any)(OrderStatusHistory, {
      orderId,
      fromStatus,
      toStatus,
      userId: responsable?.userId ?? null,
      userName: responsable?.userName ?? null,
      timestamp: new Date(),
    });
    await (manager.save as any)(entrada);
  }

  /**
   * Devuelve el historial de estados de una orden, del más reciente al más antiguo.
   */
  async obtenerHistorial(orderId: number): Promise<OrderStatusHistory[]> {
    return this.historyRepo.find({
      where: { orderId },
      order: { timestamp: 'DESC', id: 'DESC' },
    });
  }

  /**
   * Datos de contacto del cliente para las notificaciones de eventos de orden.
   *
   * Todos los microservicios comparten la misma BD (DB_NAME=ecommerce, schema
   * public), así que leemos `users` directamente con una query raw sin registrar
   * la entidad del gateway. Devuelve null si el usuario no existe.
   */
  async obtenerDatosCliente(userId: number): Promise<{
    email: string;
    nombre: string;
    notificacionesEmail: boolean;
  } | null> {
    try {
      const rows = await this.dataSource.query(
        'SELECT email, nombre, notificaciones_email FROM users WHERE id = $1',
        [userId],
      );
      const fila = rows?.[0] as
        | { email: string; nombre: string; notificaciones_email: boolean }
        | undefined;
      if (!fila) {
        this.logger.warn(`Usuario #${userId} no encontrado al publicar evento de orden`);
        return null;
      }
      return {
        email: fila.email,
        nombre: fila.nombre,
        notificacionesEmail: fila.notificaciones_email !== false,
      };
    } catch (error) {
      this.logger.warn(
        `No se pudieron leer los datos del usuario #${userId}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  /**
   * Consulta pública del seguimiento por número de guía.
   *
   * No requiere autenticación: el número de guía actúa como secreto compartido.
   * La respuesta se limita a estado y fechas para no filtrar datos del cliente.
   */
  async obtenerSeguimientoPublico(codigo: string): Promise<SeguimientoPublico> {
    const guia = this.normalizarGuia(codigo);
    if (!guia || !/^[A-Z0-9][A-Z0-9-]{3,99}$/.test(guia)) {
      throw new NotFoundException('Número de guía no encontrado');
    }

    const orden = await this.orderRepo.findOne({ where: { trackingNumber: guia } });
    if (!orden) {
      throw new NotFoundException('Número de guía no encontrado');
    }

    return {
      codigo: orden.trackingNumber as string,
      estado: this.estadoPublico(orden.status),
      transportista: orden.carrier,
      fechaEnvio: orden.shippedAt,
      fechaEntrega: orden.deliveredAt,
      actualizadoEl: orden.updatedAt,
    };
  }

  /** Traduce el estado interno de la orden al vocabulario del seguimiento. */
  private estadoPublico(status: OrderStatus): EstadoPublicoEnvio {
    switch (status) {
      case 'shipped':
        return 'en_camino';
      case 'delivered':
        return 'entregado';
      case 'cancelled':
        return 'cancelado';
      case 'refunded':
        return 'reembolsado';
      default:
        return 'en_preparacion';
    }
  }

  /** Normaliza la guía: sin espacios y en mayúsculas (la URL y la BD usan el mismo valor). */
  private normalizarGuia(valor?: string | null): string | null {
    const limpio = valor?.trim().toUpperCase();
    return limpio ? limpio : null;
  }

  /**
   * Genera una guía propia cuando el admin no tiene una de una mensajería real.
   * La secuencia de PostgreSQL garantiza unicidad sin bloquear la tabla.
   */
  private async generarNumeroGuia(): Promise<string> {
    const filas = await this.dataSource.query(
      'SELECT nextval(\'order_tracking_seq\') AS secuencia',
    );
    const secuencia = Number(filas?.[0]?.secuencia ?? 0);
    if (!Number.isFinite(secuencia) || secuencia <= 0) {
      throw new InternalServerErrorException('No se pudo generar el número de guía');
    }
    const anio = new Date().getFullYear();
    return `SP-${anio}-${String(secuencia).padStart(6, '0')}`;
  }

  /** URL pública de seguimiento dentro de la propia app (sin courier externo). */
  private urlRastreoPublica(codigo: string): string {
    const base = this.config
      .get<string>('FRONTEND_URL', 'http://localhost:4200')
      .replace(/\/+$/, '');
    return `${base}/rastreo/${encodeURIComponent(codigo)}`;
  }

  /**
   * Envía la orden: registra datos de logística (número de tracking, mensajería,
   * costo de envío) y transiciona el estado a 'shipped'. Publica order.shipped
   * transaccionalmente vía Outbox para que los consumidores (notificaciones,
   * auditoría) reaccionen al envío.
   *
   * Si no se recibe número de guía se genera uno propio (SP-AAAA-NNNNNN) y, si
   * no se recibe URL de rastreo, se construye la página pública de seguimiento.
   */
  async enviarOrden(
    id: number,
    info: { trackingNumber?: string; carrier?: string; trackingUrl?: string; shippingCost?: number },
    responsable?: { userId?: number; userName?: string },
  ): Promise<Order> {
    const orden = await this.obtenerPorId(id);

    if (orden.status !== 'paid' && orden.status !== 'confirmed') {
      throw new ConflictException(`No se puede enviar una orden en estado ${orden.status}`);
    }

    const estadoAnterior = orden.status;
    const numeroGuia =
      this.normalizarGuia(info.trackingNumber) ??
      this.normalizarGuia(orden.trackingNumber) ??
      await this.generarNumeroGuia();
    orden.trackingNumber = numeroGuia;
    orden.carrier = info.carrier?.trim() || orden.carrier || null;
    orden.trackingUrl =
      info.trackingUrl?.trim() || orden.trackingUrl || this.urlRastreoPublica(numeroGuia);
    if (info.shippingCost !== undefined) {
      orden.shippingCost = Number(info.shippingCost);
    }
    orden.shippedAt = new Date();
    orden.status = 'shipped';

    // Los datos del cliente se resuelven antes de la transacción: el consumidor
    // (notification-service) necesita el email para avisar el envío.
    const cliente = await this.obtenerDatosCliente(orden.userId);

    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      await qr.manager.save(orden);
      try {
        await this.registrarHistorialTransaccional(qr.manager, orden.id, estadoAnterior, 'shipped', responsable);
      } catch (historyError) {
        this.logger.warn(
          `No se pudo registrar historial para orden #${orden.id}: ${(historyError as Error).message}. Estado actualizado igual.`,
        );
      }
      await this.outboxService.guardarTransaccional(qr, EventChannels.ORDER_SHIPPED, {
        orderId: orden.id,
        trackingNumber: orden.trackingNumber,
        trackingUrl: orden.trackingUrl,
        carrier: orden.carrier,
        userId: orden.userId,
        email: cliente?.email,
        nombre: cliente?.nombre,
        notificacionesEmail: cliente?.notificacionesEmail,
      });
      await qr.commitTransaction();
    } catch (error) {
      await qr.rollbackTransaction();
      throw error;
    } finally {
      await qr.release();
    }

    this.logger.log(`Orden #${orden.id} enviada (tracking=${orden.trackingNumber ?? '—'})`);
    return orden;
  }

  /**
   * Marca la orden como entregada: registra la fecha de entrega y transiciona
   * el estado a 'delivered'. Publica order.delivered transaccionalmente.
   */
  async entregarOrden(id: number, responsable?: { userId?: number; userName?: string }): Promise<Order> {
    const orden = await this.obtenerPorId(id);

    if (orden.status !== 'shipped') {
      throw new ConflictException(`No se puede entregar una orden en estado ${orden.status}`);
    }

    const estadoAnterior = orden.status;
    orden.deliveredAt = new Date();
    orden.status = 'delivered';

    const cliente = await this.obtenerDatosCliente(orden.userId);

    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      await qr.manager.save(orden);
      try {
        await this.registrarHistorialTransaccional(qr.manager, orden.id, estadoAnterior, 'delivered', responsable);
      } catch (historyError) {
        this.logger.warn(
          `No se pudo registrar historial para orden #${orden.id}: ${(historyError as Error).message}. Estado actualizado igual.`,
        );
      }
      await this.outboxService.guardarTransaccional(qr, EventChannels.ORDER_DELIVERED, {
        orderId: orden.id,
        userId: orden.userId,
        trackingNumber: orden.trackingNumber,
        email: cliente?.email,
        nombre: cliente?.nombre,
        notificacionesEmail: cliente?.notificacionesEmail,
      });
      await qr.commitTransaction();
    } catch (error) {
      await qr.rollbackTransaction();
      throw error;
    } finally {
      await qr.release();
    }

    this.logger.log(`Orden #${orden.id} marcada como entregada`);
    return orden;
  }

  /**
   * Reactiva una orden atascada cuyo pago fue verificado en EnZona (o forzado
   * manualmente por un admin). Transiciona el estado a `confirmed`; el saga
   * PagoCompletadoEvent completa `confirmed → paid` cuando payment-service
   * publica payment.completed.
   *
   * No usa el mapa general de transiciones: `cancelled` es terminal a propósito
   * y estados legacy como `pending` no están en el mapa. La reactivación es un
   * caso excepcional con verificación externa (u override auditado).
   */
  async reactivarOrden(
    id: number,
    responsable?: { userId?: number; userName?: string },
    opciones?: OpcionesReactivacion,
  ): Promise<Order> {
    const orden = await this.obtenerPorId(id);
    const estadoAnterior = String(orden.status);

    // Idempotencia: la verificación bajo demanda del pago pudo haber movido la
    // orden a paid entre el paso de verificación y este endpoint.
    if (estadoAnterior === 'paid') {
      this.logger.log(`Orden #${orden.id} ya está pagada — reactivación idempotente`);
      return orden;
    }

    if (!ESTADOS_REACTIVABLES.includes(estadoAnterior as EstadoReactivable)) {
      throw new ConflictException(
        `No se puede reactivar una orden en estado ${orden.status}. ` +
          `Estados permitidos: ${ESTADOS_REACTIVABLES.join(', ')}.`,
      );
    }

    // Si ya está confirmada (p. ej. reintento tras un fallo al completar el
    // pago), no se repite la transición: el pago completado la pasará a paid.
    if (estadoAnterior === 'confirmed') {
      this.logger.log(`Orden #${orden.id} ya estaba confirmada — se omite la transición de reactivación`);
      return orden;
    }

    orden.status = 'confirmed';

    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      await qr.manager.save(orden);
      try {
        await this.registrarHistorialTransaccional(qr.manager, orden.id, estadoAnterior, 'confirmed', responsable);
      } catch (historyError) {
        this.logger.warn(
          `No se pudo registrar historial para orden #${orden.id}: ${(historyError as Error).message}. Estado actualizado igual.`,
        );
      }
      await qr.commitTransaction();
    } catch (error) {
      await qr.rollbackTransaction();
      throw error;
    } finally {
      await qr.release();
    }

    this.logger.log(
      `Orden #${orden.id} reactivada (${estadoAnterior} → confirmed) por ` +
        `${responsable?.userName ?? responsable?.userId ?? 'desconocido'}` +
        (opciones?.force ? ` [override manual: ${opciones.reason ?? 'sin motivo'}]` : ''),
    );
    return orden;
  }

  /**
   * Revierte una reactivación fallida al estado que tenía la orden antes de
   * intentarla. Necesario porque el mapa general no permite volver de
   * `confirmed` a estados como `pending` o `pending_verification`.
   */
  async revertirReactivacion(
    id: number,
    estadoOriginal: string,
    responsable?: { userId?: number; userName?: string },
  ): Promise<Order> {
    if (!estadoOriginal) {
      throw new ConflictException('Falta el estado original para revertir la reactivación');
    }

    const orden = await this.obtenerPorId(id);
    const estadoAnterior = String(orden.status);
    if (estadoAnterior === estadoOriginal) return orden;

    orden.status = estadoOriginal as OrderStatus;

    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      await qr.manager.save(orden);
      try {
        await this.registrarHistorialTransaccional(qr.manager, orden.id, estadoAnterior, estadoOriginal, responsable);
      } catch (historyError) {
        this.logger.warn(
          `No se pudo registrar historial de rollback para orden #${orden.id}: ${(historyError as Error).message}.`,
        );
      }
      await qr.commitTransaction();
    } catch (error) {
      await qr.rollbackTransaction();
      throw error;
    } finally {
      await qr.release();
    }

    this.logger.warn(`Orden #${orden.id} revertida a ${estadoOriginal} tras fallo de reactivación`);
    return orden;
  }

  /**
   * Cron que cancela órdenes en estado 'draft' con más de 30 minutos de antigüedad.
   * Se ejecuta cada 10 minutos. Si inventory.reserved nunca se publica
   * (inventory-service caído), la orden queda en draft para siempre sin este cleanup.
   */
  @Cron('*/10 * * * *')
  async cancelarOrdenesEstancadas(): Promise<void> {
    // El corte se calcula con el reloj de PostgreSQL: `created_at` es un
    // timestamp sin zona y la sesión de BD puede tener otra zona que el
    // proceso Node. Comparar con un Date de JS desfasaba el corte y cancelaba
    // órdenes recién creadas (orden #247: creada 10:24, cancelada 10:30).
    const estancadas = await this.orderRepo
      .createQueryBuilder('o')
      .where('o.status = :status', { status: 'draft' })
      .andWhere("o.created_at < NOW() - INTERVAL '30 minutes'")
      .getMany();

    if (estancadas.length === 0) return;

    // Nunca se cancela una orden con pago completado: el dinero ya fue cobrado.
    // Un evento perdido (p. ej. caída de Redis) no debe convertir una orden
    // pagada en cancelada; queda para reactivación manual.
    const ids = estancadas.map((orden) => orden.id);
    const filasPagos: Array<{ order_id: number }> = await this.dataSource.query(
      "SELECT DISTINCT order_id FROM payments WHERE order_id = ANY($1::int[]) AND status = 'completed'",
      [ids],
    );
    const conPagoCompletado = new Set((filasPagos ?? []).map((fila) => Number(fila.order_id)));
    const cancelables = estancadas.filter((orden) => !conPagoCompletado.has(orden.id));

    for (const orden of estancadas) {
      if (conPagoCompletado.has(orden.id)) {
        this.logger.warn(
          `Orden #${orden.id} estancada en draft pero con pago completado — NO se cancela; requiere reactivación`,
        );
      }
    }

    if (cancelables.length === 0) return;

    this.logger.warn(`Se encontraron ${cancelables.length} orden(es) estancadas en draft — cancelando...`);

    for (const orden of cancelables) {
      try {
        await this.actualizarEstado(orden.id, 'cancelled', {
          canal: EventChannels.ORDER_CANCELLED,
          payload: {
            ordenId: orden.id,
            motivo: 'Orden cancelada automáticamente: 30 minutos en estado draft sin confirmación de inventario',
          },
        });
        this.logger.log(`Orden #${orden.id} cancelada automáticamente (estancada en draft > 30 min)`);
      } catch (error: any) {
        this.logger.error(`Error cancelando orden estancada #${orden.id}: ${error.message}`);
      }
    }
  }
}
