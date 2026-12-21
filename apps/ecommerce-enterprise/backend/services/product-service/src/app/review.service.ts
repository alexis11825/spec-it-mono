import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Review } from './review.entity';
import { Product } from './product.entity';
import { CrearResenaDto } from './dto/crear-resena.dto';

@Injectable()
export class ReviewService {
  private readonly logger = new Logger(ReviewService.name);

  constructor(
    @InjectRepository(Review)
    private readonly reviewRepo: Repository<Review>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
  ) {}

  async crear(dto: CrearResenaDto): Promise<Review> {
    const producto = await this.productRepo.findOneBy({ id: dto.productId, activo: true });
    if (!producto) throw new NotFoundException(`Producto #${dto.productId} no encontrado`);

    const resena = this.reviewRepo.create(dto);
    const guardada = await this.reviewRepo.save(resena);

    await this.actualizarCalificacionPromedio(dto.productId);

    return guardada;
  }

  async obtenerPorProducto(productId: number): Promise<Review[]> {
    return this.reviewRepo.find({
      where: { productId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Listado global para moderación. Incluye el nombre del producto para que el
   * panel de administración no tenga que cruzar IDs manualmente.
   */
  async obtenerTodos(limite = 200): Promise<(Review & { nombreProducto: string | null })[]> {
    const resenas = await this.reviewRepo.find({
      relations: ['product'],
      order: { createdAt: 'DESC' },
      take: limite,
    });
    return resenas.map(r => ({
      ...r,
      nombreProducto: r.product?.nombre ?? null,
    }));
  }

  async obtenerPorId(id: number): Promise<Review> {
    const resena = await this.reviewRepo.findOneBy({ id });
    if (!resena) throw new NotFoundException(`Reseña #${id} no encontrada`);
    return resena;
  }

  async eliminar(id: number): Promise<{ eliminado: boolean }> {
    const resena = await this.obtenerPorId(id);
    await this.reviewRepo.remove(resena);
    await this.actualizarCalificacionPromedio(resena.productId);
    return { eliminado: true };
  }

  private async actualizarCalificacionPromedio(productId: number): Promise<void> {
    const resultado = await this.reviewRepo
      .createQueryBuilder('r')
      .select('AVG(r.calificacion)', 'promedio')
      .where('r.product_id = :productId', { productId })
      .getRawOne();

    const promedio = resultado?.promedio ? parseFloat(parseFloat(resultado.promedio).toFixed(2)) : null;

    await this.productRepo.update(productId, { calificacion: promedio });
    this.logger.log(`Calificación promedio del producto #${productId} actualizada a ${promedio}`);
  }
}
