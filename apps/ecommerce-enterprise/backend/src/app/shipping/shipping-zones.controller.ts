import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { AdminGuard } from '../auth/admin.guard';
import { ShippingZonesService, CotizacionEnvio } from './shipping-zones.service';
import { ShippingZone } from './shipping-zone.entity';

@ApiTags('Envíos')
@Controller('envios/zonas')
export class ShippingZonesController {
  constructor(private readonly zonas: ShippingZonesService) {}

  /**
   * Cotización pública del envío: el checkout la necesita antes de que el
   * usuario confirme el pedido y también debe funcionar para invitados.
   * El ThrottlerGuard global sigue aplicando (límite por IP).
   *
   * Se declara antes de `GET :id` para que "cotizar" no se interprete como un id.
   */
  @Get('cotizar')
  @ApiOperation({ summary: 'Cotizar el envío para una provincia, subtotal, peso y municipio opcionales' })
  @ApiQuery({ name: 'provincia', required: true, example: 'La Habana' })
  @ApiQuery({ name: 'subtotal', required: false, description: 'Monto de la compra en CUP' })
  @ApiQuery({ name: 'pesoKg', required: false, description: 'Peso total en kilogramos' })
  @ApiQuery({ name: 'municipio', required: false, description: 'Pueblo/municipio; si coincide con una localidad activa, usa su tarifa' })
  cotizar(
    @Query('provincia') provincia: string,
    @Query('subtotal') subtotal?: string,
    @Query('pesoKg') pesoKg?: string,
    @Query('municipio') municipio?: string,
  ): Promise<CotizacionEnvio> {
    return this.zonas.cotizar(
      provincia ?? '',
      this.numero(subtotal),
      this.numero(pesoKg),
      municipio,
    );
  }

  @Get()
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Listar zonas de envío (admin)' })
  @ApiQuery({ name: 'incluirInactivas', required: false, type: Boolean })
  listar(@Query('incluirInactivas') incluirInactivas?: string): Promise<ShippingZone[]> {
    return this.zonas.listar(incluirInactivas === 'true');
  }

  @Get(':id')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Obtener una zona de envío (admin)' })
  obtener(@Param('id', ParseIntPipe) id: number): Promise<ShippingZone> {
    return this.zonas.obtener(id);
  }

  @Post()
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Crear una zona de envío (admin)' })
  crear(@Body() datos: Partial<ShippingZone>): Promise<ShippingZone> {
    return this.zonas.crear(datos);
  }

  @Patch(':id')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Actualizar una zona de envío (admin)' })
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() datos: Partial<ShippingZone>,
  ): Promise<ShippingZone> {
    return this.zonas.actualizar(id, datos);
  }

  @Patch(':id/activo')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Activar o desactivar una zona de envío (admin)' })
  cambiarActivo(
    @Param('id', ParseIntPipe) id: number,
    @Body('activo') activo: boolean,
  ): Promise<ShippingZone> {
    return this.zonas.cambiarActivo(id, activo);
  }

  @Delete(':id')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Eliminar una zona de envío (admin)' })
  async eliminar(@Param('id', ParseIntPipe) id: number): Promise<{ ok: true }> {
    await this.zonas.eliminar(id);
    return { ok: true };
  }

  /** Convierte un query param opcional a número; los vacíos o inválidos son 0. */
  private numero(valor?: string): number {
    const n = Number(valor);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
}
