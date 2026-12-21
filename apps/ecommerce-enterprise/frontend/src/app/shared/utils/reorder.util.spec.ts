import { itemsOrdenACarrito } from './reorder.util';

describe('itemsOrdenACarrito', () => {
  it('debe convertir items de orden a items de carrito', () => {
    const items = [
      { productId: 1, quantity: 2, price: 100, nombre: 'Mouse' },
      { productId: 2, quantity: 1, price: 250, productName: 'Teclado' },
    ];
    const result = itemsOrdenACarrito(items as any);

    expect(result).toHaveLength(2);
    expect(result[0].producto.id).toBe(1);
    expect(result[0].producto.precio).toBe(100);
    expect(result[0].cantidad).toBe(2);
    expect(result[0].producto.nombre).toBe('Mouse');
    expect(result[1].producto.id).toBe(2);
    expect(result[1].cantidad).toBe(1);
  });

  it('debe usar nombre sobre productName', () => {
    const items = [{ productId: 5, quantity: 1, price: 50, nombre: 'Cable', productName: 'Old' }];
    const result = itemsOrdenACarrito(items as any);
    expect(result[0].producto.nombre).toBe('Cable');
  });

  it('debe usar productName si no hay nombre', () => {
    const items = [{ productId: 5, quantity: 1, price: 50, productName: 'Fallback' }];
    const result = itemsOrdenACarrito(items as any);
    expect(result[0].producto.nombre).toBe('Fallback');
  });

  it('debe usar placeholder si no hay nombre ni productName', () => {
    const items = [{ productId: 9, quantity: 1, price: 10 }];
    const result = itemsOrdenACarrito(items as any);
    expect(result[0].producto.nombre).toBe('Producto #9');
  });

  it('debe asignar stock 0 como placeholder', () => {
    const items = [{ productId: 1, quantity: 3, price: 200, nombre: 'Monitor' }];
    const result = itemsOrdenACarrito(items as any);
    expect(result[0].producto.stock).toBe(0);
  });

  it('debe manejar array vacío', () => {
    expect(itemsOrdenACarrito([])).toEqual([]);
  });
});
