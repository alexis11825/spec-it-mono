import { IProducto, IItemOrden, IItemCarrito } from '../../core/interfaces';

/**
 * Convierte items de una orden en productos de carrito para re-ordenar.
 * Usa stock: 0 como placeholder ya que el stock real se ignora en reorden
 * (el backend lo valida al momento de la compra).
 */
export function itemsOrdenACarrito(items: IItemOrden[]): IItemCarrito[] {
  return items.map(item => ({
    producto: {
      id: item.productId,
      nombre: item.nombre || item.productName || `Producto #${item.productId}`,
      descripcion: '',
      precio: item.price,
      stock: 0,
    } as IProducto,
    cantidad: item.quantity,
  }));
}
