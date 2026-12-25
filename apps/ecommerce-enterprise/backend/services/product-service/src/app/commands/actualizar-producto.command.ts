/**
 * Comando para actualizar un producto existente.
 */
export class ActualizarProductoCommand {
  constructor(
    public readonly id: number,
    public readonly datos: {
      nombre?: string;
      descripcion?: string;
      precio?: number;
      stock?: number;
      imagen?: string;
      especificaciones?: Record<string, string>;
      imagenes?: string[];
      categoria?: string;
      codigo?: string;
      odooId?: number;
      calificacion?: number;
      activo?: boolean;
    },
  ) {}
}
