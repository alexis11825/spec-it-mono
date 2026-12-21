// inventory-item.spec.ts (o inventory-sync.service.spec.ts si así lo nombraste)
import { InventoryItem } from './inventory-item.entity';

describe('InventoryItem Entity', () => {
  it('debería estar definida y ser instanciable', () => {
    const item = new InventoryItem();
    expect(item).toBeDefined();
  });

  it('debería tener valores por defecto correctos al instanciarse', () => {
    const item = new InventoryItem();

    // TypeORM Column defaults apply at DB level; JS instance starts undefined
    expect(item.stockDisponible).toBeUndefined();
    expect(item.stockReservado).toBeUndefined();
    expect(item.stockMinimo).toBeUndefined();
    expect(item.odooSyncedAt).toBeUndefined();
    expect(item.version).toBeUndefined();
  });

  it('debería permitir asignar valores a sus propiedades', () => {
    const item = new InventoryItem();
    
    item.id = 1;
    item.productId = 100;
    item.stockDisponible = 50;
    item.stockReservado = 10;
    item.stockMinimo = 5;
    item.odooSyncedAt = new Date();
    item.version = 2;

    expect(item.id).toEqual(1);
    expect(item.productId).toEqual(100);
    expect(item.stockDisponible).toEqual(50);
    expect(item.stockReservado).toEqual(10);
    expect(item.stockMinimo).toEqual(5);
    expect(item.odooSyncedAt).toBeInstanceOf(Date);
    expect(item.version).toEqual(2);
  });
});