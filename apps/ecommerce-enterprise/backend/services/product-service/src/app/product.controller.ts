import { Controller, Get, Param, Post, Body, Patch, Delete, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Public } from '@project/service-auth';
import { ProductService } from './product.service';
import { OdooSyncService } from './odoo-sync.service';
import { CrearProductoCommand } from './commands/crear-producto.command';
import { ActualizarProductoCommand } from './commands/actualizar-producto.command';
import { EliminarProductoCommand } from './commands/eliminar-producto.command';
import { ObtenerProductoQuery } from './queries/obtener-producto.query';
import { ListarProductosQuery } from './queries/listar-productos.query';
import { CrearProductoDto } from './dto/crear-producto.dto';
import { ActualizarProductoDto } from './dto/actualizar-producto.dto';

@Controller('products')
export class ProductController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly productService: ProductService,
    private readonly odooSyncService: OdooSyncService,
  ) {}

  @Public()
  @Get()
  obtenerTodos(@Query('skip') skip?: string, @Query('take') take?: string) {
    return this.queryBus.execute(new ListarProductosQuery(skip ? +skip : undefined, take ? +take : undefined));
  }

  @Public()
  @Get('catalogo-completo')
  obtenerCatalogoCompleto(@Query('skip') skip?: string, @Query('take') take?: string) {
    return this.productService.obtenerCatalogoCompleto(skip ? +skip : undefined, take ? +take : undefined);
  }

  @Public()
  @Get('categories')
  obtenerCategorias() {
    return this.productService.obtenerCategorias();
  }

  @Public()
  @Get('count')
  contar() {
    return this.productService.count();
  }

  @Public()
  @Get('with-stock')
  obtenerConStock() {
    return this.productService.obtenerConStock();
  }

  @Public()
  @Get('admin')
  obtenerTodosAdmin() {
    return this.productService.obtenerTodosAdmin();
  }

  @Public()
  @Post('sync-odoo')
  sincronizarOdoo() {
    return this.odooSyncService.syncProducts();
  }

  @Public()
  @Get(':id')
  obtenerPorId(@Param('id') id: string) {
    return this.queryBus.execute(new ObtenerProductoQuery(+id));
  }

  @Post()
  crear(@Body() dto: CrearProductoDto) {
    return this.commandBus.execute(
      new CrearProductoCommand(dto.nombre, dto.descripcion, dto.precio, dto.stock, dto.imagen, dto.especificaciones, dto.imagenes, dto.categoria),
    );
  }

  @Patch(':id')
  actualizar(@Param('id') id: string, @Body() dto: ActualizarProductoDto) {
    return this.commandBus.execute(new ActualizarProductoCommand(+id, dto));
  }

  @Delete(':id')
  eliminar(@Param('id') id: string) {
    return this.commandBus.execute(new EliminarProductoCommand(+id));
  }
}
