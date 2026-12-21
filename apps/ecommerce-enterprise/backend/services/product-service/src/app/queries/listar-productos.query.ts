/**
 * Consulta para listar productos con paginación.
 */
export class ListarProductosQuery {
  constructor(
    public readonly skip?: number,
    public readonly take?: number,
  ) {}
}
