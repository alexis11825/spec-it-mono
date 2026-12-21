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
import { ShippingZonesService } from './shipping-zones.service';
import { ShippingLocalidad } from './shipping-localidad.entity';

/**
 * Localidades (pueblos) con tarifa propia de envío.
 *
 * El `GET` es público: el checkout lo consulta al cambiar de provincia para
 * saber si debe mostrar el selector de pueblo. El CRUD queda detrás de
 * AdminGuard, igual que el de zonas.
 */
@ApiTags('Envíos')
@Controller('envios/localidades')
export class ShippingLocalidadesController {
  constructor(private readonly zonas: ShippingZonesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar localidades activas (público; puebla el selector del checkout)' })
  @ApiQuery({ name: 'provincia', required: false, description: 'Filtrar por provincia', example: 'Isla de la Juventud' })
  @ApiQuery({ name: 'incluirInactivas', required: false, type: Boolean })
  listar(
    @Query('provincia') provincia?: string,
    @Query('incluirInactivas') incluirInactivas?: string,
  ): Promise<ShippingLocalidad[]> {
    return this.zonas.listarLocalidades(provincia, incluirInactivas === 'true');
  }

  @Post()
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Crear una localidad de envío (admin)' })
  crear(@Body() datos: Partial<ShippingLocalidad>): Promise<ShippingLocalidad> {
    return this.zonas.crearLocalidad(datos);
  }

  @Patch(':id')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Actualizar una localidad de envío (admin)' })
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() datos: Partial<ShippingLocalidad>,
  ): Promise<ShippingLocalidad> {
    return this.zonas.actualizarLocalidad(id, datos);
  }

  @Delete(':id')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Eliminar una localidad de envío (admin)' })
  async eliminar(@Param('id', ParseIntPipe) id: number): Promise<{ ok: true }> {
    await this.zonas.eliminarLocalidad(id);
    return { ok: true };
  }
}
