import { Controller, Get, Post, Delete, Param, Body, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UseGuards } from '@nestjs/common';

@ApiTags('Reseñas')
@Controller('reviews')
export class ReviewProxyController {
  constructor(private readonly proxy: HttpProxyService) {}

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar todas las reseñas (solo admin)' })
  listarTodas() {
    return this.proxy.forward('products', 'reviews', 'GET');
  }

  @Get('product/:productId')
  @ApiOperation({ summary: 'Obtener reseñas de un producto' })
  obtenerPorProducto(@Param('productId') productId: string) {
    return this.proxy.forward('products', `reviews/product/${productId}`, 'GET');
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener reseña por ID' })
  obtenerPorId(@Param('id') id: string) {
    return this.proxy.forward('products', `reviews/${id}`, 'GET');
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Crear una reseña (usuarios autenticados)' })
  crear(@Body() body: Record<string, unknown>, @Req() req: any) {
    const payload = {
      ...body,
      usuarioId: req.user?.id,
      nombreUsuario: req.user?.email || 'Usuario',
    };
    return this.proxy.forward('products', 'reviews', 'POST', payload);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Eliminar una reseña' })
  eliminar(@Param('id') id: string) {
    return this.proxy.forward('products', `reviews/${id}`, 'DELETE');
  }
}
