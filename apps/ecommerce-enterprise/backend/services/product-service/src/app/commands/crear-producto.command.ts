/**
 * Comando para crear un nuevo producto.
 */
export class CrearProductoCommand {
  constructor(
    public readonly nombre: string,
    public readonly descripcion: string,
    public readonly precio: number,
    public readonly stock: number,
    public readonly imagen?: string,
    public readonly especificaciones?: Record<string, string>,
    public readonly imagenes?: string[],
    public readonly categoria?: string,
    public readonly currency?: string,
  ) {}
}
