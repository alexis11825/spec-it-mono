import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { InventoryController, ValidateStockDto } from './inventory.controller';
import { InventorySyncService } from './inventory-sync.service';

const mockInventoryService = {
  findAll: jest.fn(),
  exportarCsv: jest.fn(),
  findByProductId: jest.fn(),
  syncWithOdoo: jest.fn(),
  procesarReintentosOdoo: jest.fn(),
  findLowStock: jest.fn(),
  validateStock: jest.fn(),
};

describe('InventoryController', () => {
  let controller: InventoryController;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [InventoryController],
      providers: [
        { provide: InventorySyncService, useValue: mockInventoryService },
      ],
    }).compile();
    controller = module.get<InventoryController>(InventoryController);
  });

  it('debe estar definido', () => expect(controller).toBeDefined());

  describe('findAll', () => {
    it('debe retornar todo el inventario', async () => {
      mockInventoryService.findAll.mockResolvedValueOnce([{ id: 1, productId: 10 }]);
      const result = await controller.findAll();
      expect(result).toEqual([{ id: 1, productId: 10 }]);
    });
  });

  describe('exportarCsv', () => {
    it('envía el CSV con cabeceras de descarga', async () => {
      mockInventoryService.exportarCsv.mockResolvedValueOnce('product_id\n1');
      const res = { setHeader: jest.fn(), send: jest.fn() };

      await controller.exportarCsv(res as any);

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/csv; charset=utf-8');
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        expect.stringContaining('attachment; filename="inventario-'),
      );
      expect(res.send).toHaveBeenCalledWith('product_id\n1');
    });
  });

  describe('findOne', () => {
    it('debe retornar inventario por productId', async () => {
      mockInventoryService.findByProductId.mockResolvedValueOnce({ id: 1, productId: 10 });
      const result = await controller.findOne(10);
      expect(result).toEqual({ id: 1, productId: 10 });
    });

    it('debe retornar null si no existe', async () => {
      mockInventoryService.findByProductId.mockResolvedValueOnce(null);
      const result = await controller.findOne(999);
      expect(result).toBeNull();
    });
  });

  describe('forzarSincronizacion', () => {
    it('debe ejecutar sync con Odoo', async () => {
      mockInventoryService.syncWithOdoo.mockResolvedValueOnce(undefined);
      const result = await controller.forzarSincronizacion();
      expect(result.message).toBe('Sincronización con Odoo ejecutada');
      expect(result.timestamp).toBeDefined();
    });
  });

  describe('procesarReintentos', () => {
    it('debe procesar reintentos de Odoo', async () => {
      mockInventoryService.procesarReintentosOdoo.mockResolvedValueOnce(undefined);
      const result = await controller.procesarReintentos();
      expect(result.message).toBe('Reintentos Odoo procesados');
      expect(result.timestamp).toBeDefined();
    });
  });

  describe('lowStock', () => {
    it('debe retornar productos con stock bajo', async () => {
      const mockAlerts = [
        { productId: 1, nombre: 'Laptop HP', stockDisponible: 2, stockMinimo: 10 },
        { productId: 3, nombre: 'Mouse', stockDisponible: 0, stockMinimo: 5 },
      ];
      mockInventoryService.findLowStock.mockResolvedValueOnce(mockAlerts);
      const result = await controller.lowStock();
      expect(result).toEqual(mockAlerts);
      expect(mockInventoryService.findLowStock).toHaveBeenCalled();
    });

    it('debe retornar array vacío si no hay alertas', async () => {
      mockInventoryService.findLowStock.mockResolvedValueOnce([]);
      const result = await controller.lowStock();
      expect(result).toEqual([]);
    });
  });

  describe('validateStock', () => {
    // Opciones idénticas al ValidationPipe global de main.ts del inventory-service
    const globalPipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
    const pipeOptions = { type: 'body' as const, metatype: ValidateStockDto };

    it('debe aprobar un payload válido a través del ValidationPipe global (regresión 400)', async () => {
      const dto = await globalPipe.transform(
        { items: [{ productId: 1, quantity: 2 }, { productId: 5, quantity: 1 }] },
        pipeOptions,
      );
      expect(dto.items).toEqual([
        { productId: 1, quantity: 2 },
        { productId: 5, quantity: 1 },
      ]);

      const esperado = { valid: true, items: [{ productId: 1, requested: 2, available: 4, sufficient: true }] };
      mockInventoryService.validateStock.mockResolvedValueOnce(esperado);
      const result = await controller.validateStock(dto as ValidateStockDto);
      expect(result).toEqual(esperado);
      expect(mockInventoryService.validateStock).toHaveBeenCalledWith([
        { productId: 1, quantity: 2 },
        { productId: 5, quantity: 1 },
      ]);
    });

    it('debe rechazar un payload sin items con 400', async () => {
      await expect(globalPipe.transform({}, pipeOptions)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('debe rechazar cantidades no numéricas con 400', async () => {
      await expect(
        globalPipe.transform({ items: [{ productId: 1, quantity: 'dos' }] }, pipeOptions),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
