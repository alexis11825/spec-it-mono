import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { ObtenerOrdenQuery } from '../obtener-orden.query';
import { OrderService } from '../../order.service';

@QueryHandler(ObtenerOrdenQuery)
export class ObtenerOrdenHandler implements IQueryHandler<ObtenerOrdenQuery> {
  constructor(private readonly orderService: OrderService) {}

  async execute(query: ObtenerOrdenQuery) {
    if (query.userId) {
      return this.orderService.obtenerPorIdYUserId(query.id, query.userId);
    }
    return this.orderService.obtenerPorId(query.id);
  }
}
