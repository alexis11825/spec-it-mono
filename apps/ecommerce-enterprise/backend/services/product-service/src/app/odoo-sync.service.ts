import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { OdooService } from '@project/odoo-client';
import { Repository, In } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { Product } from './product.entity';

/**
 * Sincroniza productos desde Odoo a la tabla PostgreSQL local.
 * Solo sincroniza los productos que tienen existencias en
 * la ubicación configurada (ODOO_LOCATION_NAME) y sub-ubicaciones via child_of.
 * Usa inventory_quantity (Odoo 18) para leer el stock real.
 * Se ejecuta cada 2 minutos.
 */
@Injectable()
export class OdooSyncService {
  private readonly logger = new Logger(OdooSyncService.name);

  /** Nombre de la ubicación interna (fuente de la verdad para el inventario). */
  private readonly locationName: string;

  /** ID en caché de la ubicación. */
  private al4LocationId: number | null = null;

  constructor(
    private readonly odoo: OdooService,
    @InjectRepository(Product) private readonly productRepo: Repository<Product>,
    private readonly configService: ConfigService,
  ) {
    this.locationName = this.configService.get<string>('ODOO_LOCATION_NAME', 'AL4/Existencias/Estanteria A');
  }

  /** Obtiene (y cachea) el ID de la ubicación configurada. */
  private async getAl4LocationId(): Promise<number | null> {
    if (this.al4LocationId) return this.al4LocationId;
    try {
      const locations = await this.odoo.searchRead(
        'stock.location',
        [['complete_name', '=', this.locationName]],
        ['id', 'complete_name'],
        1,
      );
      if (locations.length) {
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

  @Cron('0 */5 * * * *')
  async syncProducts(): Promise<void> {
    this.logger.log(`Inicio de sincronización de productos desde Odoo (${this.locationName})`);
    try {
      const locId = await this.getAl4LocationId();
      if (!locId) {
        this.logger.warn(`${this.locationName} no encontrada — se omite sincronización`);
        return;
      }

      // 1. Obtener quants con stock en AL4/Existencias/Estanteria A y sub-ubicaciones (child_of)
      const quants = await this.odoo.searchRead(
        'stock.quant',
        [['location_id', 'child_of', locId]],
        ['product_id', 'quantity', 'inventory_quantity'],
        10000,
      );
      if (!quants.length) {
        this.logger.warn(`No se encontraron quants en ${this.locationName}`);
        return;
      }

      // 2. Construir mapa de stock y lista de IDs de productos
      const stockMap = new Map<number, number>();
      const productIds: number[] = [];
      for (const q of quants) {
        const productId = Array.isArray(q.product_id) ? q.product_id[0] : q.product_id;
        if (typeof productId !== 'number') continue;
        const qQty = Number(q.quantity) || 0;
        const invQty = Number(q.inventory_quantity) || 0;
        const effectiveQty = qQty > 0 ? qQty : invQty;
        if (effectiveQty <= 0) continue;
        const prev = stockMap.get(productId) || 0;
        stockMap.set(productId, prev + effectiveQty);
        if (!productIds.includes(productId)) productIds.push(productId);
      }

      this.logger.log(`Productos asociados a quants en ${this.locationName}: ${productIds.length}`);

      // 3. Obtener detalles de los productos activos
      let odooProducts: any[] = [];
      if (productIds.length) {
        odooProducts = await this.odoo.searchRead(
          'product.product',
          [
            ['id', 'in', productIds],
            ['active', '=', true],
            ['type', '!=', 'service'],
          ],
          ['id', 'name', 'default_code', 'list_price', 'standard_price', 'type', 'active', 'image_1920', 'description', 'description_sale'],
          10000,
        );
      } else {
        this.logger.log('No hay productos con stock en AL4');
        return;
      }

      // 4. Batch upsert usando INSERT ... ON CONFLICT
      if (odooProducts.length) {
        // Fetch product attributes for specifications
        const productOdooIds = odooProducts.filter((p: any) => typeof p.id === 'number' && p.active).map((p: any) => p.id);
        const specMap = await this.obtenerAtributosProducto(productOdooIds);
        const proveedores = await this.obtenerProveedores(productOdooIds);

        const values = odooProducts
          .filter((p: any) => typeof p.id === 'number' && !isNaN(p.id) && p.active)
          .map((p: any) => ({
            odooId: p.id,
            nombre: p.name,
            codigo: p.default_code || null,
            descripcion: p.description_sale || p.description || p.name || '',
            precio: Number(p.list_price) || 0,
            costo: Number(p.standard_price) || 0,
            currency: 'CUP',
            stock: Number(stockMap.get(p.id)) || 0,
            imagen: p.image_1920 ? `data:image/jpeg;base64,${p.image_1920}` : null,
            especificaciones: specMap.get(p.id) || null,
            supplierId: proveedores.get(p.id)?.supplierId ?? null,
            supplierName: proveedores.get(p.id)?.supplierName ?? null,
            activo: true,
          }));

        if (values.length) {
          // `orUpdate` de TypeORM recibe nombres de columna de la BD, no
          // propiedades del entity: `costo` se persiste en `cost_price`.
          await this.productRepo
            .createQueryBuilder()
            .insert()
            .into(Product)
            .values(values)
            .orUpdate(
              ['nombre', 'codigo', 'descripcion', 'precio', 'cost_price', 'currency', 'stock', 'imagen', 'especificaciones', 'supplier_id', 'supplier_name', 'activo'],
              ['odoo_id'],
            )
            .execute();

          this.logger.log(`Upsert batch: ${values.length} productos sincronizados`);
        }
      }

      // 5. Marcar como inactivos los productos con odooId que ya no están en AL4
      //    (se excluyen los productos sin odooId, que son seed/manuales)
      const syncedOdooIds = odooProducts
        .filter((p: any) => typeof p.id === 'number' && p.active)
        .map((p: any) => p.id);

      if (syncedOdooIds.length) {
        const staleResult = await this.productRepo
          .createQueryBuilder('p')
          .where('p.activo = true')
          .andWhere('p.odoo_id IS NOT NULL')
          .andWhere('p.odoo_id NOT IN (:...syncedOdooIds)', { syncedOdooIds })
          .getMany();

        if (staleResult.length) {
          staleResult.forEach(p => (p.activo = false));
          await this.productRepo.save(staleResult);
          this.logger.log(`${staleResult.length} productos marcados como inactivos (no provenientes de ${this.locationName})`);
        }
      }

      this.logger.log(`Sincronización completada: ${odooProducts.length} productos sincronizados desde ${this.locationName}`);
    } catch (error: any) {
      this.logger.error(`Error en sincronización Odoo: ${error.message}`);
    }
  }

  /**
   * Obtiene los atributos de producto (product.attribute) desde Odoo
   * y los convierte en un mapa de especificaciones por product ID.
   */
  private async obtenerAtributosProducto(productIds: number[]): Promise<Map<number, Record<string, string>>> {
    const specMap = new Map<number, Record<string, string>>();
    if (!productIds.length) return specMap;

    try {
      // 1. Find the product.template for each product.product (variant)
      const products = await this.odoo.searchRead(
        'product.product',
        [['id', 'in', productIds]],
        ['id', 'product_tmpl_id'],
        10000,
      );

      const variantToTemplate = new Map<number, number>();
      const templateIds: number[] = [];
      for (const p of products) {
        const tmplId = Array.isArray(p.product_tmpl_id) ? p.product_tmpl_id[0] : p.product_tmpl_id;
        if (typeof tmplId === 'number' && typeof p.id === 'number') {
          variantToTemplate.set(p.id, tmplId);
          if (!templateIds.includes(tmplId)) templateIds.push(tmplId);
        }
      }

      if (!templateIds.length) return specMap;

      // 2. Get attribute lines for those templates
      const lines = await this.odoo.searchRead(
        'product.template.attribute.line',
        [['product_tmpl_id', 'in', templateIds]],
        ['product_tmpl_id', 'attribute_id', 'value_ids'],
        10000,
      );

      if (!lines.length) return specMap;

      // 3. Collect attribute and value IDs
      const attrIds = new Set<number>();
      const valIds = new Set<number>();
      for (const line of lines) {
        const aId = Array.isArray(line.attribute_id) ? line.attribute_id[0] : line.attribute_id;
        if (typeof aId === 'number') attrIds.add(aId);
        const vIds: number[] = Array.isArray(line.value_ids) ? line.value_ids : [line.value_ids].filter(Boolean);
        for (const v of vIds) if (typeof v === 'number') valIds.add(v);
      }

      // 4. Fetch attribute names
      const attrNames = new Map<number, string>();
      if (attrIds.size) {
        const attrs = await this.odoo.searchRead('product.attribute', [['id', 'in', [...attrIds]]], ['id', 'name'], 1000);
        for (const a of attrs) attrNames.set(a.id, a.name);
      }

      // 5. Fetch value names
      const valNames = new Map<number, string>();
      if (valIds.size) {
        const vals = await this.odoo.searchRead('product.attribute.value', [['id', 'in', [...valIds]]], ['id', 'name'], 10000);
        for (const v of vals) valNames.set(v.id, v.name);
      }

      // 6. Build spec per template, then map to each variant
      const templateSpecs = new Map<number, Record<string, string>>();
      for (const line of lines) {
        const tmplId = Array.isArray(line.product_tmpl_id) ? line.product_tmpl_id[0] : line.product_tmpl_id;
        const aId = Array.isArray(line.attribute_id) ? line.attribute_id[0] : line.attribute_id;
        const vIds: number[] = Array.isArray(line.value_ids) ? line.value_ids : [line.value_ids].filter(Boolean);
        const attrName = attrNames.get(aId);
        const valStr = vIds.map(v => valNames.get(v)).filter(Boolean).join(', ');
        if (!attrName || !valStr || typeof tmplId !== 'number') continue;
        if (!templateSpecs.has(tmplId)) templateSpecs.set(tmplId, {});
        templateSpecs.get(tmplId)![attrName] = valStr;
      }

      // 7. Map template specs back to variant IDs
      for (const [variantId, tmplId] of variantToTemplate) {
        const specs = templateSpecs.get(tmplId);
        if (specs) specMap.set(variantId, specs);
      }
    } catch (e: any) {
      this.logger.warn(`No se pudieron obtener atributos de producto: ${e.message}`);
    }

    return specMap;
  }

  /**
   * Proveedor principal de cada producto desde `product.supplierinfo`.
   * El vínculo cuelga de la plantilla, no de la variante, y una plantilla puede
   * tener varios proveedores. En Odoo 18 todos suelen compartir `sequence`, así
   * que se elige el de **menor `price`** (y ante empate, menor `sequence` y luego
   * menor id). Un precio ausente o no positivo cuenta como infinito para que no
   * gane un registro sin precio.
   */
  private async obtenerProveedores(
    productIds: number[],
  ): Promise<Map<number, { supplierId: number; supplierName: string }>> {
    const proveedores = new Map<number, { supplierId: number; supplierName: string }>();
    if (!productIds.length) return proveedores;

    try {
      const variantes = await this.odoo.searchRead(
        'product.product',
        [['id', 'in', productIds]],
        ['id', 'product_tmpl_id'],
        10000,
      );

      const plantillaPorVariante = new Map<number, number>();
      const plantillaIds: number[] = [];
      for (const v of variantes) {
        const tmplId = Array.isArray(v.product_tmpl_id) ? v.product_tmpl_id[0] : v.product_tmpl_id;
        if (typeof tmplId === 'number' && typeof v.id === 'number') {
          plantillaPorVariante.set(v.id, tmplId);
          if (!plantillaIds.includes(tmplId)) plantillaIds.push(tmplId);
        }
      }
      if (!plantillaIds.length) return proveedores;

      const infos = await this.odoo.searchRead(
        'product.supplierinfo',
        [['product_tmpl_id', 'in', plantillaIds]],
        ['id', 'product_tmpl_id', 'partner_id', 'price', 'sequence'],
        10000,
      );

      type Candidato = { supplierId: number; supplierName: string; price: number; sequence: number; id: number };
      const principalPorPlantilla = new Map<number, Candidato>();

      for (const info of infos) {
        const tmplId = Array.isArray(info.product_tmpl_id) ? info.product_tmpl_id[0] : info.product_tmpl_id;
        const partnerId = Array.isArray(info.partner_id) ? info.partner_id[0] : info.partner_id;
        const partnerName = Array.isArray(info.partner_id) ? info.partner_id[1] : null;
        if (typeof tmplId !== 'number' || typeof partnerId !== 'number') continue;

        const precio = Number(info.price);
        const candidato: Candidato = {
          supplierId: partnerId,
          supplierName: String(partnerName || `Proveedor ${partnerId}`),
          price: Number.isFinite(precio) && precio > 0 ? precio : Number.POSITIVE_INFINITY,
          sequence: Number(info.sequence) || 0,
          id: Number(info.id) || 0,
        };

        const actual = principalPorPlantilla.get(tmplId);
        if (!actual || this.esProveedorPreferido(candidato, actual)) {
          principalPorPlantilla.set(tmplId, candidato);
        }
      }

      for (const [variantId, tmplId] of plantillaPorVariante) {
        const principal = principalPorPlantilla.get(tmplId);
        if (principal) {
          proveedores.set(variantId, {
            supplierId: principal.supplierId,
            supplierName: principal.supplierName,
          });
        }
      }
    } catch (e: any) {
      this.logger.warn(`No se pudieron obtener proveedores de Odoo: ${e.message}`);
    }

    return proveedores;
  }

  /** Orden de preferencia: menor precio, luego menor `sequence`, luego menor id. */
  private esProveedorPreferido(
    candidato: { price: number; sequence: number; id: number },
    actual: { price: number; sequence: number; id: number },
  ): boolean {
    if (candidato.price !== actual.price) return candidato.price < actual.price;
    if (candidato.sequence !== actual.sequence) return candidato.sequence < actual.sequence;
    return candidato.id < actual.id;
  }
}
