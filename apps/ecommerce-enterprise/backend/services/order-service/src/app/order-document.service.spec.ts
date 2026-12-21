import { BadRequestException, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import * as fs from 'fs';
import { OrderDocumentService, MAX_TAMANIO_DOCUMENTO } from './order-document.service';

// fs no permite redefinir existsSync con spyOn (propiedades no configurables
// del namespace CommonJS): se mockea el módulo completo conservando el resto.
jest.mock('fs', () => {
  const actual = jest.requireActual('fs');
  return {
    ...actual,
    existsSync: jest.fn(() => true),
    promises: {
      ...actual.promises,
      mkdir: jest.fn().mockResolvedValue(undefined),
      writeFile: jest.fn().mockResolvedValue(undefined),
      unlink: jest.fn().mockResolvedValue(undefined),
    },
  };
});

describe('OrderDocumentService', () => {
  let service: OrderDocumentService;

  const mockDocumentoRepo = {
    create: jest.fn().mockImplementation((data) => data),
    save: jest.fn().mockImplementation(async (data) => ({ ...data, creadoEn: new Date() })),
    find: jest.fn(),
    findOne: jest.fn(),
    remove: jest.fn(),
  };

  const mockOrderRepo = {
    findOne: jest.fn(),
  };

  const mockPdfService = {
    generarHtmlDocumento: jest.fn().mockReturnValue('<html>doc generado</html>'),
  };

  // Tipo del archivo tomado de la firma del servicio (evita depender del
  // namespace global Express.Multer en el tsconfig de tests).
  type ArchivoSubido = Parameters<OrderDocumentService['subir']>[1];

  const archivoPdf = (overrides: Partial<ArchivoSubido> = {}): ArchivoSubido =>
    ({
      originalname: 'manifiesto.pdf',
      mimetype: 'application/pdf',
      size: 1024,
      buffer: Buffer.from('%PDF-1.4'),
      ...overrides,
    }) as ArchivoSubido;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.UPLOADS_DIR = '/tmp/uploads-test';

    service = new OrderDocumentService(
      mockDocumentoRepo as never,
      mockOrderRepo as never,
      mockPdfService as never,
    );
  });

  afterEach(() => {
    delete process.env.UPLOADS_DIR;
  });

  describe('subir', () => {
    it('debería guardar el documento cuando el archivo es válido', async () => {
      mockOrderRepo.findOne.mockResolvedValue({ id: 10, userId: 1 });

      const resultado = await service.subir(10, archivoPdf(), 'manifiesto', 99);

      expect(resultado.tipo).toBe('manifiesto');
      expect(resultado.orderId).toBe(10);
      expect(resultado.nombre).toBe('manifiesto.pdf');
      expect(resultado.ruta).toMatch(/^order-documents\/10\/.+\.pdf$/);
      expect(fs.promises.writeFile).toHaveBeenCalled();
      expect(mockDocumentoRepo.save).toHaveBeenCalled();
    });

    it('debería rechazar un archivo sin adjuntar', async () => {
      await expect(
        service.subir(10, undefined as unknown as ArchivoSubido, 'manifiesto', 99),
      ).rejects.toThrow(BadRequestException);
    });

    it('debería rechazar un tipo de documento inválido', async () => {
      await expect(service.subir(10, archivoPdf(), 'desconocido', 99)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('debería rechazar un formato no permitido', async () => {
      await expect(
        service.subir(10, archivoPdf({ mimetype: 'text/html' }), 'manifiesto', 99),
      ).rejects.toThrow(BadRequestException);
    });

    it('debería rechazar un archivo mayor a 5 MB', async () => {
      await expect(
        service.subir(10, archivoPdf({ size: MAX_TAMANIO_DOCUMENTO + 1 }), 'manifiesto', 99),
      ).rejects.toThrow(PayloadTooLargeException);
    });

    it('debería rechazar si la orden no existe', async () => {
      mockOrderRepo.findOne.mockResolvedValue(null);

      await expect(service.subir(999, archivoPdf(), 'manifiesto', 99)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('listar', () => {
    it('debería permitir al dueño ver sus documentos', async () => {
      mockOrderRepo.findOne.mockResolvedValue({ id: 10, userId: 1 });
      mockDocumentoRepo.find.mockResolvedValue([]);

      await service.listar(10, { userId: 1, esAdmin: false });

      expect(mockDocumentoRepo.find).toHaveBeenCalledWith({
        where: { orderId: 10 },
        order: { creadoEn: 'DESC', id: 'DESC' },
      });
    });

    it('debería ocultar la orden a otro cliente (404)', async () => {
      mockOrderRepo.findOne.mockResolvedValue({ id: 10, userId: 1 });

      await expect(service.listar(10, { userId: 2, esAdmin: false })).rejects.toThrow(
        NotFoundException,
      );
      expect(mockDocumentoRepo.find).not.toHaveBeenCalled();
    });

    it('debería permitir al admin ver cualquier orden', async () => {
      mockOrderRepo.findOne.mockResolvedValue({ id: 10, userId: 1 });
      mockDocumentoRepo.find.mockResolvedValue([]);

      await expect(service.listar(10, { userId: 99, esAdmin: true })).resolves.toEqual([]);
    });
  });

  describe('obtenerParaDescarga', () => {
    it('debería devolver el documento y su ruta absoluta', async () => {
      mockOrderRepo.findOne.mockResolvedValue({ id: 10, userId: 1 });
      mockDocumentoRepo.findOne.mockResolvedValue({
        id: 'doc-1',
        orderId: 10,
        ruta: 'order-documents/10/doc-1.pdf',
      });

      const { documento, rutaAbsoluta } = await service.obtenerParaDescarga(10, 'doc-1', {
        userId: 1,
        esAdmin: false,
      });

      expect(documento.id).toBe('doc-1');
      expect(rutaAbsoluta.replace(/\\/g, '/')).toContain('order-documents/10/doc-1.pdf');
    });

    it('debería lanzar 404 si el documento no existe', async () => {
      mockOrderRepo.findOne.mockResolvedValue({ id: 10, userId: 1 });
      mockDocumentoRepo.findOne.mockResolvedValue(null);

      await expect(
        service.obtenerParaDescarga(10, 'doc-x', { userId: 1, esAdmin: false }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('eliminar', () => {
    it('debería borrar la fila y el archivo', async () => {
      mockDocumentoRepo.findOne.mockResolvedValue({
        id: 'doc-1',
        orderId: 10,
        ruta: 'order-documents/10/doc-1.pdf',
      });

      await service.eliminar(10, 'doc-1');

      expect(mockDocumentoRepo.remove).toHaveBeenCalled();
      expect(fs.promises.unlink).toHaveBeenCalled();
    });

    it('debería lanzar 404 si el documento no existe', async () => {
      mockDocumentoRepo.findOne.mockResolvedValue(null);

      await expect(service.eliminar(10, 'doc-x')).rejects.toThrow(NotFoundException);
    });
  });

  describe('generar', () => {
    it('debería generar y guardar el documento con sus datos', async () => {
      mockOrderRepo.findOne.mockResolvedValue({ id: 10, items: [] });

      const resultado = await service.generar(10, 'manifiesto', 99);

      expect(mockPdfService.generarHtmlDocumento).toHaveBeenCalledWith(
        { id: 10, items: [] },
        'manifiesto',
      );
      expect(resultado.tipo).toBe('manifiesto');
      expect(resultado.orderId).toBe(10);
      expect(resultado.mime).toBe('text/html');
      expect(resultado.nombre).toBe('manifiesto-orden-10.html');
      expect(resultado.ruta).toMatch(/^order-documents\/10\/.+\.html$/);
      expect(fs.promises.writeFile).toHaveBeenCalled();
      expect(mockDocumentoRepo.save).toHaveBeenCalled();
    });

    it('debería rechazar el tipo otro', async () => {
      await expect(service.generar(10, 'otro', 99)).rejects.toThrow(BadRequestException);
      expect(mockDocumentoRepo.save).not.toHaveBeenCalled();
    });

    it('debería rechazar un tipo de documento inválido', async () => {
      await expect(service.generar(10, 'desconocido', 99)).rejects.toThrow(BadRequestException);
    });

    it('debería lanzar 404 si la orden no existe', async () => {
      mockOrderRepo.findOne.mockResolvedValue(null);

      await expect(service.generar(999, 'factura', 99)).rejects.toThrow(NotFoundException);
    });
  });
});
