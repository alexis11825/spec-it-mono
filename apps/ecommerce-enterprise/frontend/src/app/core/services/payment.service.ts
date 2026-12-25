import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { OdooHttpService } from './odoo-http.service';

export interface CrearPagoResponse {
  paymentId: number;
  enzonaTransactionId: string | null;
  redirectUrl: string | null;
  qrCode: string | null;
  qrImageUrl?: string | null;
  status: string;
  idempotent?: boolean;
  error?: boolean;
  message?: string;
}

export interface CrearPagoPayload {
  orderId?: number;
  order_id?: number;
  amount: number;
  currency?: string;
  method?: string;
  items?: { productId: number; name?: string; description?: string; quantity: number; price: number; tax?: number }[];
  return_url?: string;
  cancel_url?: string;
  merchant_op_id?: string;
  description?: string;
  idempotencyKey?: string;
  discountAmount?: number;
  freeShipping?: boolean;
}

export interface PaymentOrderStatus {
  found: boolean;
  paymentId?: number;
  orderId?: number;
  amount?: number;
  currency?: string;
  method?: string;
  status?: string;
  createdAt?: string;
}

/**
 * Servicio Angular para la gestión de pagos.
 * Se comunica con el microservicio de pagos (puerto 3003) a través del gateway.
 *
 * - `crearPago()` → Inicia un pago (EnZona, QR, o Transfermovil).
 * - `completarPagoMock()` → Simula la completación del pago cuando ENZONA_MOCK=true.
 * - `obtenerStatus()` → Verifica si el backend está en modo mock.
 * - `obtenerPagoPorOrden()` → Estado del pago de una orden.
 */
@Injectable({ providedIn: 'root' })
export class PaymentService {
  private readonly odooHttp = inject(OdooHttpService);

  /**
   * Crea un pago enviando los datos al endpoint `/payments/create`.
   * En modo mock devuelve un transactionId simulado y un redirectUrl al endpoint mock-complete.
   * En modo real redirige a la pasarela correspondiente (EnZona o Transfermovil).
   */
  async crearPago(datos: CrearPagoPayload): Promise<CrearPagoResponse> {
    const idempotencyKey = datos.idempotencyKey?.trim() || this.generarClaveIdempotencia();
    const res = await firstValueFrom(
      this.odooHttp.post<CrearPagoResponse>('/payments/create', datos, {
        headers: { 'x-idempotency-key': idempotencyKey },
      }),
    );
    return res ?? { paymentId: 0, enzonaTransactionId: null, redirectUrl: null, qrCode: null, status: 'failed', error: true, message: 'Sin respuesta del servidor' };
  }

  private generarClaveIdempotencia(): string {
    const uuid = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    return `pay_${uuid}`;
  }

  /**
   * Simula la completación del pago llamando al endpoint mock-complete.
   * Solo se usa cuando la API de EnZona no está disponible (ENZONA_MOCK=true).
   */
  async completarPagoMock(transactionId: string, orderId: number, amount?: number): Promise<{ success: boolean; message: string }> {
    const res = await firstValueFrom(this.odooHttp.post<{ success: boolean; message: string }>('/payments/mock-complete', {
      transactionId,
      orderId,
      amount,
    }));
    return res ?? { success: false, message: 'Sin respuesta' };
  }

  /**
   * Verifica si el servicio de pagos está en modo mock.
   */
  async obtenerStatus(): Promise<{ message: string; mock: boolean }> {
    const res = await firstValueFrom(this.odooHttp.get<{ message: string; mock: boolean }>('/payments/status'));
    return res ?? { message: 'unknown', mock: false };
  }

  /**
   * Obtiene el estado del pago de una orden.
   */
  async obtenerPagoPorOrden(orderId: number): Promise<PaymentOrderStatus> {
    const res = await firstValueFrom(this.odooHttp.get<PaymentOrderStatus>(`/payments/order/${orderId}`));
    return res ?? { found: false };
  }
}
