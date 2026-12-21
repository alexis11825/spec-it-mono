import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Permission } from '../auth/permission.decorator';
import { ReconciliationService } from './reconciliation.service';
import { ReconciliationExportService } from './reconciliation-export.service';

/** Límite del archivo subido: el Excel mensual de EnZona pesa unos pocos MB. */
const MAX_ARCHIVO_BYTES = 10 * 1024 * 1024;

/**
 * Conciliación del reporte mensual de EnZona contra los pagos locales (M9).
 *
 * Endpoints:
 *   POST /admin/conciliacion/subir           → sube el .xlsx, cruza y persiste la corrida
 *   GET  /admin/conciliacion/historial       → corridas anteriores
 *   GET  /admin/conciliacion/historial/:id   → corrida con sus diferencias
 *   GET  /admin/conciliacion/historial/:id/exportar → .xlsx con el detalle
 *
 * Es de solo lectura respecto a pagos y órdenes: solo registra el cruce.
 */
@ApiTags('Admin - Conciliación')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/conciliacion')
export class ReconciliationController {
  private readonly logger = new Logger(ReconciliationController.name);

  constructor(
    private readonly reconciliation: ReconciliationService,
    private readonly exportService: ReconciliationExportService,
  ) {}

  @Post('subir')
  @Permission('conciliacion', 'crear')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Subir el Excel mensual de EnZona y ejecutar la conciliación' })
  @UseInterceptors(
    FileInterceptor('archivo', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_ARCHIVO_BYTES },
      fileFilter: (_req, file, callback) => {
        const nombre = (file.originalname ?? '').toLowerCase();
        if (nombre.endsWith('.xlsx') || nombre.endsWith('.xls')) return callback(null, true);
        callback(new BadRequestException('Solo se aceptan archivos Excel (.xlsx o .xls)'), false);
      },
    }),
  )
  subir(@UploadedFile() archivo: Express.Multer.File | undefined, @Req() req: any) {
    if (!archivo) {
      throw new BadRequestException('Falta el archivo: use el campo "archivo" en el formulario');
    }
    try {
      return this.reconciliation.conciliar(archivo.buffer, archivo.originalname, req.user?.id ?? null);
    } catch (error) {
      this.logger.error(
        `Error durante la conciliación del archivo "${archivo.originalname}"`,
        error instanceof Error ? error : new Error(String(error)),
      );
      throw error instanceof BadRequestException
        ? error
        : new BadRequestException(
            'Error al procesar la conciliación: ' + (error instanceof Error ? error.message : String(error)),
          );
    }
  }

  @Get('historial')
  @Permission('conciliacion', 'ver')
  @ApiOperation({ summary: 'Listar corridas de conciliación (de la más reciente a la más antigua)' })
  listar() {
    return this.reconciliation.listarCorridas();
  }

  @Get('historial/:id')
  @Permission('conciliacion', 'ver')
  @ApiOperation({ summary: 'Detalle de una corrida con sus diferencias' })
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.reconciliation.obtenerCorrida(id);
  }

  @Get('historial/:id/exportar')
  @Permission('conciliacion', 'exportar')
  @ApiOperation({ summary: 'Descargar el .xlsx con el resumen y las diferencias por categoría' })
  async exportar(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    const buffer = await this.exportService.generarExcel(id);
    const nombre = `conciliacion_${id}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
    res.setHeader('Content-Length', buffer.length);
    res.end(buffer);
  }
}