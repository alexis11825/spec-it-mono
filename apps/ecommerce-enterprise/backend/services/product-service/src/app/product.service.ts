import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, IsNull } from 'typeorm';
import { Product } from './product.entity';
import { RedisService } from '@project/redis';

/** TTL por defecto para caché de catálogo: 5 minutos */
const CACHE_TTL_CATALOGO = 300;
/** TTL por defecto para caché de producto individual: 2 minutos */
const CACHE_TTL_PRODUCTO = 120;

@Injectable()
export class ProductService {
  private readonly logger = new Logger(ProductService.name);

  constructor(
    @InjectRepository(Product)
    private readonly repo: Repository<Product>,
    private readonly redisService: RedisService,
  ) {}

  /**
   * Obtiene el catálogo completo de productos activos con su stock disponible.
   * Usa caché Redis con invalidación por eventos (stock actualizado → se limpia la clave).
   */
  async obtenerCatalogoCompleto(skip?: number, take?: number): Promise<Array<Product & { stockDisponible: number }>> {
    const defaultTake = 50;
    const s = skip ?? 0;
    const t = take ?? defaultTake;
    const cacheKey = `catalog:complete:${s}:${t}`;

    const cached = await this.redisService.get(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch { /* cache corrupta, continuar con BD */ }
    }

    const productos = await this.repo.find({
      where: { activo: true, odooId: Not(IsNull()) },
      order: { id: 'ASC' },
      skip: s,
      take: t,
    });

    const result = productos.map(p => ({
      ...p,
      stockDisponible: p.stock ?? 0,
    }));

    await this.redisService.set(cacheKey, JSON.stringify(result), CACHE_TTL_CATALOGO);
    return result;
  }

  async obtenerTodos(skip?: number, take?: number): Promise<Product[]> {
    const defaultTake = 50;
    return this.repo.find({
      where: { activo: true, odooId: Not(IsNull()) },
      order: { id: 'ASC' },
      skip: skip ?? 0,
      take: take ?? defaultTake,
    });
  }

  async count(): Promise<number> {
    return this.repo.count({ where: { activo: true, odooId: Not(IsNull()) } });
  }

  /**
   * Catálogo para el panel: incluye productos ocultos para poder reactivarlos.
   * No usa caché para que la vista refleje de inmediato los cambios de estado.
   */
  async obtenerTodosAdmin(): Promise<Array<Product & { stockDisponible: number }>> {
    const productos = await this.repo.find({
      where: { odooId: Not(IsNull()) },
      order: { id: 'ASC' },
    });
    return productos.map(p => ({
      ...p,
      stockDisponible: p.stock ?? 0,
    }));
  }

  async obtenerConStock(): Promise<Array<Product & { stockDisponible: number }>> {
    const cacheKey = 'catalog:withstock';

    const cached = await this.redisService.get(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch { /* cache corrupta */ }
    }

    const productos = await this.repo.find({ where: { activo: true, odooId: Not(IsNull()) } });
    const result = productos.map(p => ({
      ...p,
      stockDisponible: p.stock ?? 0,
    }));

    await this.redisService.set(cacheKey, JSON.stringify(result), CACHE_TTL_CATALOGO);
    return result;
  }

  async obtenerPorId(id: number): Promise<Product> {
    const cacheKey = `product:${id}`;

    const cached = await this.redisService.get(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch { /* cache corrupta */ }
    }

    const producto = await this.repo.findOneBy({ id, activo: true });
    if (!producto) throw new NotFoundException(`Producto #${id} no encontrado`);

    await this.redisService.set(cacheKey, JSON.stringify(producto), CACHE_TTL_PRODUCTO);
    return producto;
  }

  async crear(data: Partial<Product>): Promise<Product> {
    if (data.stock !== undefined && data.stock < 0) {
      throw new BadRequestException('El stock no puede ser negativo al crear el producto');
    }
    const producto = this.repo.create(data);
    const saved = await this.repo.save(producto);
    await this.invalidarCacheProducto(saved.id);
    return saved;
  }

  private async buscarPorIdParaEdicion(id: number): Promise<Product> {
    const producto = await this.repo.findOneBy({ id });
    if (!producto) throw new NotFoundException(`Producto #${id} no encontrado`);
    return producto;
  }

  async actualizar(id: number, data: Partial<Product>): Promise<Product> {
    if (data.stock !== undefined && data.stock < 0) {
      throw new BadRequestException('El stock no puede ser negativo al actualizar el producto');
    }
    const producto = await this.buscarPorIdParaEdicion(id);
    Object.assign(producto, data);
    const saved = await this.repo.save(producto);
    await this.invalidarCacheProducto(saved.id);
    return saved;
  }

  async eliminar(id: number): Promise<{ eliminado: boolean }> {
    const producto = await this.buscarPorIdParaEdicion(id);
    producto.activo = false; // Soft delete
    await this.repo.save(producto);
    await this.invalidarCacheProducto(id);
    return { eliminado: true };
  }

  async obtenerCategorias(): Promise<string[]> {
    const cacheKey = 'catalog:categorias';

    const cached = await this.redisService.get(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch { /* cache corrupta */ }
    }

    const result = await this.repo
      .createQueryBuilder('p')
      .select('DISTINCT p.categoria', 'categoria')
      .where('p.activo = true AND p.categoria IS NOT NULL AND p.odoo_id IS NOT NULL')
      .getRawMany();

    const categorias = result.map((r: any) => r.categoria);
    await this.redisService.set(cacheKey, JSON.stringify(categorias), CACHE_TTL_CATALOGO);
    return categorias;
  }

  /**
   * Invalida caché de un producto específico y del catálogo completo.
   * Se invoca al crear, actualizar o eliminar un producto.
   */
  private async invalidarCacheProducto(productId: number): Promise<void> {
    try {
      // Invalidar caché del producto individual
      await this.redisService.del(`product:${productId}`);

      // Invalidar todas las claves de catálogo (patrón catalog:*)
      const keys = await this.redisService.keys('catalog:*');
      if (keys.length > 0) {
        await this.redisService.del(...keys);
      }
    } catch (err: any) {
      this.logger.warn(`No se pudo invalidar caché para producto ${productId}: ${err.message}`);
    }
  }
}
