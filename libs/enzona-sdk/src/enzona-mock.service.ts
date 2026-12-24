import { Injectable, Logger } from '@nestjs/common';

/**
 * Servicio mock que simula la API de EnZona.
 * Genera respuestas coherentes con los estados y variables reales
 * para que el flujo de pago funcione end-to-end sin credenciales.
 *
 * Estados simulados: pending → confirmed → completed
 * Variables simuladas: transaction_uuid, links, qr_code, signature
 *
 * Cuando ENZONA_MOCK=false y las credenciales reales estén disponibles,
 * el EnzonaModule inyecta EnzonaService (real) en lugar de este mock.
 */
@Injectable()
export class EnzonaMockService {
  private readonly logger = new Logger(EnzonaMockService.name);
  private readonly baseUrl: string;
  private readonly estadoPagos = new Map<string, number>(); // transactionId -> count de consultas

  constructor() {
    this.baseUrl = process.env.APP_URL || 'http://localhost:3003';
    this.logger.log('🔌 EnzonaMockService activo — simulando pasarela de pagos');
  }

  private _getConfirmCount(transactionId: string): number {
    return this.estadoPagos.get(transactionId) ?? 0;
  }

  private _setConfirmCount(transactionId: string, count: number): void {
    this.estadoPagos.set(transactionId, count);
  }

  /**
   * Simula la creación de un pago en EnZona.
   * Devuelve una respuesta con el mismo formato que la API real:
   *   - transaction_uuid (transaction_id)
   *   - links → [{ rel: 'confirm', method: 'REDIRECT', href }] al endpoint mock de completar pago
   *   - redirect_url → mismo destino del link (compatibilidad con consumidores previos)
   *   - qr_code
   *   - status: 'pending'
   */
  async crearPago(payload: any): Promise<any> {
    const txId = `tz_mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const orderId = payload?.order_id ?? payload?.orderId ?? 0;
    const redirectUrl = `${this.baseUrl}/api/v1/payments/mock-complete?transaction_id=${txId}&order_id=${orderId}`;

    this.logger.log(`Mock crearPago: txId=${txId}, orderId=${orderId}, monto=${payload?.amount?.total ?? payload?.amount}`);

    return {
      id: txId,
      transaction_uuid: txId,
      status: 'pending',
      status_code: 1113,
      status_denom: 'PENDIENTE',
      links: [{ rel: 'confirm', method: 'REDIRECT', href: redirectUrl }],
      redirect_url: redirectUrl,
      qr_code: `enzona://pay/${txId}`,
      created_at: new Date().toISOString(),
      amount: payload?.amount,
      currency: payload?.currency || 'CUP',
      method: payload?.method || 'enzona_wallet',
      merchant_op_id: payload?.merchant_op_id ?? payload?.idempotency_key ?? null,
    };
  }

  /**
   * Simula la creación de un código QR de pago para comercio.
   * Devuelve qr_code (cadena para generar el QR) y status: 'pending'.
   * El usuario escanea el QR con la app EnZona para completar el pago.
   */
  async crearPagoQR(payload: any): Promise<any> {
    const txId = `tz_mock_qr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const orderId = payload?.order_id ?? payload?.orderId ?? 0;
    const amount = payload?.amount ?? '0.00';

    this.logger.log(`Mock crearPagoQR: txId=${txId}, orderId=${orderId}, monto=${amount}`);

    return {
      qr_code: `enzona://qr/pay/${txId}`,
      qr_image_url: null,
      transaction_id: txId,
      transaction_uuid: txId,
      vendor_identity_code: `qr_${txId}`,
      status: 'pending',
      status_code: 1113,
      status_denom: 'PENDIENTE',
      amount,
      currency: payload?.currency || 'CUP',
      description: payload?.description || '',
      return_url: payload?.return_url ?? '',
      created_at: new Date().toISOString(),
      order_id: orderId,
    };
  }

  /**
   * Simula la obtención del QR estático del comercio (GET /payments/vendor/code).
   * Devuelve un código reutilizable que codifica el comercio; el monto lo
   * introduce el cliente en la app EnZona, por eso no se incluye en el QR.
   */
  async obtenerQRComercio(params?: {
    fundingSourceUuid?: string;
    amount?: number | string;
    vendorIdentityCode?: string;
    description?: string;
    currency?: string;
    paymentPassword?: string;
  }): Promise<any> {
    const vendorIdentityCode =
      params?.vendorIdentityCode || process.env.ENZONA_STATIC_QR_VENDOR_ID || 'mock_vendor_static_qr';
    const qrCodeData = `enzona://comercio/${vendorIdentityCode}`;

    this.logger.log(`Mock obtenerQRComercio: vendor=${vendorIdentityCode}, monto=${params?.amount ?? 'libre'}`);

    return {
      funding_source_uuid: params?.fundingSourceUuid ?? process.env.ENZONA_FUNDING_SOURCE_UUID ?? 'mock_funding_source',
      vendor_identity_code: vendorIdentityCode,
      qr_code_data: qrCodeData,
      qr_code: qrCodeData,
      qr_image_url: null,
      amount: params?.amount ?? null,
      currency: params?.currency ?? 'CUP',
      description: params?.description ?? 'Venta por QR estático',
      status_code: 1111,
      status_denom: 'ACCEPTED',
      status: 'completed',
      qrCodeData,
      qrImageUrl: null,
      vendorIdentityCode,
    };
  }

  /**
   * Simula la consulta del estado de un QR de pago (GET /qr/{qr_code}).
   * La QRAPI es distinta de la Payment API: el código QR solo se consulta aquí.
   * Primera consulta: 1116 (confirmado) y expone la referencia del pago real,
   * lo que permite reutilizar la verificación del flujo Wallet.
   * Consultas posteriores: 1111 (aceptado).
   */
  async consultarEstadoQR(qrCode: string): Promise<any> {
    this.logger.log(`Mock consultarEstadoQR: qrCode=${qrCode}`);
    const count = this._getConfirmCount(qrCode);
    this._setConfirmCount(qrCode, count + 1);
    return {
      qr_code: qrCode,
      transaction_uuid: count === 0 ? `tz_mock_pay_${qrCode}` : undefined,
      status_code: count === 0 ? 1116 : 1111,
      status_denom: count === 0 ? 'CONFIRMED' : 'ACCEPTED',
      status: count === 0 ? 'confirmed' : 'completed',
    };
  }

  /**
   * Simula el listado de pagos de la Payment API.
   * En modo mock no hay pagos QR reales que reconciliar, así que devuelve una
   * lista vacía con la misma forma que la API.
   */
  async listarPagos(_params?: {
    limit?: number;
    offset?: number;
    startDate?: string;
    endDate?: string;
    statusFilter?: string;
  }): Promise<any> {
    this.logger.log('Mock listarPagos: lista vacía (sin pagos QR que reconciliar)');
    return {
      payments: [],
      pagination: { total: 0, limit: _params?.limit ?? 100, offset: _params?.offset ?? 0 },
    };
  }

  /**
   * Simula la consulta del estado de un pago en EnZona.
   * En modo mock, el estado avanza vía mock-complete:
   *   - Primera consulta: status_code 1116 (confirmado, cliente pagó)
   *   - Consultas posteriores: status_code 1111 (aceptado, completado)
   */
  async obtenerEstadoPago(paymentId: string): Promise<any> {
    this.logger.log(`Mock obtenerEstadoPago: paymentId=${paymentId}`);
    const count = this._getConfirmCount(paymentId);
    this._setConfirmCount(paymentId, count + 1);
    return {
      transaction_id: paymentId,
      status_code: count === 0 ? 1116 : 1111,
      status_denom: count === 0 ? 'CONFIRMED' : 'ACCEPTED',
      status: 'completed',
      amount: 0,
      currency: 'CUP',
    };
  }

  /**
   * Simula la confirmación del pago en EnZona (POST /payments/{id}/complete).
   * En modo mock, completar = capturar el dinero.
   *
   * Retorna un status_code según el flujo real:
   *  - 1116: pago confirmado (cliente seleccionó tarjeta) → luego llamar a completarPago
   *  - 1111: aceptado (pago completado exitosamente)
   *  - 1112: fallido (pago rechazado, ej. saldo insuficiente)
   *  - 1120/1121: procesando / en proceso
   *
   * Simulación: primero devolvemos 1116 al consultar, y 1111 al completar.
   */
  async consultarEstadoPago(transactionId: string): Promise<any> {
    this.logger.log(`Mock consultarEstadoPago: transactionId=${transactionId}`);
    // Primero devolvemos 1116 (confirmado) y luego 1111 (completado)
    const count = this._getConfirmCount(transactionId);
    this._setConfirmCount(transactionId, count + 1);
    return {
      transaction_id: transactionId,
      status_code: count === 0 ? 1116 : 1111,
      status_denom: count === 0 ? 'CONFIRMED' : 'ACCEPTED',
      status: 'completed',
    };
  }

  /**
   * Simula completar un pago en EnZona (POST /payments/{id}/complete).
   * Devuelve status_code 1111 = aceptado.
   */
  async completarPago(transactionId: string): Promise<any> {
    this.logger.log(`Mock completarPago: transactionId=${transactionId}`);
    return {
      transaction_id: transactionId,
      status_code: 1111,
      status_denom: 'ACCEPTED',
      status: 'completed',
      completed_at: new Date().toISOString(),
    };
  }

  /**
   * Simula la devolución de un pago (POST /payments/{id}/refund).
   * Devuelve status_code 1111 = aceptado, igual que la API real.
   */
  async refund(
    transactionId: string,
    options?: { amount?: number | string; description?: string },
  ): Promise<any> {
    this.logger.log(
      `Mock refund: transactionId=${transactionId}, monto=${options?.amount ?? 'total'}, motivo=${options?.description ?? '—'}`,
    );
    return {
      refund_uuid: `rf_mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      transaction_uuid: transactionId,
      status_code: 1111,
      status_denom: 'ACCEPTED',
      status: 'refunded',
      amount: options?.amount ?? null,
      description: options?.description ?? null,
      refunded_at: new Date().toISOString(),
    };
  }

  /**
   * Simula la validación de firma HMAC.
   * En modo mock siempre devuelve true (no hay firma real que validar).
   */
  validarFirma(_rawBody: string, _signature: string): boolean {
    this.logger.log('Mock validarFirma: firma aceptada (simulada)');
    return true;
  }

  /**
   * Genera el payload de un webhook simulado con estado 'completed'.
   * Usa el mismo formato snake_case que enviaría EnZona realmente.
   */
  generarWebhookCompletado(transactionId: string, orderId: number, amount: number): Record<string, unknown> {
    return {
      transaction_id: transactionId,
      status: 'completed',
      order_id: orderId,
      amount,
      currency: 'CUP',
      method: 'enzona_wallet',
      completed_at: new Date().toISOString(),
      signature: this.generarFirmaMock(transactionId),
    };
  }

  /**
   * Genera una firma mock para simular el header X-Signature.
   * Formato: "sha256=<hex>" para mantener consistencia con el formato real.
   */
  private generarFirmaMock(transactionId: string): string {
    const crypto = require('crypto');
    const hmac = crypto.createHmac('sha256', 'mock_secret_key');
    hmac.update(transactionId);
    return `sha256=${hmac.digest('hex')}`;
  }
}
