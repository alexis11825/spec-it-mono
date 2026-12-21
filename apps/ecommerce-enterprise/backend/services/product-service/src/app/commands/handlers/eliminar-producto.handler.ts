import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { EliminarProductoCommand } from '../eliminar-producto.command';
import { ProductService } from '../../product.service';

@CommandHandler(EliminarProductoCommand)
export class EliminarProductoHandler implements ICommandHandler<EliminarProductoCommand> {
  constructor(private readonly productService: ProductService) {}

  async execute(command: EliminarProductoCommand) {
    return this.productService.eliminar(command.id);
  }
}
