import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CrearProductoCommand } from '../crear-producto.command';
import { ProductService } from '../../product.service';

@CommandHandler(CrearProductoCommand)
export class CrearProductoHandler implements ICommandHandler<CrearProductoCommand> {
  constructor(private readonly productService: ProductService) {}

  async execute(command: CrearProductoCommand) {
    return this.productService.crear({
      nombre: command.nombre,
      descripcion: command.descripcion,
      precio: command.precio,
      stock: command.stock,
      imagen: command.imagen,
      especificaciones: command.especificaciones,
      imagenes: command.imagenes,
      categoria: command.categoria,
    });
  }
}
