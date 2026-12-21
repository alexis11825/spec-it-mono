/**
 * Consulta para obtener una orden por su ID con validación de propiedad.
 */
export class ObtenerOrdenQuery {
  constructor(
    public readonly id: number,
    public readonly userId?: number,
  ) {}
}
