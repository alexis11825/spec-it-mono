import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { NotificationQueueService } from './notification-queue.service';
import { CrearNotificacionDto } from './dto/crear-notificacion.dto';
import { NotificationResponseDto } from './dto/notification-response.dto';

@ApiTags('Notificaciones')
@Controller('notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationQueueService) {}

  @Get()
  @ApiOperation({ summary: 'Listar notificaciones' })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'sent', 'failed', 'dead_lettered'] })
  async findAll(@Query('status') status?: string): Promise<NotificationResponseDto[]> {
    return this.notificationService.findAll(status as any);
  }

  @Get('dead-lettered')
  @ApiOperation({ summary: 'Listar notificaciones en Dead Letter Queue' })
  async findDeadLettered(): Promise<NotificationResponseDto[]> {
    return this.notificationService.obtenerDeadLettered();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener notificación por ID' })
  async findOne(@Param('id') id: string): Promise<NotificationResponseDto | null> {
    return this.notificationService.findById(id);
  }

  @Post()
  @ApiOperation({ summary: 'Encolar una notificación' })
  async crear(@Body() dto: CrearNotificacionDto): Promise<NotificationResponseDto> {
    return this.notificationService.encolarNotificacion(dto);
  }

  @Post('process')
  @ApiOperation({ summary: 'Procesar notificaciones pendientes' })
  async procesar(): Promise<{ procesadas: number }> {
    const procesadas = await this.notificationService.procesarPendientes();
    return { procesadas };
  }

  @Post(':id/retry')
  @ApiOperation({ summary: 'Reintentar notificación desde DLQ' })
  async retryDeadLettered(@Param('id') id: string): Promise<{ success: boolean }> {
    const success = await this.notificationService.reintentarDeadLettered(id);
    return { success };
  }
}
