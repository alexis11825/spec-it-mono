import { Controller, Get, Post, Patch, Delete, Param, Body, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';

@ApiTags('Cupones')
@Controller('coupons')
export class CouponProxyController {
  constructor(private readonly proxy: HttpProxyService) {}

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar cupones (solo admin)' })
  listar() {
    return this.proxy.forward('orders', 'coupons', 'GET');
  }

  /**
   * La validación es pública porque el carrito de invitado también aplica
   * cupones. El `userId` con el que se comprueba el límite por usuario se toma
   * del token verificado (si hay sesión), nunca de la query: aceptarlo del
   * cliente permitía saltarse el límite usando el id de otra cuenta.
   */
  @Get('validate')
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Validar cupón (público, personalizado si hay sesión)' })
  validar(
    @Query('code') code: string,
    @Query('orderAmount') orderAmount: string | undefined,
    @Req() req: { user?: { id: number } },
  ) {
    let path = `coupons/validate?code=${encodeURIComponent(code)}`;
    if (orderAmount) path += `&orderAmount=${orderAmount}`;
    const userId = req.user?.id;
    if (userId) path += `&userId=${userId}`;
    return this.proxy.forward('orders', path, 'GET');
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener cupón por ID (solo admin)' })
  obtener(@Param('id') id: string) {
    return this.proxy.forward('orders', `coupons/${id}`, 'GET');
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Crear cupón (solo admin)' })
  crear(@Body() body: Record<string, unknown>) {
    return this.proxy.forward('orders', 'coupons', 'POST', body);
  }

  @Post('apply')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Aplicar cupón' })
  aplicar(@Body() body: Record<string, unknown>) {
    return this.proxy.forward('orders', 'coupons/apply', 'POST', body);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar cupón (solo admin)' })
  actualizar(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.proxy.forward('orders', `coupons/${id}`, 'PATCH', body);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Eliminar cupón (solo admin)' })
  eliminar(@Param('id') id: string) {
    return this.proxy.forward('orders', `coupons/${id}`, 'DELETE');
  }
}
