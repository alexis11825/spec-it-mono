import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { ObtenerProductoQuery } from '../obtener-producto.query';
import { ProductService } from '../../product.service';

@QueryHandler(ObtenerProductoQuery)
export class ObtenerProductoHandler implements IQueryHandler<ObtenerProductoQuery> {
  constructor(private readonly productService: ProductService) {}

  async execute(query: ObtenerProductoQuery) {
    const producto = await this.productService.obtenerPorId(query.id);
    return { ...producto, stockDisponible: producto.stock ?? 0 };
  }
}
