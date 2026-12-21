import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, QueryRunner } from 'typeorm';
import { InventoryItem } from './inventory-item.entity';
import { StockReservation } from './stock-reservation.entity';
import { DlqMensaje } from './dlq-mensaje.entity';
import { CircuitBreakerService } from './circuit-breaker.service';
import { RedisService, EventChannels, StreamMessage } from '@project/redis';
import { OutboxService } from '@project/outbox';
import { InventoryResponseDto } from './dto/inventory-response.dto';

/**
 * Resultado de un movimiento de stock en Odoo:
 * - `ok`      → el movimiento se registró en Odoo.
 * - `skipped` → el producto no gestiona stock en Odoo (sin odoo_id, tipo
 *               service o inexistente): no hay nada pendiente que reintentar.
 * - `failed`  → fallo transitorio o de configuración: mantener el delta
 *               pendiente y encolar reintento.
 */
type OdooStockResult = 'ok' | 'skipped' | 'failed';

@Injectable()
export class InventorySyncService {
  private readonly logger = new Logger(InventorySyncService.name);
  private readonly locationName: string;
  private readonly productServiceUrl: string;
  private readonly orderServiceUrl: string;
  private al4LocationId: number | null = null;

  constructor(
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(StockReservation)
    private readonly reservationRepo: Repository<StockReservation>,
    @InjectRepository(DlqMensaje)
    private readonly dlqRepo: Repository<DlqMensaje>,
    private readonly dataSource: DataSource,
    private readonly cb: CircuitBreakerService,
    private readonly redisService: RedisService,
    private readonly outbox: OutboxService,
    private readonly configService: ConfigService,
  ) {
    this.locationName = this.configService.get<string>('ODOO_LOCATION_NAME', 'AL4/Existencias/Estanteria A');
    this.productServiceUrl = this.configService.get<string>('PRODUCT_SERVICE_URL', 'http://localhost:3001');
    this.orderServiceUrl = this.configService.get<string>('ORDER_SERVICE_URL', 'http://localhost:3002');
  }

  async onModuleInit() {
    // ─── Suscripciones via Redis Streams (consumer groups) ────────────
    // Cada servicio tiene su propio consumer group → todos reciben el mensaje.
    // Si el servicio cae, los mensajes pendientes se reclaman automáticamente.

    await this.redisService.subscribeStream(
      EventChannels.PAYMENT_COMPLETED,
      'inventory-service',
      (msg) => this.handleStreamMessage('payment.completed', msg),
    );

    await this.redisService.subscribeStream(
      EventChannels.ORDER_CREATED,
      'inventory-service',
      (msg) => this.handleStreamMessage('order.created', msg),
    );

    await this.redisService.subscribeStream(
      EventChannels.PAYMENT_FAILED,
      'inventory-service',
      (msg) => this.handleStreamMessage('payment.failed', msg),
    );

    await this.redisService.subscribeStream(
      EventChannels.ORDER_CANCELLED,
      'inventory-service',
      (msg) => this.handleStreamMessage('order.cancelled', msg),
    );

    // Reposición de stock cuando un pago se reembolsa.
    await this.redisService.subscribeStream(
      EventChannels.PAYMENT_REFUNDED,
      'inventory-service',
      (msg) => this.handleStreamMessage('payment.refunded', msg),
    );
  }

  private async handleStreamMessage(channel: string, msg: StreamMessage): Promise<void> {
    const payload = JSON.parse(msg.payload);
    switch (channel) {
      case EventChannels.PAYMENT_COMPLETED:
        await this.handlePaymentCompleted(payload);
        break;
      case EventChannels.ORDER_CREATED:
        await this.handleOrderCreated(payload);
        break;
      case EventChannels.PAYMENT_FAILED:
        await this.handlePaymentFailed(payload);
        break;
      case EventChannels.ORDER_CANCELLED:
        await this.handleOrderCancelled(payload);
        break;
      case EventChannels.PAYMENT_REFUNDED:
        await this.handlePaymentRefunded(payload);
        break;
      default:
        this.logger.warn(`Canal desconocido: ${channel}`);
    }
  }

  // ─── REST API ────────────────────────────────────────────────────────

  async findAll(): Promise<InventoryResponseDto[]> {
    return this.inventoryRepo.find();
  }

  async exportarCsv(): Promise<string> {
    const items = await this.inventoryRepo.find();

    // Obtener nombres de productos
    const productIds = items.map(i => i.productId);
    const productNames = new Map<number, string>();
    if (productIds.length > 0) {
      try {
        const http = require('http');
        const url = new URL(`${this.productServiceUrl}/api/v1/products`);
        const res: any = await new Promise((resolve, reject) => {
          http.get(url.toString(), (resp: any) => {
            let data = '';
            resp.on('data', (chunk: any) => (data += chunk));
            resp.on('end', () => { try { resolve(JSON.parse(data)); } catch { resolve([]); } });
          }).on('error', reject);
        });
        const products = Array.isArray(res) ? res : (res?.data ?? []);
        for (const p of products) {
          if (p.id && p.nombre) productNames.set(p.id, p.nombre);
        }
      } catch {
        this.logger.warn('No se pudieron obtener nombres de productos para export CSV');
      }
    }

    const esc = (v: unknown): string => {
      const s = v == null ? '' : String(v);
      if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };

    const header = 'product_id,nombre,stock_disponible,stock_reservado,stock_minimo,odoo_synced_at';
    const rows = items.map(i => [
      esc(i.productId),
      esc(productNames.get(i.productId) || `Producto #${i.productId}`),
      esc(i.stockDisponible),
      esc(i.stockReservado),
      esc(i.stockMinimo),
      esc(i.odooSyncedAt),
    ].join(','));

    return [header, ...rows].join('\n');
  }

  async findByProductId(productId: number): Promise<InventoryResponseDto | null> {
    return this.inventoryRepo.findOneBy({ productId });
  }

  async validateStock(items: { productId: number; quantity: number }[]): Promise<{
    valid: boolean;
    items: { productId: number; requested: number; available: number; sufficient: boolean }[];
  }> {
    const results = await Promise.all(
      items.map(async (item) => {
        const inv = await this.inventoryRepo.findOneBy({ productId: item.productId });
        const available = Math.max(0, (inv?.stockDisponible ?? 0) - (inv?.stockReservado ?? 0));
        return {
          productId: item.productId,
          requested: item.quantity,
          available,
          sufficient: available >= item.quantity,
        };
      }),
    );
    return { valid: results.every((r) => r.sufficient), items: results };
  }

  async findLowStock(): Promise<{ productId: number; nombre: string; stockDisponible: number; stockMinimo: number }[]> {
    const items = await this.inventoryRepo
      .createQueryBuilder('i')
      .where('i.stock_disponible < i.stock_minimo')
      .andWhere('i.stock_minimo > 0')
      .getMany();

    const productIds = items.map(i => i.productId);
    const productNames = new Map<number, string>();

    if (productIds.length > 0) {
      try {
        const http = require('http');
        const url = new URL(`${this.productServiceUrl}/api/v1/products`);
        const res: any = await new Promise((resolve, reject) => {
          http.get(url.toString(), (resp: any) => {
            let data = '';
            resp.on('data', (chunk: any) => (data += chunk));
            resp.on('end', () => { try { resolve(JSON.parse(data)); } catch { resolve([]); } });
          }).on('error', reject);
        });
        const products = Array.isArray(res) ? res : (res?.data ?? []);
        for (const p of products) {
          if (p.id && p.nombre) productNames.set(p.id, p.nombre);
        }
      } catch {
        this.logger.warn('No se pudieron obtener nombres de productos para low-stock');
      }
    }

    return items.map(i => ({
      productId: i.productId,
      nombre: productNames.get(i.productId) || `Producto #${i.productId}`,
      stockDisponible: i.stockDisponible,
      stockMinimo: i.stockMinimo,
    }));
  }

  // ─── Dedup y exclusión mutua con Redis ──────────────────────────────
  // `isProcessed`/`markProcessed` son un check y una marca persistentes, no un
  // "set" al inicio: si el procesamiento falla (fallo de BD, sobreventa), la
  // orden debe poder reintentarse. La exclusión entre ejecuciones simultáneas
  // la da un lock corto aparte, que se libera siempre en el `finally`.

  private async isProcessed(dedupKey: string): Promise<boolean> {
    return (await this.redisService.get(`inventory:processed:${dedupKey}`)) !== null;
  }

  private async markProcessed(dedupKey: string): Promise<void> {
    await this.redisService.set(`inventory:processed:${dedupKey}`, '1', 86400 * 30);
  }

  private async adquirirLock(dedupKey: string, ttlSegundos = 120): Promise<boolean> {
    return this.redisService.setNx(`inventory:lock:${dedupKey}`, '1', ttlSegundos);
  }

  private async liberarLock(dedupKey: string): Promise<void> {
    try {
      await this.redisService.del(`inventory:lock:${dedupKey}`);
    } catch (e: any) {
      this.logger.warn(`No se pudo liberar el lock ${dedupKey}: ${e.message}`);
    }
  }

  // ─── Cola de reintentos Odoo (Redis list) ──────────────────────────

  private async encolarReintentoOdoo(entry: {
    orderId: number;
    productId: number;
    quantity: number;
    attempt: number;
  }): Promise<void> {
    await this.redisService.set(
      `inventory:odoo-retry:${entry.orderId}:${entry.productId}`,
      JSON.stringify(entry),
      86400 * 3,
    );
    this.logger.warn(`Encolado reintento Odoo: orderId=${entry.orderId}, productId=${entry.productId}, intento=${entry.attempt}`);
  }

  private async encolarReintentoReembolsoOdoo(entry: {
    orderId: number;
    productId: number;
    quantity: number;
    paymentId?: number;
    attempt: number;
  }): Promise<void> {
    await this.redisService.set(
      `inventory:odoo-refund-retry:${entry.orderId}:${entry.productId}`,
      JSON.stringify(entry),
      86400 * 3,
    );
    this.logger.warn(
      `Encolado reintento de reposición Odoo: orderId=${entry.orderId}, productId=${entry.productId}, intento=${entry.attempt}`,
    );
  }

  async procesarReintentosOdoo(): Promise<void> {
    try {
      const locId = await this.getAl4LocationId();
      if (!locId) return;

      // Scan known order IDs from recent inventory items to find retry keys
      const items = await this.inventoryRepo.find({ select: ['productId'] });
      const keysToCheck: string[] = [];
      const refundKeysToCheck: string[] = [];

      for (const item of items) {
        // Check recent orders via reservations
        const reservations = await this.reservationRepo.find({
          where: { productId: item.productId, status: 'deducted' },
          select: ['orderId'],
        });
        for (const res of reservations) {
          keysToCheck.push(`inventory:odoo-retry:${res.orderId}:${item.productId}`);
          refundKeysToCheck.push(`inventory:odoo-refund-retry:${res.orderId}:${item.productId}`);
        }
      }

      for (const key of keysToCheck) {
        const raw = await this.redisService.get(key);
        if (!raw) continue;

        const entry = JSON.parse(raw);
        if (entry.attempt >= 5) {
          this.logger.error(`Reintento Odoo agotado (5 intentos): orderId=${entry.orderId}, productId=${entry.productId}`);
          await this.dlqRepo.save({
            tipo: 'odoo_stock_deduction',
            origen: 'procesarReintentosOdoo',
            orderId: entry.orderId,
            productId: entry.productId,
            payload: entry,
            error: `Agotados 5 intentos de deducción Odoo`,
            intentos: entry.attempt,
            estado: 'pendiente',
          });
          await this.redisService.del(key);
          continue;
        }

        this.logger.log(`Reintentando deducción Odoo: orderId=${entry.orderId}, productId=${entry.productId}, intento=${entry.attempt + 1}`);
        const result = await this.deducirStockOdoo(entry.productId, entry.quantity);
        if (result !== 'failed') {
          await this.redisService.del(key);
          // Odoo ya refleja la deducción (o el producto no gestiona stock
          // allí): se cancela el delta pendiente que dejó la deducción local.
          await this.ajustarPendienteOdoo(entry.productId, -entry.quantity);
          this.logger.log(`Reintento Odoo exitoso: orderId=${entry.orderId}, productId=${entry.productId}`);
        } else {
          entry.attempt++;
          await this.redisService.set(key, JSON.stringify(entry), 86400 * 3);
        }
      }

      // Reintentos de reposición de stock por reembolsos.
      for (const key of refundKeysToCheck) {
        const raw = await this.redisService.get(key);
        if (!raw) continue;

        const entry = JSON.parse(raw);
        if (entry.attempt >= 5) {
          this.logger.error(
            `Reintento de reposición Odoo agotado (5 intentos): orderId=${entry.orderId}, productId=${entry.productId}`,
          );
          await this.dlqRepo.save({
            tipo: 'odoo_stock_refund',
            origen: 'procesarReintentosOdoo',
            orderId: entry.orderId,
            productId: entry.productId,
            payload: entry,
            error: 'Agotados 5 intentos de reposición Odoo por reembolso',
            intentos: entry.attempt,
            estado: 'pendiente',
          });
          await this.redisService.del(key);
          continue;
        }

        this.logger.log(
          `Reintentando reposición Odoo: orderId=${entry.orderId}, productId=${entry.productId}, intento=${entry.attempt + 1}`,
        );
        const result = await this.restaurarStockOdoo(entry.productId, entry.quantity, entry.paymentId);
        if (result !== 'failed') {
          await this.redisService.del(key);
          // Odoo ya refleja la reposición: se cancela el delta negativo que
          // dejó la reposición local hasta que Odoo la confirmara.
          await this.ajustarPendienteOdoo(entry.productId, entry.quantity);
          this.logger.log(
            `Reintento de reposición Odoo exitoso: orderId=${entry.orderId}, productId=${entry.productId}`,
          );
        } else {
          entry.attempt++;
          await this.redisService.set(key, JSON.stringify(entry), 86400 * 3);
        }
      }
    } catch (err: any) {
      this.logger.error(`Error procesando reintentos Odoo: ${err.message}`);
    }
  }

  // ─── Ubicación Odoo ─────────────────────────────────────────────────

  private async getAl4LocationId(): Promise<number | null> {
    if (this.al4LocationId) return this.al4LocationId;
    try {
      const locations: any = await this.cb.buscarRegistrosOdoo(
        'stock.location',
        [['complete_name', '=', this.locationName]],
        ['id', 'complete_name'],
        1,
      );
      if (locations?.length) {
        this.al4LocationId = locations[0].id;
        this.logger.log(`Ubicación ${this.locationName} encontrada: id=${this.al4LocationId}`);
      } else {
        this.logger.warn(`Ubicación ${this.locationName} no encontrada en Odoo`);
      }
    } catch (e: any) {
      this.logger.error(`Error buscando ubicación ${this.locationName}: ${e.message}`);
    }
    return this.al4LocationId;
  }

  // ─── HTTP helpers (con Circuit Breaker + timeout) ──────────────────

  private async fetchProduct(productId: number): Promise<any> {
    try {
      const result = await this.cb.httpGet(`${this.productServiceUrl}/api/v1/products/${productId}`);
      return result?.data ?? null;
    } catch (e: any) {
      this.logger.warn(`No se pudo obtener producto ${productId} del product-service: ${e.message}`);
      return null;
    }
  }

  private async fetchOrderItems(orderId: number): Promise<Array<{ productId: number; quantity: number }>> {
    try {
      const result = await this.cb.httpGet(`${this.orderServiceUrl}/api/v1/orders/${orderId}`);
      const data = result?.data;
      return (data?.items || []).map((i: any) => ({
        productId: i.productId || i.product_id,
        quantity: i.quantity,
      }));
    } catch (e: any) {
      this.logger.warn(`No se pudo obtener orden ${orderId} del order-service: ${e.message}`);
      return [];
    }
  }

  private async updateProductStock(productId: number, stock: number): Promise<void> {
    try {
      await this.cb.httpPatch(`${this.productServiceUrl}/api/v1/products/${productId}`, { stock });
    } catch (e: any) {
      this.logger.warn(`No se pudo actualizar stock del producto ${productId} vía API: ${e.message}`);
    }
  }

  // ─── Reserva atómica de stock ────────────────────────────────────────
  // Usa SQL UPDATE con WHERE para evitar TOCTOU:
  //   UPDATE inventory_items
  //   SET stock_reservado = stock_reservado + :qty
  //   WHERE product_id = :pid AND stock_disponible - stock_reservado >= :qty
  // Si affectedRows === 0 → stock insuficiente (race condition evitada).

  private async reservarStockAtomico(
    qr: QueryRunner,
    productId: number,
    quantity: number,
  ): Promise<boolean> {
    const result = await qr.manager
      .createQueryBuilder()
      .update(InventoryItem)
      .set({ stockReservado: () => 'stock_reservado + :qty' })
      .where('product_id = :pid AND stock_disponible - stock_reservado >= :qty', {
        pid: productId,
        qty: quantity,
      })
      .execute();

    return result.affected !== undefined && result.affected !== null && result.affected > 0;
  }

  // ─── Liberación atómica de stock reservado ─────────────────────────

  private async liberarStockAtomico(
    qr: QueryRunner,
    productId: number,
    quantity: number,
  ): Promise<void> {
    await qr.manager
      .createQueryBuilder()
      .update(InventoryItem)
      .set({ stockReservado: () => 'GREATEST(0, stock_reservado - :qty)' })
      .where('product_id = :pid', { pid: productId, qty: quantity })
      .execute();
  }

  // ─── Asegurar que el inventory_item existe antes de reservar ────────

  private async asegurarInventoryItem(
    qr: QueryRunner,
    productId: number,
  ): Promise<boolean> {
    const exists = await qr.manager.findOneBy(InventoryItem, { productId });
    if (exists) return true;

    const product = await this.fetchProduct(productId);
    const productStock = product?.stock ?? 0;
    const newItem = qr.manager.create(InventoryItem, {
      productId,
      stockDisponible: productStock,
      stockReservado: 0,
      stockMinimo: 5,
    });
    await qr.manager.save(newItem);
    return true;
  }

  // ─── Ajuste del delta pendiente respecto a Odoo ─────────────────────
  // `stock_pendiente_odoo` se suma al deducir/reponer en local y se resta (o
  // suma, según el signo) cuando Odoo confirma el movimiento. Así el cron de
  // sincronización nunca revierte una deducción que Odoo aún no refleja.
  private async ajustarPendienteOdoo(productId: number, delta: number): Promise<void> {
    if (!delta) return;
    try {
      await this.inventoryRepo
        .createQueryBuilder()
        .update(InventoryItem)
        .set({ stockPendienteOdoo: () => 'COALESCE(stock_pendiente_odoo, 0) + :delta' })
        .setParameters({ delta })
        .where('product_id = :pid', { pid: productId })
        .execute();
    } catch (e: any) {
      this.logger.warn(`No se pudo ajustar el delta pendiente de Odoo (producto ${productId}): ${e.message}`);
    }
  }

  // ─── Deducción en Odoo con 2 reintentos inmediatos ──────────────────

  private async deducirConReintentosOdoo(
    productId: number,
    quantity: number,
  ): Promise<OdooStockResult> {
    let result = await this.deducirStockOdoo(productId, quantity);
    for (let attempt = 1; attempt <= 2 && result === 'failed'; attempt++) {
      this.logger.warn(`Reintento inmediato ${attempt}/2 para producto ${productId}`);
      await new Promise(r => setTimeout(r, 1000 * attempt));
      result = await this.deducirStockOdoo(productId, quantity);
    }
    return result;
  }

  private async restaurarConReintentosOdoo(
    productId: number,
    quantity: number,
    paymentId?: number,
  ): Promise<OdooStockResult> {
    let result = await this.restaurarStockOdoo(productId, quantity, paymentId);
    for (let attempt = 1; attempt <= 2 && result === 'failed'; attempt++) {
      this.logger.warn(`Reintento inmediato ${attempt}/2 para reponer producto ${productId}`);
      await new Promise(r => setTimeout(r, 1000 * attempt));
      result = await this.restaurarStockOdoo(productId, quantity, paymentId);
    }
    return result;
  }

  // ─── Evento: orden creada → reservar stock (all-or-nothing) ─────────

  private async handleOrderCreated(payload: {
    orderId: number;
    ordenId?: number;
    items: Array<{ productId: number; quantity: number; price: number }>;
  }): Promise<void> {
    const orderId = payload.orderId ?? payload.ordenId;
    this.logger.log(`Procesando order.created: orderId=${orderId}`);

    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();

    const reservedItems: Array<{ productId: number; quantity: number }> = [];

    try {
      // Idempotencia: un order.created reentregado no debe reservar dos veces.
      // El índice único parcial (order_id, product_id) WHERE status='reserved'
      // es la última red; esta lectura evita el error y el doble descuento.
      const reservaPrevia = await qr.manager.findOne(StockReservation, {
        where: { orderId },
      });
      if (reservaPrevia) {
        await qr.rollbackTransaction();
        this.logger.warn(
          `order.created duplicado para orden ${orderId}: ya existen reservas — se ignora`,
        );
        return;
      }

      for (const item of payload.items) {
        const productIdNum = Number(item.productId);
        if (isNaN(productIdNum)) {
          this.logger.warn(`productId '${item.productId}' no es un número válido, se omite`);
          continue;
        }

        await this.asegurarInventoryItem(qr, productIdNum);

        const ok = await this.reservarStockAtomico(qr, productIdNum, item.quantity);
        if (!ok) {
          // Stock insuficiente → rollback total. La compensación manual anterior
          // (liberar reservas previas y hacer commit) podía publicar un evento
          // de fallo con reservas parciales aún visibles.
          await qr.rollbackTransaction();
          this.logger.warn(
            `Stock insuficiente para producto ${productIdNum}: requerido ${item.quantity} — orden ${orderId} sin reservas`,
          );

          await this.outbox.guardar(EventChannels.INVENTORY_RESERVED, { orderId, exito: false });
          await this.outbox.guardar(EventChannels.INVENTORY_FAILED, {
            orderId,
            productId: productIdNum,
            error: 'Stock insuficiente',
          });
          return;
        }

        reservedItems.push({ productId: productIdNum, quantity: item.quantity });
      }

      // Todos los items reservados exitosamente → registrar reservas
      for (const ri of reservedItems) {
        const reservation = qr.manager.create(StockReservation, {
          orderId,
          productId: ri.productId,
          quantity: ri.quantity,
          status: 'reserved',
        });
        await qr.manager.save(reservation);
      }

      // Outbox en la MISMA transacción: si el commit falla, el evento no se
      // publica y la orden no queda confirmada sin stock reservado.
      await this.outbox.guardarTransaccional(qr, EventChannels.INVENTORY_RESERVED, {
        orderId,
        exito: true,
      });

      await qr.commitTransaction();

      this.logger.log(`Stock reservado para orden ${orderId} (${reservedItems.length} items)`);
    } catch (error: any) {
      await qr.rollbackTransaction();

      // Dos order.created concurrentes: el índice único decide; la perdedora
      // no debe fallar ni publicar un evento de error.
      if (error?.code === '23505') {
        this.logger.warn(`order.created concurrente para orden ${orderId} — reserva ya existe, se ignora`);
        return;
      }

      this.logger.error(`Error reservando stock para orden ${orderId}: ${error.message}`);
      await this.outbox.guardar(EventChannels.INVENTORY_FAILED, { orderId, error: error.message });
    } finally {
      await qr.release();
    }
  }

  // ─── Evento: pago completado → deducir stock ────────────────────────

  private async handlePaymentCompleted(payload: {
    orderId: number;
    status: string;
    transactionId: string;
    items?: Array<{ productId: number; quantity: number }>;
  }): Promise<void> {
    // Idempotencia por orden: una orden se cobra y descuenta una sola vez.
    // Antes la clave incluía el transactionId, así que dos notificaciones del
    // mismo cobro con referencias distintas podían descontar dos veces.
    const dedupKey = `paid-order:${payload.orderId}`;
    if (await this.isProcessed(dedupKey)) {
      this.logger.warn(`Orden ${payload.orderId} ya deducida (txId=${payload.transactionId}), se ignora duplicado`);
      return;
    }
    if (!(await this.adquirirLock(dedupKey))) {
      this.logger.warn(`Orden ${payload.orderId} en proceso en otra instancia — se ignora duplicado`);
      return;
    }

    this.logger.log(`Procesando payment.completed: orderId=${payload.orderId}, txId=${payload.transactionId}`);

    try {
      let items = payload.items || [];
      if (!items.length) {
        items = await this.fetchOrderItems(payload.orderId);
      }

      if (!items.length) {
        this.logger.warn(`No se encontraron items para la orden ${payload.orderId} — encolando reintento en DLQ`);
        await this.redisService.set(
          `inventory:payment-retry:${payload.orderId}`,
          JSON.stringify({ orderId: payload.orderId, transactionId: payload.transactionId, status: payload.status, attempt: 1 }),
          86400 * 3,
        );
        return;
      }

      // 1️⃣ Deducción local atómica y respetuosa con las reservas.
      // El UPDATE condicional es la única barrera contra la sobreventa: si dos
      // cobros compiten por la última unidad, exactamente uno afecta una fila.
      const qr = this.dataSource.createQueryRunner();
      await qr.connect();
      await qr.startTransaction();

      let conflicto: { productId: number; requested: number } | null = null;

      try {
        // FOR UPDATE: si otro proceso ya está deduciendo esta orden, este
        // espera a que confirme y entonces ve las reservas como 'deducted'.
        const reservas = await qr.manager.find(StockReservation, {
          where: { orderId: payload.orderId, status: 'reserved' },
          lock: { mode: 'pessimistic_write' },
        });
        const yaDeducidas = await qr.manager.count(StockReservation, {
          where: { orderId: payload.orderId, status: 'deducted' },
        });

        if (!reservas.length && yaDeducidas > 0) {
          await qr.rollbackTransaction();
          this.logger.warn(
            `Orden ${payload.orderId} ya tenía stock deducido — payment.completed duplicado ignorado`,
          );
          await this.markProcessed(dedupKey);
          return;
        }

        const reservadoPorProducto = new Map<number, number>();
        for (const reserva of reservas) {
          reservadoPorProducto.set(
            reserva.productId,
            (reservadoPorProducto.get(reserva.productId) ?? 0) + reserva.quantity,
          );
        }

        for (const item of items) {
          const reservado = Math.min(reservadoPorProducto.get(item.productId) ?? 0, item.quantity);
          const libre = item.quantity - reservado;

          if (reservado > 0) {
            const resultado = await qr.manager
              .createQueryBuilder()
              .update(InventoryItem)
              .set({
                stockDisponible: () => 'stock_disponible - :qty',
                stockReservado: () => 'GREATEST(0, stock_reservado - :qty)',
                stockPendienteOdoo: () => 'COALESCE(stock_pendiente_odoo, 0) + :qty',
              })
              .where('product_id = :pid AND stock_reservado >= :qty AND stock_disponible >= :qty', {
                pid: item.productId,
                qty: reservado,
              })
              .execute();

            if ((resultado.affected ?? 0) === 0) {
              conflicto = { productId: item.productId, requested: item.quantity };
              break;
            }
          }

          if (libre > 0) {
            // Sin reserva para este item: solo se puede vender stock libre.
            // Nunca se consumen unidades reservadas por otras órdenes.
            const resultado = await qr.manager
              .createQueryBuilder()
              .update(InventoryItem)
              .set({
                stockDisponible: () => 'stock_disponible - :qty',
                stockPendienteOdoo: () => 'COALESCE(stock_pendiente_odoo, 0) + :qty',
              })
              .where('product_id = :pid AND stock_disponible - stock_reservado >= :qty', {
                pid: item.productId,
                qty: libre,
              })
              .execute();

            if ((resultado.affected ?? 0) === 0) {
              conflicto = { productId: item.productId, requested: item.quantity };
              break;
            }
          }
        }

        if (conflicto) {
          // El cobro existe pero el stock ya no alcanza (sobreventa detectada
          // al confirmar). Rollback total y a la DLQ: el dinero está cobrado,
          // así que NO se marca como procesado; requiere conciliación manual.
          await qr.rollbackTransaction();
          this.logger.error(
            `SOBREVENTA: orden ${payload.orderId} pagada sin stock suficiente para producto ${conflicto.productId} ` +
            `(solicitado ${conflicto.requested}) — requiere conciliación manual`,
          );
          await this.dlqRepo.save({
            tipo: 'stock_oversold',
            origen: 'handlePaymentCompleted',
            orderId: payload.orderId,
            productId: conflicto.productId,
            payload: { transactionId: payload.transactionId, items },
            error: 'Pago completado sin stock suficiente al confirmar la deducción',
            intentos: 1,
            estado: 'pendiente',
          });
          await this.outbox.guardar(EventChannels.INVENTORY_FAILED, {
            orderId: payload.orderId,
            productId: conflicto.productId,
            error: 'Stock insuficiente al confirmar el pago — conciliación manual requerida',
          });
          return;
        }

        await qr.manager
          .createQueryBuilder()
          .update(StockReservation)
          .set({ status: 'deducted' })
          .where('order_id = :oid AND status = :status', { oid: payload.orderId, status: 'reserved' })
          .execute();

        await qr.commitTransaction();
      } catch (err: any) {
        await qr.rollbackTransaction();
        throw err;
      } finally {
        await qr.release();
      }

      // 2️⃣ Reflejar la deducción en Odoo. El delta pendiente ya quedó anotado
      // en la misma transacción local, así que si Odoo falla el cron de
      // sincronización no resucita las unidades vendidas.
      const failedItems: Array<{ productId: number; quantity: number }> = [];
      for (const item of items) {
        const result = await this.deducirConReintentosOdoo(item.productId, item.quantity);
        if (result === 'failed') {
          failedItems.push(item);
        } else {
          await this.ajustarPendienteOdoo(item.productId, -item.quantity);
        }
      }

      // Actualizar stock en product-service
      for (const item of items) {
        const inv = await this.inventoryRepo.findOneBy({ productId: item.productId });
        if (inv) {
          await this.updateProductStock(item.productId, inv.stockDisponible);
        }
      }

      // Encolar reintentos para items que fallaron en Odoo
      for (const item of failedItems) {
        await this.encolarReintentoOdoo({
          orderId: payload.orderId,
          productId: item.productId,
          quantity: item.quantity,
          attempt: 1,
        });
      }

      await this.markProcessed(dedupKey);

      if (!failedItems.length) {
        this.logger.log(`Stock deducido exitosamente para orden ${payload.orderId}`);
      } else {
        this.logger.warn(`Stock local actualizado pero Odoo falló para orden ${payload.orderId} — reintentos encolados`);
        await this.outbox.guardar(EventChannels.INVENTORY_FAILED, {
          orderId: payload.orderId,
          error: 'Deducción Odoo falló — reintentos encolados',
          failedItems: failedItems.map(i => ({ productId: i.productId, quantity: i.quantity })),
        });
      }
    } catch (error: any) {
      this.logger.error(`Error deduciendo stock para orden ${payload.orderId}: ${error.message}`);
      await this.outbox.guardar(EventChannels.INVENTORY_FAILED, { orderId: payload.orderId, error: error.message });
    } finally {
      await this.liberarLock(dedupKey);
    }
  }

  // ─── Evento: pago fallido → liberar stock reservado ────────────────

  private async handlePaymentFailed(payload: {
    orderId: number;
    transactionId?: string;
    error?: string;
  }): Promise<void> {
    const dedupKey = `failed:${payload.orderId}:${payload.transactionId ?? 'notx'}`;
    if (await this.isProcessed(dedupKey)) {
      this.logger.warn(`Orden ${payload.orderId} ya procesada por payment.failed, se ignora duplicado`);
      return;
    }
    if (!(await this.adquirirLock(dedupKey))) {
      this.logger.warn(`Orden ${payload.orderId}: payment.failed en proceso en otra instancia — se ignora duplicado`);
      return;
    }

    this.logger.log(`Procesando payment.failed: orderId=${payload.orderId}`);

    try {
      await this.liberarReservasOrden(payload.orderId);
      this.logger.log(`Stock reservado liberado para orden ${payload.orderId} tras pago fallido`);
      await this.markProcessed(dedupKey);
    } finally {
      await this.liberarLock(dedupKey);
    }
  }

  // ─── Evento: pago reembolsado → reponer stock ───────────────────────

  private async handlePaymentRefunded(payload: {
    paymentId?: number;
    orderId?: number;
    ordenId?: number;
    transactionId?: string;
    items?: Array<{ productId?: number; product_id?: number; quantity: number }>;
    reason?: string;
  }): Promise<void> {
    const orderId = payload.orderId ?? payload.ordenId;
    if (!orderId) {
      this.logger.warn('payment.refunded recibido sin orderId');
      return;
    }

    const dedupKey = `refund:${orderId}:${payload.paymentId ?? payload.transactionId ?? 'notx'}`;
    if (await this.isProcessed(dedupKey)) {
      this.logger.warn(`Orden ${orderId} ya procesada por payment.refunded, se ignora duplicado`);
      return;
    }
    if (!(await this.adquirirLock(dedupKey))) {
      this.logger.warn(`Orden ${orderId}: payment.refunded en proceso en otra instancia — se ignora duplicado`);
      return;
    }

    this.logger.log(
      `Procesando payment.refunded: orderId=${orderId}, paymentId=${payload.paymentId ?? 'N/A'}, motivo=${payload.reason ?? 'N/A'}`,
    );

    try {
      // Solo se repone lo que realmente se dedujo: si no hay reservas en
      // estado 'deducted' el pago nunca descontó stock (o ya se repuso).
      const reservasDeducidas = await this.reservationRepo.find({
        where: { orderId, status: 'deducted' },
      });
      if (!reservasDeducidas.length) {
        this.logger.warn(
          `Orden ${orderId} sin reservas deducidas — no se repone stock (nunca se dedujo o ya se repuso)`,
        );
        return;
      }

      let items = (payload.items ?? [])
        .map(i => ({
          productId: Number(i.productId ?? i.product_id),
          quantity: Number(i.quantity),
        }))
        .filter(i => Number.isFinite(i.productId) && Number.isFinite(i.quantity) && i.quantity > 0);

      if (!items.length) {
        items = await this.fetchOrderItems(orderId);
      }
      if (!items.length) {
        items = reservasDeducidas.map(r => ({ productId: r.productId, quantity: r.quantity }));
      }

      // Si la deducción en Odoo quedó pendiente (reintento en Redis) o agotada
      // en la DLQ, Odoo nunca descontó esas unidades: no hay nada que reponer
      // allí y el reintento de deducción debe cancelarse para no descuadrar.
      const sinDeduccionOdoo = new Set<number>();
      for (const item of items) {
        const retryKey = `inventory:odoo-retry:${orderId}:${item.productId}`;
        const pendiente = await this.redisService.get(retryKey);
        if (pendiente) {
          await this.redisService.del(retryKey);
          sinDeduccionOdoo.add(item.productId);
          this.logger.warn(
            `Reembolso orden ${orderId}: deducción Odoo pendiente cancelada para producto ${item.productId}`,
          );
          continue;
        }
        const enDlq = await this.dlqRepo.findOne({
          where: {
            orderId,
            productId: item.productId,
            tipo: 'odoo_stock_deduction',
            estado: 'pendiente',
          },
        });
        if (enDlq) {
          await this.dlqRepo.update(enDlq.id, { estado: 'resuelto' });
          sinDeduccionOdoo.add(item.productId);
          this.logger.warn(
            `Reembolso orden ${orderId}: la deducción Odoo del producto ${item.productId} nunca se aplicó (DLQ #${enDlq.id}) — no se repone en Odoo`,
          );
        }
      }

      // Reposición local atómica. El delta negativo deja constancia de que
      // Odoo aún no repuso, para que el cron no borre la reposición.
      const qr = this.dataSource.createQueryRunner();
      await qr.connect();
      await qr.startTransaction();
      try {
        for (const item of items) {
          await qr.manager
            .createQueryBuilder()
            .update(InventoryItem)
            .set({
              stockDisponible: () => 'stock_disponible + :qty',
              stockPendienteOdoo: () => 'COALESCE(stock_pendiente_odoo, 0) - :qty',
            })
            .where('product_id = :pid', { pid: item.productId, qty: item.quantity })
            .execute();
        }
        await qr.commitTransaction();
      } catch (err) {
        await qr.rollbackTransaction();
        throw err;
      } finally {
        await qr.release();
      }

      // Reflejar el stock repuesto en product-service.
      for (const item of items) {
        const inv = await this.inventoryRepo.findOneBy({ productId: item.productId });
        if (inv) {
          await this.updateProductStock(item.productId, inv.stockDisponible);
        }
      }

      // Reposición en Odoo. Los productos cuya deducción nunca llegó a Odoo
      // se omiten: la reposición local ya compensó la venta.
      const failedItems: Array<{ productId: number; quantity: number }> = [];
      for (const item of items) {
        if (sinDeduccionOdoo.has(item.productId)) continue;
        const result = await this.restaurarConReintentosOdoo(
          item.productId,
          item.quantity,
          payload.paymentId,
        );
        if (result === 'failed') {
          failedItems.push(item);
        } else {
          await this.ajustarPendienteOdoo(item.productId, item.quantity);
        }
      }

      for (const item of failedItems) {
        await this.encolarReintentoReembolsoOdoo({
          orderId,
          productId: item.productId,
          quantity: item.quantity,
          paymentId: payload.paymentId,
          attempt: 1,
        });
      }

      if (failedItems.length) {
        this.logger.warn(
          `Stock local repuesto pero Odoo falló para orden ${orderId} — reintentos encolados`,
        );
      } else {
        this.logger.log(`Stock repuesto exitosamente para orden ${orderId} tras reembolso`);
      }

      await this.markProcessed(dedupKey);
    } catch (error: any) {
      this.logger.error(
        `Error reponiendo stock para orden ${orderId} tras reembolso: ${error.message}`,
      );
    } finally {
      await this.liberarLock(dedupKey);
    }
  }

  // ─── Evento: orden cancelada → liberar stock reservado (compensación) ─

  private async handleOrderCancelled(payload: {
    ordenId?: number;
    orderId?: number;
    motivo?: string;
  }): Promise<void> {
    const orderId = payload.orderId ?? payload.ordenId;
    if (!orderId) {
      this.logger.warn('order.cancelled recibido sin orderId');
      return;
    }

    const dedupKey = `cancelled:${orderId}`;
    if (await this.isProcessed(dedupKey)) {
      this.logger.warn(`Orden ${orderId} ya procesada por order.cancelled, se ignora duplicado`);
      return;
    }
    if (!(await this.adquirirLock(dedupKey))) {
      this.logger.warn(`Orden ${orderId}: order.cancelled en proceso en otra instancia — se ignora duplicado`);
      return;
    }

    this.logger.log(`Procesando order.cancelled: orderId=${orderId}, motivo=${payload.motivo ?? 'N/A'}`);

    try {
      await this.liberarReservasOrden(orderId);
      this.logger.log(`Stock reservado liberado para orden cancelada ${orderId}`);
      await this.markProcessed(dedupKey);
    } finally {
      await this.liberarLock(dedupKey);
    }
  }

  // ─── Liberar reservas de una orden (usa stock_reservations) ─────────

  private async liberarReservasOrden(orderId: number): Promise<void> {
    const reservations = await this.reservationRepo.find({
      where: { orderId, status: 'reserved' },
    });

    if (!reservations.length) {
      this.logger.warn(`No se encontraron reservas activas para orden ${orderId}`);
      return;
    }

    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();

    try {
      for (const res of reservations) {
        await this.liberarStockAtomico(qr, res.productId, res.quantity);
      }

      await qr.manager
        .createQueryBuilder()
        .update(StockReservation)
        .set({ status: 'released' })
        .where('order_id = :oid AND status = :status', { oid: orderId, status: 'reserved' })
        .execute();

      await qr.commitTransaction();

      for (const res of reservations) {
        this.logger.log(
          `Stock reservado liberado: productId=${res.productId}, cantidad=${res.quantity}, orden=${orderId}`,
        );
      }
    } catch (error: any) {
      await qr.rollbackTransaction();
      this.logger.error(`Error liberando reservas para orden ${orderId}: ${error.message}`);
      throw error;
    } finally {
      await qr.release();
    }
  }

  // ─── Reposición de stock en Odoo (devolución por reembolso) ─────────

  /**
   * Crea el movimiento inverso a la deducción: devuelve `quantity` unidades
   * desde la ubicación de clientes a la ubicación interna (AL4).
   * Es idempotente por referencia: si ya existe un picking con el mismo
   * `origin` no se duplica la devolución.
   */
  private async restaurarStockOdoo(
    localProductId: number,
    quantity: number,
    paymentId?: number,
  ): Promise<OdooStockResult> {
    try {
      const locId = await this.getAl4LocationId();
      if (!locId) {
        this.logger.warn(`${this.locationName} no encontrada — no se puede reponer en Odoo`);
        return 'failed';
      }

      const product = await this.fetchProduct(localProductId);
      const odooId = product?.odooId ?? product?.odoo_id;
      if (!odooId) {
        this.logger.warn(`Producto local ${localProductId} no tiene odoo_id — solo se repone stock local`);
        return 'skipped';
      }

      const products: any = await this.cb.buscarRegistrosOdoo(
        'product.product',
        [['id', '=', odooId]],
        ['type', 'uom_id'],
        1,
      );
      if (!products?.length) {
        this.logger.warn(`Producto Odoo ${odooId} no existe — solo se repone stock local`);
        return 'skipped';
      }
      if (products[0].type === 'service') {
        this.logger.log(`Producto Odoo ${odooId} es tipo service — no se gestiona stock en Odoo`);
        return 'skipped';
      }

      const reference = `ECOM-REFUND-P${odooId}-${paymentId ?? Date.now()}`;

      // Idempotencia: no crear dos devoluciones para el mismo reembolso.
      const existing: any = await this.cb.buscarRegistrosOdoo(
        'stock.picking',
        [['origin', '=', reference]],
        ['id'],
        1,
      );
      if (existing?.length) {
        this.logger.log(`Devolución Odoo ya existe para ${reference} (picking #${existing[0].id})`);
        return 'ok';
      }

      const customerLocations: any = await this.cb.buscarRegistrosOdoo(
        'stock.location',
        [['usage', '=', 'customer']],
        ['id'],
        1,
      );
      const customerLocId = customerLocations?.[0]?.id;
      if (!customerLocId) {
        this.logger.warn('No se encontró ubicación customer en Odoo — no se puede reponer stock');
        return 'failed';
      }

      // Entrada (incoming) o transferencia interna desde clientes.
      let pickingTypes: any = await this.cb.buscarRegistrosOdoo(
        'stock.picking.type',
        [['code', '=', 'incoming']],
        ['id'],
        1,
      );
      if (!pickingTypes?.length) {
        pickingTypes = await this.cb.buscarRegistrosOdoo(
          'stock.picking.type',
          [['code', '=', 'internal']],
          ['id'],
          1,
        );
      }
      const pickingTypeId = pickingTypes?.[0]?.id;
      if (!pickingTypeId) {
        this.logger.warn('No se encontró picking_type incoming/internal en Odoo — no se repone stock');
        return 'failed';
      }

      const uomId = Array.isArray(products[0].uom_id) ? products[0].uom_id[0] : products[0].uom_id || 1;

      let stockBefore = 0;
      try {
        const quantsBefore: any = await this.cb.buscarRegistrosOdoo(
          'stock.quant',
          [['product_id', '=', odooId], ['location_id', '=', locId]],
          ['inventory_quantity'],
          1,
        );
        stockBefore = Number(quantsBefore?.[0]?.inventory_quantity ?? 0);
        this.logger.log(`Odoo BEFORE refund stock: productId=${odooId}, quantity=${stockBefore}`);
      } catch (logErr: any) {
        this.logger.warn(`No se pudo obtener stock anterior de Odoo: ${logErr.message}`);
      }

      const pickingResult: any = await this.cb.crearRegistroOdoo('stock.picking', {
        name: reference,
        origin: reference,
        picking_type_id: pickingTypeId,
        location_id: customerLocId,
        location_dest_id: locId,
        move_ids: [[0, 0, {
          name: `Devolución e-commerce por reembolso: ${product?.nombre ?? `Producto #${localProductId}`}`,
          product_id: odooId,
          product_uom_qty: quantity,
          product_uom: uomId,
          location_id: customerLocId,
          location_dest_id: locId,
        }]],
      });

      const pickingId = Number(pickingResult?.id ?? pickingResult);
      if (!pickingId) {
        this.logger.warn(`No se pudo crear stock.picking de devolución para producto Odoo ${odooId}`);
        return 'failed';
      }

      await this.cb.ejecutarMetodoOdoo('stock.picking', 'action_confirm', [pickingId]);
      try {
        await this.cb.ejecutarMetodoOdoo('stock.picking', 'action_assign', [pickingId]);
      } catch (assignErr: any) {
        this.logger.warn(`action_assign falló para devolución #${pickingId}: ${assignErr.message} — continuando con done`);
      }
      await this.cb.ejecutarMetodoOdoo('stock.picking', 'button_validate', [pickingId]);

      this.logger.log(
        `stock.picking #${pickingId} completado (done): ${quantity} uds devueltas al producto Odoo ${odooId}`,
      );

      try {
        const quantsAfter: any = await this.cb.buscarRegistrosOdoo(
          'stock.quant',
          [['product_id', '=', odooId], ['location_id', '=', locId]],
          ['inventory_quantity'],
          1,
        );
        const stockAfter = Number(quantsAfter?.[0]?.inventory_quantity ?? stockBefore);
        this.logger.log(`Odoo AFTER refund stock: productId=${odooId}, quantity=${stockAfter}`);
      } catch (logErr: any) {
        this.logger.warn(`No se pudo obtener stock posterior de Odoo: ${logErr.message}`);
      }

      return 'ok';
    } catch (error: any) {
      this.logger.error(
        `Error reponiendo stock en Odoo para producto localId=${localProductId}: ${error.message}`,
      );
      return 'failed';
    }
  }

  // ─── Deducción de stock en Odoo (vía stock.move con audit trail) ────

  private async deducirStockOdoo(localProductId: number, quantity: number): Promise<OdooStockResult> {
    try {
      const locId = await this.getAl4LocationId();
      if (!locId) {
        this.logger.warn(`${this.locationName} no encontrada — no se puede deducir en Odoo`);
        return 'failed';
      }

      const product = await this.fetchProduct(localProductId);
      const odooId = product?.odooId ?? product?.odoo_id;
      if (!odooId) {
        this.logger.warn(`Producto local ${localProductId} no tiene odoo_id — solo se actualiza stock local`);
        return 'skipped';
      }

      const products: any = await this.cb.buscarRegistrosOdoo(
        'product.product',
        [['id', '=', odooId]],
        ['type', 'is_storable', 'uom_id'],
        1,
      );
      if (!products?.length) {
        this.logger.warn(`Producto Odoo ${odooId} no existe — solo se actualiza stock local`);
        return 'skipped';
      }

      if (products[0].type === 'service') {
        this.logger.log(`Producto Odoo ${odooId} es tipo service — no se gestiona stock en Odoo`);
        return 'skipped';
      }

      // ══ LOG: Stock actual en Odoo antes de deducción ══ 
      let stockBefore = 0;
      try {
        const quantsBefore: any = await this.cb.buscarRegistrosOdoo(
          'stock.quant',
          [['product_id', '=', odooId], ['location_id', '=', locId]],
          ['inventory_quantity'],
          1,
        );
        stockBefore = Number(quantsBefore?.[0]?.inventory_quantity ?? 0);
        this.logger.log(`Odoo BEFORE stock: productId=${odooId}, quantity=${stockBefore}`);
      } catch (logErr: any) {
        this.logger.warn(`No se pudo obtener stock anterior de Odoo: ${logErr.message}`);
      }

      const uomId = Array.isArray(products[0].uom_id) ? products[0].uom_id[0] : products[0].uom_id || 1;

      // Buscar ubicación de destino (Customer/Virtual)
      const customerLocations: any = await this.cb.buscarRegistrosOdoo(
        'stock.location',
        [['usage', '=', 'customer']],
        ['id'],
        1,
      );
      const customerLocId = customerLocations?.[0]?.id;
      if (!customerLocId) {
        this.logger.warn('No se encontró ubicación customer en Odoo — no se puede crear stock.move');
        return 'failed';
      }

      // Buscar picking_type_id para entrega (outgoing)
      const pickingTypes: any = await this.cb.buscarRegistrosOdoo(
        'stock.picking.type',
        [['code', '=', 'outgoing']],
        ['id'],
        1,
      );
      const pickingTypeId = pickingTypes?.[0]?.id;
      if (!pickingTypeId) {
        this.logger.warn('No se encontró picking_type outgoing en Odoo — no se puede deducir stock');
        return 'failed';
      }

      // Crear stock.picking (transferencia de salida)
      const reference = `ECOM-DEDUCT-P${odooId}-${Date.now()}`;
      const pickingResult: any = await this.cb.crearRegistroOdoo('stock.picking', {
        name: reference,
        origin: reference,
        picking_type_id: pickingTypeId,
        location_id: locId,
        location_dest_id: customerLocId,
        move_ids: [[0, 0, {
          name: `Deducción e-commerce: ${product?.nombre ?? `Producto #${localProductId}`}`,
          product_id: odooId,
          product_uom_qty: quantity,
          product_uom: uomId,
          location_id: locId,
          location_dest_id: customerLocId,
        }]],
      });

      const pickingId = Number(pickingResult?.id ?? pickingResult);
      if (!pickingId) {
        this.logger.warn(`No se pudo crear stock.picking para producto Odoo ${odooId}`);
        return 'failed';
      }

      // Confirmar la transferencia (draft → confirmed)
      await this.cb.ejecutarMetodoOdoo('stock.picking', 'action_confirm', [pickingId]);
      this.logger.log(`stock.picking #${pickingId} confirmado para producto Odoo ${odooId}`);

      // Asignar cantidades (reservar)
      try {
        await this.cb.ejecutarMetodoOdoo('stock.picking', 'action_assign', [pickingId]);
      } catch (assignErr: any) {
        this.logger.warn(`action_assign falló para stock.picking #${pickingId}: ${assignErr.message} — continuando con done`);
      }

      // Marcar como done (completar la transferencia)
      await this.cb.ejecutarMetodoOdoo('stock.picking', 'button_validate', [pickingId]);
      this.logger.log(`stock.picking #${pickingId} completado (done): ${quantity} uds deducidas de producto Odoo ${odooId}`);

      // ══ LOG: Stock actual en Odoo después de deducción ══ 
      try {
        const quantsAfter: any = await this.cb.buscarRegistrosOdoo(
          'stock.quant',
          [['product_id', '=', odooId], ['location_id', '=', locId]],
          ['inventory_quantity'],
          1,
        );
        const stockAfter = Number(quantsAfter?.[0]?.inventory_quantity ?? stockBefore);
        this.logger.log(`Odoo AFTER stock: productId=${odooId}, quantity=${stockAfter}`);
      } catch (logErr: any) {
        this.logger.warn(`No se pudo obtener stock posterior de Odoo: ${logErr.message}`);
      }

      return 'ok';
    } catch (error: any) {
      this.logger.error(`Error deduciendo stock en Odoo para producto localId=${localProductId}: ${error.message}`);
      return 'failed';
    }
  }

  // ─── Cron: sincronización desde Odoo ───────────────────────────────

  @Cron('*/5 * * * *')
  async syncWithOdoo(): Promise<void> {
    this.logger.log(`Iniciando sincronización de inventario desde Odoo (${this.locationName})`);

    try {
      const locId = await this.getAl4LocationId();
      if (!locId) {
        this.logger.warn(`${this.locationName} no encontrada — se omite sincronización`);
        return;
      }

      const quants: any = await this.cb.buscarRegistrosOdoo(
        'stock.quant',
        [['location_id', 'child_of', locId]],
        ['product_id', 'quantity', 'inventory_quantity'],
        10000,
      );

      const stockMap = new Map<number, number>();
      for (const q of quants) {
        const odooId = Array.isArray(q.product_id) ? q.product_id[0] : q.product_id;
        if (typeof odooId !== 'number') continue;
        const qQty = Number(q.quantity) || 0;
        const invQty = Number(q.inventory_quantity) || 0;
        const effectiveQty = qQty > 0 ? qQty : invQty;
        if (effectiveQty > 0) {
          stockMap.set(odooId, (stockMap.get(odooId) || 0) + effectiveQty);
        }
      }

      if (stockMap.size === 0) {
        this.logger.log(`No se encontraron productos con existencias en ${this.locationName}`);
        return;
      }

      // inventory_items no guarda odoo_id: el vínculo odooId → producto local
      // vive en el catálogo de product-service.
      const localToOdooMap = new Map<number, number>();
      try {
        const res = await this.cb.httpGet(`${this.productServiceUrl}/api/v1/products`, {
          params: { take: 10000 },
        });
        const productos: any[] = Array.isArray(res?.data) ? res.data : (res?.data?.data ?? []);
        for (const p of productos) {
          const odooId = Number(p.odooId ?? p.odoo_id);
          if (p.id && odooId) localToOdooMap.set(odooId, Number(p.id));
        }
      } catch (e: any) {
        this.logger.warn(`No se pudo obtener catálogo de product-service para mapear odooId: ${e.message}`);
      }

      if (localToOdooMap.size === 0) {
        this.logger.warn('Mapa odooId→productId vacío: se omite sincronización de inventario');
        return;
      }

      const existentes = new Set(
        (await this.inventoryRepo.find({ select: ['productId'] })).map((i) => i.productId),
      );

      let synced = 0;
      for (const [odooId, qty] of stockMap) {
        const localId = localToOdooMap.get(odooId);
        if (!localId) continue;

        // `stockDisponible` es stock físico local: el quant de Odoo menos el
        // delta pendiente (ventas/reembolsos locales que Odoo aún no refleja).
        // Sin ese delta, el cron cada 5 s resucitaba unidades ya vendidas
        // cuando Odoo iba por detrás. `stock_reservado` no se toca nunca aquí:
        // las reservas vigentes sobreviven a la sincronización.
        const odooSyncedAt = new Date();
        if (existentes.has(localId)) {
          await this.inventoryRepo
            .createQueryBuilder()
            .update(InventoryItem)
            .set({
              stockDisponible: () => 'GREATEST(:odooQty - COALESCE(stock_pendiente_odoo, 0), 0)',
              odooSyncedAt,
            })
            .setParameters({ odooQty: qty })
            .where('product_id = :localId', { localId })
            .execute();
        } else {
          await this.inventoryRepo.save(
            this.inventoryRepo.create({
              productId: localId,
              stockDisponible: Math.max(0, qty),
              stockReservado: 0,
              stockPendienteOdoo: 0,
              stockMinimo: 5,
              odooSyncedAt,
            }),
          );
          existentes.add(localId);
        }
        synced++;
      }

      this.logger.log(`Sincronización Odoo completada: ${synced} productos actualizados`);
    } catch (err: any) {
      this.logger.error(`Error en sincronización Odoo: ${err.message}`);
    }
  }

  /**
   * Cron cada 3 minutos: reintenta deducciones de stock fallidas por falta de items.
   * Busca claves inventory:payment-retry:* en Redis y reintenta fetchOrderItems.
   */
  @Cron('*/3 * * * *')
  async procesarReintentosPaymentRetry(): Promise<void> {
    try {
      const keys = await this.redisService.keys('inventory:payment-retry:*');
      if (!keys.length) return;

      for (const key of keys) {
        const raw = await this.redisService.get(key);
        if (!raw) continue;

        const entry = JSON.parse(raw);
        if (entry.attempt >= 5) {
          this.logger.error(`Reintento payment-retry agotado (5 intentos): orderId=${entry.orderId} — requiere intervención manual`);
          await this.dlqRepo.save({
            tipo: 'payment_retry',
            origen: 'procesarReintentosPaymentRetry',
            orderId: entry.orderId,
            productId: null,
            payload: entry,
            error: 'No se encontraron items tras 5 reintentos — deducción de stock omitida',
            intentos: entry.attempt,
            estado: 'pendiente',
          });
          await this.outbox.guardar(EventChannels.INVENTORY_FAILED, {
            orderId: entry.orderId,
            error: 'No se encontraron items tras 5 reintentos — deducción de stock omitida',
          });
          await this.redisService.del(key);
          continue;
        }

        this.logger.log(`Reintentando payment-retry: orderId=${entry.orderId}, intento=${entry.attempt + 1}`);
        const items = await this.fetchOrderItems(entry.orderId);
        if (items.length) {
          await this.redisService.del(key);
          await this.handlePaymentCompleted({
            orderId: entry.orderId,
            status: entry.status,
            transactionId: entry.transactionId,
            items,
          });
          this.logger.log(`Reintento payment-retry exitoso: orderId=${entry.orderId}`);
        } else {
          entry.attempt++;
          await this.redisService.set(key, JSON.stringify(entry), 86400 * 3);
        }
      }
    } catch (err: any) {
      this.logger.error(`Error procesando reintentos payment-retry: ${err.message}`);
    }
  }
}
