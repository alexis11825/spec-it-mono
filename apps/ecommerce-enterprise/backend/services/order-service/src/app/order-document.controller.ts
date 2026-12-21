import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import * as fs from 'fs';
import { Roles } from '@project/service-auth';
import {
  MAX_TAMANIO_DOCUMENTO,
  OrderDocumentService,
} from './order-document.service';

interface AuthenticatedRequest extends Request {
  user?: { id: number; email?: string; rol?: string };
}

function actorDe(request: AuthenticatedRequest): { userId: number; esAdmin: boolean } {
  if (!request.user?.id) {
    throw new BadRequestException('Token de autorización requerido');
  }
  return { userId: request.user.id, esAdmin: request.user.rol === 'admin' };
}

const MIMES_PERMITIDOS = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];

/**
 * Papeles de una orden (lista de empaque, factura, manifiesto al transportista
 * y comprobante de entrega firmado). La subida y el borrado son de admin; el
 * cliente puede listar y descargar los documentos de sus propias órdenes.
 */
@ApiTags('Documentos de Orden')
@Controller('orders/:id/documents')
export class OrderDocumentController {
  constructor(private readonly documentos: OrderDocumentService) {}

  @Post()
  @Roles('admin')
  @ApiOperation({ summary: 'Subir un documento (papel) a la orden (admin)' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_TAMANIO_DOCUMENTO },
      fileFilter: (_req, file, callback) => {
        if (!MIMES_PERMITIDOS.includes(file.mimetype)) {
          callback(
            new BadRequestException('Formato no permitido. Solo PDF, PNG, JPG o WEBP'),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  subir(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('tipo') tipo: string,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!tipo) {
      throw new BadRequestException('El tipo de documento es obligatorio');
    }
    return this.documentos.subir(+id, file, tipo, request.user?.id ?? null);
  }

  @Post('generar')
  @Roles('admin')
  @ApiOperation({ summary: 'Generar un documento (papel) de la orden con sus datos (admin)' })
  generar(
    @Param('id') id: string,
    @Body() body: { tipo?: string },
    @Req() request: AuthenticatedRequest,
  ) {
    if (!body?.tipo) {
      throw new BadRequestException('El tipo de documento es obligatorio');
    }
    return this.documentos.generar(+id, body.tipo, request.user?.id ?? null);
  }

  @Get()
  @ApiOperation({ summary: 'Listar los documentos de la orden (dueño o admin)' })
  listar(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.documentos.listar(+id, actorDe(request));
  }

  @Get(':docId/download')
  @ApiOperation({ summary: 'Descargar un documento de la orden (dueño o admin)' })
  async descargar(
    @Param('id') id: string,
    @Param('docId') docId: string,
    @Req() request: AuthenticatedRequest,
    @Res() res: Response,
  ): Promise<void> {
    const { documento, rutaAbsoluta } = await this.documentos.obtenerParaDescarga(
      +id,
      docId,
      actorDe(request),
    );
    const nombreSeguro = documento.nombre.replace(/"/g, '');
    res.setHeader('Content-Type', documento.mime);
    res.setHeader('Content-Length', String(documento.tamanio));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(nombreSeguro)}"`,
    );
    const flujo = fs.createReadStream(rutaAbsoluta);
    flujo.on('error', () => {
      if (!res.headersSent) {
        res.status(404).json({ message: 'El archivo del documento no está disponible' });
      } else {
        res.end();
      }
    });
    flujo.pipe(res);
  }

  @Delete(':docId')
  @Roles('admin')
  @ApiOperation({ summary: 'Eliminar un documento de la orden (admin)' })
  async eliminar(
    @Param('id') id: string,
    @Param('docId') docId: string,
  ): Promise<{ message: string }> {
    await this.documentos.eliminar(+id, docId);
    return { message: 'Documento eliminado' };
  }
}
