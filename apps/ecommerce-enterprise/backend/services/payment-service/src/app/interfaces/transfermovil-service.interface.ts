export interface ITransfermovilService {
  crearPago(payload: Record<string, unknown>): Promise<Record<string, unknown>>;
  obtenerEstadoPago(merchantOpId: string): Promise<Record<string, unknown>>;
  crearDevolucion(transactionUuid: string, payload: Record<string, unknown>): Promise<Record<string, unknown>>;
  obtenerDevolucion(refundId: string): Promise<Record<string, unknown>>;
  validarFirma(rawBody: string, signature: string): boolean;
}
