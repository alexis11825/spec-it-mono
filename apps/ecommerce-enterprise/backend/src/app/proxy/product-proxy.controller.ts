import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Permission } from '../auth/permission.decorator';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';

@ApiTags('Productos')
@Controller('products')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProductProxyController {
  constructor(private readonly proxy: HttpProxyService) {}

  @Public()
  @Get('with-stock')
  @ApiOperation({ summary: 'Listar productos con stock disponible' })
  listarConStock() {
    return this.proxy.forward('products', 'products/with-stock', 'GET');
  }

  @Public()
  @Post('sync-odoo')
  @ApiOperation({ summary: 'Sincronizar productos desde Odoo' })
  sincronizarOdoo() {
    return this.proxy.forward('products', 'products/sync-odoo', 'POST');
  }

  @Public()
  @Get('catalogo-completo')
  @ApiOperation({ summary: 'Catálogo completo con stock disponible' })
  catalogoCompleto() {
    return this.proxy.forward('products', 'products/catalogo-completo', 'GET');
  }

  @Public()
  @Get('categories')
  @ApiOperation({ summary: 'Obtener categorías de productos' })
  categorias() {
    return this.proxy.forward('products', 'products/categories', 'GET');
  }

  @Public()
  @Get('count')
  @ApiOperation({ summary: 'Obtener cantidad total de productos' })
  contar() {
    return this.proxy.forward('products', 'products/count', 'GET');
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Listar productos' })
  listar() {
    return this.proxy.forward('products', 'products', 'GET');
  }

  @Get('admin')
  @Roles('admin', 'gestor_tienda', 'editor_contenido', 'solo_lectura')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar todos los productos para el panel (incluye ocultos)' })
  listarAdmin() {
    return this.proxy.forward('products', 'products/admin', 'GET');
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Obtener producto por ID' })
  obtener(@Param('id') id: string) {
    return this.proxy.forward('products', `products/${id}`, 'GET');
  }

  @Post()
  @Permission('productos', 'crear')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Crear producto (panel)' })
  crear(@Body() body: Record<string, unknown>) {
    return this.proxy.forward('products', 'products', 'POST', body);
  }

  @Patch(':id')
  @Permission('productos', 'editar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar producto (panel)' })
  actualizar(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.proxy.forward('products', `products/${id}`, 'PATCH', body);
  }

  @Delete(':id')
  @Permission('productos', 'eliminar')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Eliminar producto (panel)' })
  eliminar(@Param('id') id: string) {
    return this.proxy.forward('products', `products/${id}`, 'DELETE');
  }
}
