import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { ListarProductosQuery } from '../listar-productos.query';
import { ProductService } from '../../product.service';

@QueryHandler(ListarProductosQuery)
export class ListarProductosHandler implements IQueryHandler<ListarProductosQuery> {
  constructor(private readonly productService: ProductService) {}

  async execute(query: ListarProductosQuery) {
    return this.productService.obtenerCatalogoCompleto(query.skip, query.take);
  }
}
