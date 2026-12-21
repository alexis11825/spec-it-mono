import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { OdooService } from '@project/odoo-client';
import { RedisService, EventChannels, StreamMessage } from '@project/redis';

@Injectable()
export class OdooOrderSyncService implements OnModuleInit {
  private readonly logger = new Logger(OdooOrderSyncService.name);
  private readonly odooPartnerId: number;
  private resolvedPartnerId: number | null = null;
  private readonly MAX_REINTENTOS = 2;
  private readonly DELAY_REINTENTO_MS = 2000;

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    private readonly odoo: OdooService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
  ) {
    this.odooPartnerId = this.configService.get<number>('ODOO_PARTNER_ID', 1);
  }

  /**
   * Ejecuta una operación con reintentos automáticos en caso de error de conexión.
   * Retorna el resultado de la operación o lanza el último error tras agotar los reintentos.
   */
  private async conReintento<T>(operacion: () => Promise<T>, descripcion: string): Promise<T> {
    let ultimoError: Error | undefined;
    for (let intento = 1; intento <= this.MAX_REINTENTOS; intento++) {
      try {
        return await operacion();
      } catch (error: any) {
        ultimoError = error;
        const esErrorConexion =
          error.code === 'ECONNREFUSED' ||
          error.code === 'ECONNRESET' ||
          error.code === 'ETIMEDOUT' ||
          error.code === 'ENOTFOUND' ||
          error.message?.includes('socket hang up') ||
          error.message?.includes('network') ||
          error.message?.includes('timeout');

        if (!esErrorConexion || intento === this.MAX_REINTENTOS) {
          this.logger.error(`conReintento: ${descripcion} falló en intento ${intento}/${this.MAX_REINTENTOS}: ${error.message}`);
          throw error;
        }

        this.logger.warn(`conReintento: ${descripcion} — error de conexión en intento ${intento}/${this.MAX_REINTENTOS}, reintentando en ${this.DELAY_REINTENTO_MS}ms...`);
        await new Promise(resolve => setTimeout(resolve, this.DELAY_REINTENTO_MS));
      }
    }
    throw ultimoError;
  }

  /**
   * Resuelve dinámicamente un partner_id válido en Odoo.
   * Verifica que el ID configurado exista; si no, busca el primer partner activo.
   */
  private async resolverPartnerId(): Promise<number> {
    if (this.resolvedPartnerId) return this.resolvedPartnerId;

    try {
      const partners = await this.conReintento(
        () => this.odoo.searchRead(
          'res.partner',
          [['id', '=', this.odooPartnerId], ['active', '=', true]],
          ['id', 'name'],
          1,
        ),
        'resolverPartnerId: buscar partner configurado',
      );

      if (partners?.length) {
        this.resolvedPartnerId = partners[0].id;
        this.logger.log(`Partner Odoo resuelto: id=${this.resolvedPartnerId}, nombre=${partners[0].name}`);
        return this.resolvedPartnerId;
      }

      const fallback = await this.conReintento(
        () => this.odoo.searchRead(
          'res.partner',
          [['active', '=', true], '|', ['is_company', '=', true], ['email', '!=', false]],
          ['id', 'name'],
          1,
        ),
        'resolverPartnerId: buscar partner fallback',
      );

      if (fallback?.length) {
        this.resolvedPartnerId = fallback[0].id;
        this.logger.warn(`Partner configurado (${this.odooPartnerId}) no existe — usando fallback: id=${this.resolvedPartnerId}, nombre=${fallback[0].name}`);
        return this.resolvedPartnerId;
      }

      this.logger.error('No se encontró ningún partner activo en Odoo');
    } catch (err: any) {
      this.logger.error(`Error resolviendo partner Odoo: ${err.message}`);
    }

    return this.odooPartnerId;
  }

  async onModuleInit() {
    // Suscripción via Redis Streams con consumer group
    await this.redisService.subscribeStream(
      EventChannels.PAYMENT_COMPLETED,
      'odoo-order-sync',
      (msg) => this.handlePaymentCompleted(msg),
    );
  }

  private async handlePaymentCompleted(msg: StreamMessage): Promise<void> {
    const payload = JSON.parse(msg.payload);
    await this.sincronizarOrdenPagada(payload);
  }

  /**
   * Sincroniza una orden pagada a Odoo como sale.order.
   * Se invoca al recibir el evento payment.completed.
   */
  async sincronizarOrdenPagada(payload: {
    orderId: number;
    transactionId?: string;
    status?: string;
  }): Promise<void> {
    const dedupKey = `order:odoo-sync:${payload.orderId}`;
    const existing = await this.redisService.get(dedupKey);
    if (existing) {
      this.logger.warn(`Orden ${payload.orderId} ya sincronizada con Odoo, se ignora`);
      return;
    }

    const orderId = payload.orderId;
    this.logger.log(`Sincronizando orden #${orderId} a Odoo como sale.order`);

    try {
      const order = await this.orderRepo.findOne({
        where: { id: orderId },
        relations: ['items'],
      });

      if (!order) {
        this.logger.warn(`Orden #${orderId} no encontrada — no se sincroniza con Odoo`);
        return;
      }

      if (order.status !== 'paid') {
        this.logger.warn(`Orden #${orderId} no está pagada (estado=${order.status}) — no se sincroniza con Odoo`);
        return;
      }

      await this.crearSaleOrderEnOdoo(order);
      await this.redisService.set(dedupKey, '1', 86400);
      this.logger.log(`Orden #${orderId} sincronizada exitosamente con Odoo`);
    } catch (error: any) {
      this.logger.error(`Error sincronizando orden #${orderId} con Odoo: ${error.message}`);
      // Encolar reintento
      const retryKey = `order:odoo-retry:${orderId}`;
      const retryRaw = await this.redisService.get(retryKey);
      const retry = retryRaw ? JSON.parse(retryRaw) : { orderId, attempt: 0 };
      retry.attempt++;
      if (retry.attempt <= 5) {
        await this.redisService.set(retryKey, JSON.stringify(retry), 86400 * 3);
        this.logger.warn(`Reintento ${retry.attempt}/5 encolado para orden #${orderId}`);
      } else {
        this.logger.error(`Reintentos agotados para sincronizar orden #${orderId} con Odoo`);
      }
    }
  }

  /**
   * Crea un sale.order en Odoo con sus líneas y lo confirma.
   */
  private async crearSaleOrderEnOdoo(order: Order): Promise<number> {
    const partnerId = await this.resolverPartnerId();

    // Crear sale.order
    const saleOrderId = await this.conReintento(
      () => this.odoo.createRecord('sale.order', {
        partner_id: partnerId,
        partner_invoice_id: partnerId, // Invoice address required by Odoo
        partner_shipping_id: partnerId, // Shipping address required by Odoo
        date_order: this.formatDateForOdoo(order.createdAt ?? new Date()),
        origin: `ECOM-${order.id}`,
        note: order.notas || undefined,
      }),
      `crearSaleOrder: crear sale.order para orden #${order.id}`,
    );

    this.logger.log(`sale.order creado en Odoo: id=${saleOrderId.id}, origin=ECOM-${order.id}`);

    // Crear líneas del sale.order
    for (const item of order.items || []) {
      // Resolver product_id en Odoo desde el productId local
      const odooProductId = await this.resolverOdooProductId(item.productId);

      await this.conReintento(
        () => this.odoo.createRecord('sale.order.line', {
          order_id: saleOrderId.id,
          product_id: odooProductId,
          name: item.nombre || `Producto #${item.productId}`,
          product_uom_qty: item.quantity,
          price_unit: Number(item.price) || 0,
        }),
        `crearSaleOrder: crear línea para producto #${item.productId} en orden #${order.id}`,
      );
    }

    // Confirmar el sale.order
    try {
      await this.conReintento(
        () => this.odoo.executeMethod('sale.order', 'action_confirm', [saleOrderId.id]),
        `crearSaleOrder: confirmar sale.order #${saleOrderId.id}`,
      );
      this.logger.log(`sale.order #${saleOrderId.id} confirmado en Odoo`);
    } catch (err: any) {
      this.logger.warn(`No se pudo confirmar sale.order #${saleOrderId.id} en Odoo: ${err.message}`);
    }

    return saleOrderId.id;
  }

  /**
   * Resuelve el odoo_id de un producto local consultando el product-service.
   */
  private async resolverOdooProductId(localProductId: number): Promise<number> {
    try {
      const products = await this.conReintento(
        () => this.odoo.searchRead(
          'product.product',
          [['id', '=', localProductId]],
          ['id'],
          1,
        ),
        `resolverOdooProductId: buscar producto #${localProductId}`,
      );
      if (products?.length) {
        return products[0].id;
      }
      this.logger.warn(`Producto local #${localProductId} no encontrado en Odoo — usando ID como fallback`);
      return localProductId;
    } catch (err: any) {
      this.logger.warn(`No se pudo resolver odooId para producto local #${localProductId}: ${err.message}`);
      return localProductId;
    }
  }

  /**
   * Convierte una fecha al formato que espera Odoo: 'YYYY-MM-DD HH:MM:SS'
   */
  private formatDateForOdoo(date: Date): string {
    return date.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, '');
  }

  /**
   * Procesa reintentos pendientes de sincronización de órdenes.
   */
  async procesarReintentosSincronizacion(): Promise<{ procesados: number; exitosos: number; fallidos: number }> {
    let procesados = 0;
    let exitosos = 0;
    let fallidos = 0;

    try {
      // Buscar órdenes pagadas que no tengan la clave de dedup en Redis
      const paidOrders = await this.orderRepo.find({
        where: { status: 'paid' },
        relations: ['items'],
        order: { id: 'DESC' },
        take: 50,
      });

      for (const order of paidOrders) {
        const dedupKey = `order:odoo-sync:${order.id}`;
        const existing = await this.redisService.get(dedupKey);
        if (existing) continue;

        this.logger.log(`Reintentando sincronización de orden #${order.id} con Odoo`);
        procesados++;

        try {
          await this.conReintento(
            () => this.crearSaleOrderEnOdoo(order),
            `procesarReintentos: sincronizar orden #${order.id}`,
          );
          await this.redisService.set(dedupKey, '1', 86400);
          exitosos++;
        } catch (err: any) {
          this.logger.error(`Reintento fallido para orden #${order.id}: ${err.message}`);
          fallidos++;
        }
      }
    } catch (err: any) {
      this.logger.error(`Error procesando reintentos de sincronización: ${err.message}`);
    }

    return { procesados, exitosos, fallidos };
  }
}
