import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { OdooService } from '@project/odoo-client';
import { Repository } from 'typeorm';
import { SupplierPurchase } from './supplier-purchase.entity';

/** Días de histórico en la primera sincronización (tabla vacía). */
const DIAS_INICIAL = 365;
/** Solape para recoger órdenes que cambian de estado o de fecha. */
const DIAS_SOLAPE = 7;
const MAX_ORDENES = 5000;
const MAX_LINEAS = 20000;

type Many2One = [number, string] | number | false | null;

interface OrdenOdoo {
  id: number;
  name: string;
  partner_id: Many2One;
  date_order: string | false;
  currency_id: Many2One;
  state: string;
}

/**
 * Sincroniza las líneas de compra reales desde Odoo
 * (`purchase.order` + `purchase.order.line`) a `supplier_purchases`.
 * Si el módulo `purchase` no está instalado se avisa una vez y se omite,
 * sin romper el arranque ni el resto de la sincronización de productos.
 */
@Injectable()
export class SupplierPurchaseSyncService {
  private readonly logger = new Logger(SupplierPurchaseSyncService.name);

  /** Evita repetir la llamada a Odoo en cada ciclo si falta el módulo. */
  private moduloAusente = false;

  constructor(
    private readonly odoo: OdooService,
    @InjectRepository(SupplierPurchase) private readonly repo: Repository<SupplierPurchase>,
  ) {}

  @Cron('0 */10 * * * *')
  async syncPurchases(): Promise<{ ordenes: number; lineas: number }> {
    if (this.moduloAusente) return { ordenes: 0, lineas: 0 };

    try {
      const desde = await this.calcularDesde();

      const ordenes = (await this.odoo.searchRead(
        'purchase.order',
        [['date_order', '>=', desde.toISOString()]],
        ['id', 'name', 'partner_id', 'date_order', 'currency_id', 'state'],
        MAX_ORDENES,
      )) as OrdenOdoo[];

      if (!ordenes.length) {
        this.logger.log('Sin órdenes de compra nuevas en el período consultado');
        return { ordenes: 0, lineas: 0 };
      }

      const porId = new Map<number, OrdenOdoo>(ordenes.map((o) => [o.id, o]));

      const lineas = await this.odoo.searchRead(
        'purchase.order.line',
        [['order_id', 'in', [...porId.keys()]]],
        ['id', 'order_id', 'product_id', 'name', 'product_qty', 'price_unit', 'price_subtotal'],
        MAX_LINEAS,
      );

      const filas = lineas
        .map((linea: any) => this.aFila(linea, porId))
        .filter((fila): fila is SupplierPurchase => fila !== null);

      if (filas.length) {
        await this.repo
          .createQueryBuilder()
          .insert()
          .into(SupplierPurchase)
          .values(filas)
          .orUpdate(
            [
              'supplier_id',
              'supplier_name',
              'product_odoo_id',
              'product_name',
              'qty',
              'price_unit',
              'subtotal',
              'currency',
              'order_name',
              'state',
              'ordered_at',
              'synced_at',
            ],
            ['odoo_line_id'],
          )
          .execute();
      }

      this.logger.log(
        `Compras sincronizadas: ${ordenes.length} órdenes, ${filas.length} líneas (desde ${desde.toISOString().slice(0, 10)})`,
      );
      return { ordenes: ordenes.length, lineas: filas.length };
    } catch (e: any) {
      const mensaje = String(e?.message ?? e);
      if (/doesn't exist|no existe|Object purchase/i.test(mensaje)) {
        this.moduloAusente = true;
        this.logger.warn(
          'El módulo purchase no está instalado en Odoo: se omite la sincronización de compras hasta que exista purchase.order',
        );
      } else {
        this.logger.error(`Error sincronizando compras de Odoo: ${mensaje}`);
      }
      return { ordenes: 0, lineas: 0 };
    }
  }

  /** Ventana incremental: última compra guardada menos el solape, o un año. */
  private async calcularDesde(): Promise<Date> {
    const filas = await this.repo.query('SELECT MAX(ordered_at) AS ultima FROM supplier_purchases');
    const ultima = filas?.[0]?.ultima ? new Date(filas[0].ultima) : null;
    const base = ultima
      ? new Date(ultima.getTime() - DIAS_SOLAPE * 24 * 60 * 60 * 1000)
      : new Date(Date.now() - DIAS_INICIAL * 24 * 60 * 60 * 1000);
    return base;
  }

  private aFila(linea: any, ordenes: Map<number, OrdenOdoo>): SupplierPurchase | null {
    const ordenId = this.aId(linea.order_id);
    const orden = ordenId !== null ? ordenes.get(ordenId) : undefined;
    if (!orden) return null;

    const supplierId = this.aId(orden.partner_id);
    const supplierName = Array.isArray(orden.partner_id) ? orden.partner_id[1] : null;
    const productId = this.aId(linea.product_id);
    const productName = Array.isArray(linea.product_id) ? linea.product_id[1] : null;
    const moneda = Array.isArray(orden.currency_id) ? orden.currency_id[1] : null;

    const fila = new SupplierPurchase();
    fila.odooLineId = Number(linea.id);
    fila.supplierId = supplierId;
    fila.supplierName = supplierName ? String(supplierName).slice(0, 200) : null;
    fila.productOdooId = productId;
    fila.productName = linea.name
      ? String(linea.name).slice(0, 200)
      : productName
        ? String(productName).slice(0, 200)
        : null;
    fila.qty = Number(linea.product_qty) || 0;
    fila.priceUnit = Number(linea.price_unit) || 0;
    fila.subtotal = Number(linea.price_subtotal) || 0;
    fila.currency = String(moneda ?? 'CUP').slice(0, 3).toUpperCase();
    fila.orderName = orden.name ? String(orden.name).slice(0, 64) : null;
    fila.state = orden.state ?? null;
    fila.orderedAt = this.aFecha(orden.date_order);
    fila.syncedAt = new Date();
    return fila;
  }

  private aId(valor: Many2One | undefined): number | null {
    if (Array.isArray(valor)) return typeof valor[0] === 'number' ? valor[0] : null;
    return typeof valor === 'number' ? valor : null;
  }

  /**
   * Odoo devuelve las fechas en UTC sin zona ("2026-01-01 10:00:00"); se marcan
   * como UTC para que Postgres no las reinterprete en la zona del servidor.
   */
  private aFecha(valor: string | false): Date | null {
    if (!valor) return null;
    const texto = String(valor);
    const fecha = new Date(texto.includes('T') ? texto : `${texto.replace(' ', 'T')}Z`);
    return Number.isNaN(fecha.getTime()) ? null : fecha;
  }
}
