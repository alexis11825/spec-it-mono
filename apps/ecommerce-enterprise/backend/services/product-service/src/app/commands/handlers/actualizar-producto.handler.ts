import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { ActualizarProductoCommand } from '../actualizar-producto.command';
import { ProductService } from '../../product.service';

@CommandHandler(ActualizarProductoCommand)
export class ActualizarProductoHandler implements ICommandHandler<ActualizarProductoCommand> {
  constructor(private readonly productService: ProductService) {}

  async execute(command: ActualizarProductoCommand) {
    return this.productService.actualizar(command.id, command.datos);
  }
}
