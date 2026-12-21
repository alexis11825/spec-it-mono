import { Injectable, Logger } from '@nestjs/common';

/**
 * Servicio mock que simula la API de Transfermovil.
 * Genera respuestas coherentes con los estados y variables reales
 * para que el flujo de pago funcione end-to-end sin credenciales.
 */
@Injectable()
export class TransfermovilMockService {
  private readonly logger = new Logger(TransfermovilMockService.name);
  private readonly baseUrl: string;

  constructor() {
    this.baseUrl = process.env.APP_URL || 'http://localhost:3003';
    this.logger.log('🔌 TransfermovilMockService activo — simulando pasarela de pagos Transfermovil');
  }

  async crearPago(payload: any): Promise<any> {
    const txId = `tm_mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const orderId = payload?.merchant_op_id ?? payload?.orderId ?? 0;

    this.logger.log(`Mock crearPago Transfermovil: txId=${txId}, orderId=${orderId}, monto=${payload?.amount?.total ?? payload?.amount}`);

    return {
      transaction_uuid: txId,
      status_code: 1113,
      status_denom: 'Pendiente',
      description: payload?.description ?? 'Pago simulado',
      invoice_number: payload?.invoice_number ?? 0,
      merchant_op_id: payload?.merchant_op_id ?? null,
      terminal_id: payload?.terminal_id ?? 0,
      currency: payload?.currency || 'CUP',
      amount: payload?.amount,
      items: payload?.items ?? [],
      links: [
        {
          rel: 'confirm',
          method: 'REDIRECT',
          href: `${this.baseUrl}/api/v1/payments/mock-complete?transaction_id=${txId}&order_id=${orderId}`,
        },
      ],
      created_at: new Date().toISOString(),
      update_at: new Date().toISOString(),
    };
  }

  async obtenerEstadoPago(merchantOpId: string): Promise<any> {
    this.logger.log(`Mock obtenerEstadoPago Transfermovil: merchantOpId=${merchantOpId}`);
    return {
      transaction_id: merchantOpId,
      status: 'pending',
      status_code: 1113,
      status_denom: 'Pendiente',
      amount: 0,
      currency: 'CUP',
    };
  }

  async crearDevolucion(transactionUuid: string, payload: any): Promise<any> {
    const refundId = `tm_refund_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.logger.log(`Mock crearDevolucion Transfermovil: refundId=${refundId}, txUuid=${transactionUuid}`);
    return {
      transaction_uuid: transactionUuid,
      status_code: 2000,
      status_denom: 'Devolución Total',
      amount: payload?.amount ?? '0.00',
      currency: 'CUP',
      created_at: new Date().toISOString(),
    };
  }

  async obtenerDevolucion(refundId: string): Promise<any> {
    this.logger.log(`Mock obtenerDevolucion Transfermovil: refundId=${refundId}`);
    return {
      transaction_id: refundId,
      status: 'completed',
      amount: '0.00',
      currency: 'CUP',
    };
  }

  validarFirma(_rawBody: string, _signature: string): boolean {
    this.logger.log('Mock validarFirma Transfermovil: firma aceptada (simulada)');
    return true;
  }
}
