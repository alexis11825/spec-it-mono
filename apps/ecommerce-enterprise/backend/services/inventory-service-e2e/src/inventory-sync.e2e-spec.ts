import { Test, TestingModule } from '@nestjs/testing';
import { InventorySyncService } from '../../src/app/inventory-sync.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { InventoryItem } from '../../src/app/inventory-item.entity';
import { OdooService } from '@project/odoo-client';
import { RedisService } from '@project/redis';

/**
 * Prueba de integración mínima que verifica que la búsqueda de stock en Odoo
 * incluye el filtro `location_id.complete_name = 'WH/Stock'`.
 * Utiliza mocks simples para OdooService y RedisService.
 */
describe('InventorySyncService (syncWithOdoo)', () => {
  let service: InventorySyncService;
  const mockOdoo = {
    searchRead: jest.fn(),
    updateRecord: jest.fn(),
    createRecord: jest.fn(),
  } as any;
  const mockRedis = {
    subscribe: jest.fn(),
    publish: jest.fn(),
  } as any;
  const mockRepo = {
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  } as any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InventorySyncService,
        { provide: getRepositoryToken(InventoryItem), useValue: mockRepo },
        { provide: OdooService, useValue: mockOdoo },
        { provide: RedisService, useValue: mockRedis },
      ],
    }).compile();
    service = module.get<InventorySyncService>(InventorySyncService);
  });

  it('debe buscar stock.quant usando la ubicación WH/Stock', async () => {
    // Mockear respuesta de Odoo para productos
    mockOdoo.searchRead.mockResolvedValueOnce([
      { id: 1, name: 'Producto A' },
      { id: 2, name: 'Producto B' },
    ]); // primera llamada: product.product
    // Mockear búsqueda de stock.quant para cada producto
    mockOdoo.searchRead.mockResolvedValueOnce([{ quantity: 5 }]); // para id 1
    mockOdoo.searchRead.mockResolvedValueOnce([{ quantity: 3 }]); // para id 2

    // Ejecutar método privado mediante acceso directo (TypeScript permite)
    // @ts-ignore
    await service.syncWithOdoo();

    // Verificar que la segunda llamada a searchRead contiene el filtro de ubicación
    const callArgs = mockOdoo.searchRead.mock.calls[1];
    expect(callArgs[0]).toBe('stock.quant');
    const domain = callArgs[1] as any[];
    expect(domain).toContainEqual(['location_id.complete_name', '=', 'WH/Stock']);
  });
});
