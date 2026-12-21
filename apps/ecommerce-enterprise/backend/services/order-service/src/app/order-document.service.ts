import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import {
  OrderDocument,
  TIPOS_DOCUMENTO_ORDEN,
  TipoDocumentoOrden,
} from './order-document.entity';
import { Order } from './order.entity';
import { OrderPdfService } from './order-pdf.service';

/** Tamaño máximo permitido por documento (5 MB). */
export const MAX_TAMANIO_DOCUMENTO = 5 * 1024 * 1024;

/** Mimes permitidos → extensión con la que se guarda en disco. */
const MIMES_PERMITIDOS: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

export interface ActorDocumento {
  userId: number;
  esAdmin: boolean;
}

/**
 * Archivo subido (subconjunto estructural de Express.Multer.File). Se declara
 * aquí para no depender del namespace global `Express` en los tsconfig que
 * restringen `types` (p. ej. el de tests).
 */
export interface ArchivoSubido {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface DocumentoDescarga {
  documento: OrderDocument;
  rutaAbsoluta: string;
}

@Injectable()
export class OrderDocumentService {
  private readonly logger = new Logger(OrderDocumentService.name);

  constructor(
    @InjectRepository(OrderDocument)
    private readonly documentoRepo: Repository<OrderDocument>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly pdfService: OrderPdfService,
  ) {}

  /** Directorio base de uploads (configurable por entorno). */
  private directorioBase(): string {
    return process.env.UPLOADS_DIR || path.resolve(process.cwd(), 'uploads');
  }

  private rutaAbsoluta(rutaRelativa: string): string {
    return path.join(this.directorioBase(), rutaRelativa);
  }

  /**
   * Verifica que la orden exista y que el actor pueda verla: el admin ve
   * cualquiera; el cliente solo sus propias órdenes (404 para no revelar
   * la existencia de órdenes ajenas).
   */
  private async verificarAcceso(ordenId: number, actor: ActorDocumento): Promise<Order> {
    const orden = await this.orderRepo.findOne({ where: { id: ordenId } });
    if (!orden || (!actor.esAdmin && orden.userId !== actor.userId)) {
      throw new NotFoundException(`Orden #${ordenId} no encontrada`);
    }
    return orden;
  }

  /**
   * Guarda un documento (PDF/imagen) asociado a una orden.
   * Valida tipo de papel, mime y tamaño antes de escribir en disco.
   */
  async subir(
    ordenId: number,
    file: ArchivoSubido,
    tipo: string,
    subidoPor: number | null,
  ): Promise<OrderDocument> {
    if (!file) {
      throw new BadRequestException('Debe adjuntar un archivo');
    }
    if (!TIPOS_DOCUMENTO_ORDEN.includes(tipo as TipoDocumentoOrden)) {
      throw new BadRequestException(
        `Tipo de documento inválido. Use: ${TIPOS_DOCUMENTO_ORDEN.join(', ')}`,
      );
    }
    const extension = MIMES_PERMITIDOS[file.mimetype];
    if (!extension) {
      throw new BadRequestException(
        'Formato no permitido. Solo PDF, PNG, JPG o WEBP',
      );
    }
    if (file.size > MAX_TAMANIO_DOCUMENTO) {
      throw new PayloadTooLargeException('El documento no puede superar 5 MB');
    }

    const orden = await this.orderRepo.findOne({ where: { id: ordenId } });
    if (!orden) {
      throw new NotFoundException(`Orden #${ordenId} no encontrada`);
    }

    const id = randomUUID();
    const rutaRelativa = path.posix.join('order-documents', String(ordenId), `${id}${extension}`);
    const absoluta = this.rutaAbsoluta(rutaRelativa);

    await fs.promises.mkdir(path.dirname(absoluta), { recursive: true });
    await fs.promises.writeFile(absoluta, file.buffer);

    const documento = this.documentoRepo.create({
      id,
      orderId: ordenId,
      tipo: tipo as TipoDocumentoOrden,
      nombre: file.originalname,
      ruta: rutaRelativa,
      mime: file.mimetype,
      tamanio: file.size,
      subidoPor,
    });
    const guardado = await this.documentoRepo.save(documento);
    this.logger.log(
      `Documento ${guardado.id} (${tipo}) subido a la orden #${ordenId} — ${file.originalname}`,
    );
    return guardado;
  }

  /** Nombre de archivo base de cada documento generado automáticamente. */
  private static readonly NOMBRES_GENERADOS: Record<TipoDocumentoOrden, string> = {
    lista_empaque: 'lista-empaque',
    factura: 'factura',
    manifiesto: 'manifiesto',
    comprobante_entrega: 'comprobante-entrega',
    otro: 'otro',
  };

  /**
   * Genera automáticamente un documento (papel) de la orden con sus propios
   * datos (artículos, dirección) y lo adjunta como texto/html listo para
   * imprimir y firmar. No aplica al tipo 'otro' (se sube manualmente).
   */
  async generar(
    ordenId: number,
    tipo: string,
    subidoPor: number | null,
  ): Promise<OrderDocument> {
    if (!TIPOS_DOCUMENTO_ORDEN.includes(tipo as TipoDocumentoOrden)) {
      throw new BadRequestException(
        `Tipo de documento inválido. Use: ${TIPOS_DOCUMENTO_ORDEN.join(', ')}`,
      );
    }
    if (tipo === 'otro') {
      throw new BadRequestException(
        "El tipo 'otro' no se puede generar: suba el archivo manualmente",
      );
    }

    const orden = await this.orderRepo.findOne({
      where: { id: ordenId },
      relations: { items: true },
    });
    if (!orden) {
      throw new NotFoundException(`Orden #${ordenId} no encontrada`);
    }

    const html = this.pdfService.generarHtmlDocumento(orden, tipo as TipoDocumentoOrden);
    const id = randomUUID();
    const rutaRelativa = path.posix.join('order-documents', String(ordenId), `${id}.html`);
    const absoluta = this.rutaAbsoluta(rutaRelativa);

    await fs.promises.mkdir(path.dirname(absoluta), { recursive: true });
    await fs.promises.writeFile(absoluta, html, 'utf-8');

    const documento = this.documentoRepo.create({
      id,
      orderId: ordenId,
      tipo: tipo as TipoDocumentoOrden,
      nombre: `${OrderDocumentService.NOMBRES_GENERADOS[tipo as TipoDocumentoOrden]}-orden-${ordenId}.html`,
      ruta: rutaRelativa,
      mime: 'text/html',
      tamanio: Buffer.byteLength(html, 'utf-8'),
      subidoPor,
    });
    const guardado = await this.documentoRepo.save(documento);
    this.logger.log(`Documento ${guardado.id} (${tipo}) generado para la orden #${ordenId}`);
    return guardado;
  }

  /** Lista los documentos de una orden (dueño o admin). */
  async listar(ordenId: number, actor: ActorDocumento): Promise<OrderDocument[]> {
    await this.verificarAcceso(ordenId, actor);
    return this.documentoRepo.find({
      where: { orderId: ordenId },
      order: { creadoEn: 'DESC', id: 'DESC' },
    });
  }

  /** Obtiene un documento con su ruta absoluta para descargar (dueño o admin). */
  async obtenerParaDescarga(
    ordenId: number,
    documentoId: string,
    actor: ActorDocumento,
  ): Promise<DocumentoDescarga> {
    await this.verificarAcceso(ordenId, actor);
    const documento = await this.documentoRepo.findOne({
      where: { id: documentoId, orderId: ordenId },
    });
    if (!documento) {
      throw new NotFoundException('Documento no encontrado');
    }
    const rutaAbsoluta = this.rutaAbsoluta(documento.ruta);
    if (!fs.existsSync(rutaAbsoluta)) {
      this.logger.error(`Archivo físico ausente para documento ${documento.id}: ${rutaAbsoluta}`);
      throw new NotFoundException('El archivo del documento no está disponible');
    }
    return { documento, rutaAbsoluta };
  }

  /**
   * Elimina un documento (solo admin). Borra la fila y el archivo; si el
   * archivo ya no existe, la operación sigue siendo exitosa.
   */
  async eliminar(ordenId: number, documentoId: string): Promise<void> {
    const documento = await this.documentoRepo.findOne({
      where: { id: documentoId, orderId: ordenId },
    });
    if (!documento) {
      throw new NotFoundException('Documento no encontrado');
    }
    await this.documentoRepo.remove(documento);
    try {
      await fs.promises.unlink(this.rutaAbsoluta(documento.ruta));
    } catch (error) {
      this.logger.warn(
        `No se pudo borrar el archivo ${documento.ruta}: ${(error as Error).message}`,
      );
    }
    this.logger.log(`Documento ${documentoId} eliminado de la orden #${ordenId}`);
  }
}
