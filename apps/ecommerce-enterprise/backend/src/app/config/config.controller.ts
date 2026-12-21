import { Controller, Get, Patch, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Permission } from '../auth/permission.decorator';
import { ConfigService } from './config.service';
import { ConfiguracionTienda } from './config.entity';

/**
 * Ajustes de la tienda (M8).
 *
 * Se protege con permisos granulares en lugar de AdminGuard para que decidan
 * los roles del panel: `solo_lectura` consulta, `editor_contenido` no modifica
 * (solo tiene configuracion:ver) y `gestor_tienda` sí puede editar.
 */
@ApiTags('Configuración')
@ApiBearerAuth()
@Controller('configuracion')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ConfigController {
  constructor(private readonly config: ConfigService) {}

  @Get()
  @Permission('configuracion', 'ver')
  @ApiOperation({ summary: 'Obtener configuración de la tienda' })
  async obtener(): Promise<ConfiguracionTienda> {
    return this.config.findOneActivo();
  }

  @Patch()
  @Permission('configuracion', 'editar')
  @ApiOperation({ summary: 'Actualizar configuración de la tienda' })
  async actualizar(@Body() datos: Partial<ConfiguracionTienda>): Promise<ConfiguracionTienda> {
    return this.config.actualizarActivo(datos);
  }

  @Patch('metodos-pago/activar')
  @Permission('configuracion', 'editar')
  @ApiOperation({ summary: 'Activar método de pago' })
  async activarMetodoPago(@Body() { metodoId }: { metodoId: string }): Promise<ConfiguracionTienda> {
    return this.config.activarMetodoPago(metodoId);
  }

  @Patch('metodos-pago/desactivar')
  @Permission('configuracion', 'editar')
  @ApiOperation({ summary: 'Desactivar método de pago' })
  async desactivarMetodoPago(@Body() { metodoId }: { metodoId: string }): Promise<ConfiguracionTienda> {
    return this.config.desactivarMetodoPago(metodoId);
  }
}
