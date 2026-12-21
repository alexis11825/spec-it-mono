/**
 * Consulta para listar órdenes con filtros opcionales y paginación.
 * `q` busca por ID de orden, ID de cliente, nombre o email del cliente.
 */
export class ListarOrdenesQuery {
  constructor(
    public readonly userId?: number,
    public readonly page?: number,
    public readonly limit?: number,
    public readonly status?: string,
    public readonly from?: string,
    public readonly to?: string,
    public readonly q?: string,
  ) {}
}
