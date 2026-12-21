import { Controller, Get, Param, Post, Body, Patch } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '@project/service-auth';
import { PickupLocationService } from './pickup-location.service';
import { PickupLocation } from './pickup-location.entity';

@ApiTags('Puntos de Recogida')
@Controller('pickup-locations')
export class PickupLocationController {
  constructor(private readonly service: PickupLocationService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Listar puntos de recogida activos' })
  obtenerActivos(): Promise<PickupLocation[]> {
    return this.service.obtenerActivos();
  }

  @Get('all')
  @ApiOperation({ summary: 'Listar todos los puntos de recogida (admin)' })
  obtenerTodos(): Promise<PickupLocation[]> {
    return this.service.obtenerTodos();
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Obtener punto de recogida por ID' })
  obtenerPorId(@Param('id') id: string): Promise<PickupLocation | null> {
    return this.service.obtenerPorId(+id);
  }

  @Post()
  @ApiOperation({ summary: 'Crear punto de recogida' })
  crear(@Body() dto: Partial<PickupLocation>): Promise<PickupLocation> {
    return this.service.crear(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualizar punto de recogida' })
  actualizar(@Param('id') id: string, @Body() dto: Partial<PickupLocation>): Promise<PickupLocation> {
    return this.service.actualizar(+id, dto);
  }
}
