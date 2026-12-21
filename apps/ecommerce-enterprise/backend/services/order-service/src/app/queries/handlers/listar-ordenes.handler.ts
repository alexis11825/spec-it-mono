import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { ListarOrdenesQuery } from '../listar-ordenes.query';
import { OrderService } from '../../order.service';

@QueryHandler(ListarOrdenesQuery)
export class ListarOrdenesHandler implements IQueryHandler<ListarOrdenesQuery> {
  constructor(private readonly orderService: OrderService) {}

  async execute(query: ListarOrdenesQuery) {
    return this.orderService.obtenerTodas(query.userId, query.page, query.limit, {
      status: query.status,
      from: query.from,
      to: query.to,
      q: query.q,
    });
  }
}
