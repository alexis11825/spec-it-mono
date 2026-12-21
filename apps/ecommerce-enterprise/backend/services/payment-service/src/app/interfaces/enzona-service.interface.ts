export interface IEnzonaService {
  crearPago(payload: Record<string, unknown>): Promise<Record<string, unknown>>;
  crearPagoQR(payload: Record<string, unknown>): Promise<Record<string, unknown>>;
  obtenerQRComercio(params?: {
    fundingSourceUuid?: string;
    amount?: number | string;
    vendorIdentityCode?: string;
    description?: string;
    currency?: string;
    paymentPassword?: string;
  }): Promise<Record<string, unknown>>;
  obtenerEstadoPago(paymentId: string): Promise<Record<string, unknown>>;
  consultarEstadoPago(paymentId: string): Promise<Record<string, unknown>>;
  consultarEstadoQR(qrCode: string): Promise<Record<string, unknown>>;
  listarPagos(params?: {
    limit?: number;
    offset?: number;
    startDate?: string;
    endDate?: string;
    statusFilter?: string;
  }): Promise<Record<string, unknown>>;
  refund(
    transactionId: string,
    options?: { amount?: number | string; description?: string },
  ): Promise<Record<string, unknown>>;
  completarPago(transactionId: string): Promise<Record<string, unknown>>;
  validarFirma(rawBody: string, signature: string): boolean;
}
