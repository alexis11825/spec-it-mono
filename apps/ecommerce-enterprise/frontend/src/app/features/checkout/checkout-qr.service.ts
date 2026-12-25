import { Injectable, inject, signal } from '@angular/core';
import { PaymentService } from '../../core/services/payment.service';
import { PaymentWebSocketService } from '../../core/services/payment-websocket.service';
import { OrderService } from '../../core/services/order.service';
import { CartService } from '../../core/services/cart.service';
import { limpiarClaveOrden } from '../../core/services/order-idempotency';
import { Router } from '@angular/router';

export interface QrState {
  mostrandoQR: boolean;
  qrCompletado: boolean;
  qrExpirado: boolean;
  qrCodeData: string | null;
  qrSegundosRestantes: number;
}

/** Segundos que el checkout espera la confirmación del QR antes de ofrecer regenerarlo. */
export const QR_TIEMPO_ESPERA_SEGUNDOS = 180;

@Injectable({ providedIn: 'root' })
export class CheckoutQrService {
  private readonly paymentService = inject(PaymentService);
  private readonly ws = inject(PaymentWebSocketService);
  private readonly orderService = inject(OrderService);
  private readonly cartService = inject(CartService);
  private readonly router = inject(Router);

  readonly mostrandoQR = signal(false);
  readonly qrCompletado = signal(false);
  readonly qrExpirado = signal(false);
  readonly qrCodeData = signal<string | null>(null);
  readonly qrImageUrl = signal<string | null>(null);
  /** QR estático del comercio: no expira ni tiene countdown. */
  readonly qrEstatico = signal(false);
  readonly qrSegundosRestantes = signal(QR_TIEMPO_ESPERA_SEGUNDOS);

  private qrOrderId = signal<number | null>(null);
  private qrPaymentId = signal<number | null>(null);
  private qrPollingTimer = signal<ReturnType<typeof setInterval> | null>(null);
  private qrCountdownTimer: ReturnType<typeof setInterval> | null = null;
  private qrSocketUnsubscribe: (() => void) | null = null;

  qrTimeLeft(): string {
    const s = this.qrSegundosRestantes();
    const min = Math.floor(s / 60);
    const sec = s % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
  }

  iniciarFlujoQR(
    orderId: number,
    paymentId: number,
    qrData: string,
    opciones?: { estatico?: boolean; qrImageUrl?: string | null },
  ): void {
    const estatico = opciones?.estatico === true;
    this.qrOrderId.set(orderId);
    this.qrPaymentId.set(paymentId);
    this.qrCodeData.set(qrData);
    this.qrImageUrl.set(opciones?.qrImageUrl ?? null);
    this.qrEstatico.set(estatico);
    this.mostrandoQR.set(true);
    this.qrCompletado.set(false);
    this.qrExpirado.set(false);
    this.qrSegundosRestantes.set(QR_TIEMPO_ESPERA_SEGUNDOS);

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('pending_order_id', String(orderId));
    }

    this.iniciarWebSocketQR(orderId);
    this.iniciarPollingQR();
    // El QR estático del comercio es reutilizable y no caduca.
    if (!estatico) this.iniciarCountdownQR();
  }

  detenerTodoQR(): void {
    this.detenerPollingQR();
    this.detenerCountdownQR();
    this.cerrarWebSocketQR();
  }

  /**
   * Cancela el flujo QR y deja el servicio limpio.
   *
   * El servicio vive en la raíz, así que si solo se detienen los timers la
   * vista QR sigue activa al volver al checkout (incluso tras cerrar sesión).
   * Aquí se ocultan la vista y se descartan los datos de la orden anterior.
   */
  cancelarFlujoQR(): void {
    this.detenerTodoQR();
    this.mostrandoQR.set(false);
    this.qrCompletado.set(false);
    this.qrExpirado.set(false);
    this.qrCodeData.set(null);
    this.qrImageUrl.set(null);
    this.qrEstatico.set(false);
    this.qrSegundosRestantes.set(QR_TIEMPO_ESPERA_SEGUNDOS);
    this.qrOrderId.set(null);
    this.qrPaymentId.set(null);
  }

  /**
   * Consulta el estado actual del pago de la orden QR. Si ya está completado
   * muestra el éxito y navega; si falló deja el flujo en expirado.
   * Devuelve true cuando el pago se completó (para no cancelar/regenerar).
   */
  async verificarEstadoActual(): Promise<boolean> {
    const orderId = this.qrOrderId();
    if (!orderId) return false;
    try {
      const pagoStatus = await this.paymentService.obtenerPagoPorOrden(orderId);
      if (pagoStatus?.status === 'completed') {
        this.onQRPaymentCompleted(orderId);
        return true;
      }
      if (pagoStatus?.status === 'failed') {
        this.detenerTodoQR();
        this.mostrandoQR.set(false);
        this.qrExpirado.set(true);
      }
    } catch {
      // Sin respuesta del backend: se mantiene el estado actual.
    }
    return false;
  }

  async regenerarQR(): Promise<void> {
    if (await this.verificarEstadoActual()) return;
    this.cancelarFlujoQR();
  }

  private iniciarWebSocketQR(orderId: number): void {
    this.cerrarWebSocketQR();
    this.ws.connect();
    this.qrSocketUnsubscribe = this.ws.onPaymentStatus(orderId, (event) => {
      if (event.status === 'completed') {
        this.onQRPaymentCompleted(orderId);
      } else if (event.status === 'failed') {
        this.detenerTodoQR();
        this.mostrandoQR.set(false);
      }
    });
  }

  private cerrarWebSocketQR(): void {
    if (this.qrSocketUnsubscribe) {
      this.qrSocketUnsubscribe();
      this.qrSocketUnsubscribe = null;
    }
  }

  private iniciarPollingQR(): void {
    this.detenerPollingQR();
    const orderId = this.qrOrderId();
    if (!orderId) return;

    const timer = setInterval(async () => {
      try {
        const pagoStatus = await this.paymentService.obtenerPagoPorOrden(orderId);
        if (pagoStatus?.status === 'completed') {
          this.onQRPaymentCompleted(orderId);
        } else if (pagoStatus?.status === 'failed') {
          // El backend confirma el fallo (webhook/verificación) → detener el flujo
          // en lugar de seguir sondeando hasta que expire el temporizador.
          this.detenerTodoQR();
          this.mostrandoQR.set(false);
          this.qrExpirado.set(true);
        }
        // 'pending' y 'pending_verification' → seguir esperando confirmación
      } catch {
        // Continuar polling silenciosamente
      }
    }, 5000);
    this.qrPollingTimer.set(timer);
  }

  private iniciarCountdownQR(): void {
    this.detenerCountdownQR();
    this.qrSegundosRestantes.set(QR_TIEMPO_ESPERA_SEGUNDOS);
    this.qrCountdownTimer = setInterval(() => {
      const current = this.qrSegundosRestantes();
      if (current <= 1) {
        this.detenerCountdownQR();
        void this.verificarEstadoActual().then((completado) => {
          if (completado) return;
          this.qrExpirado.set(true);
          this.detenerPollingQR();
          this.cerrarWebSocketQR();
        });
      } else {
        this.qrSegundosRestantes.set(current - 1);
      }
    }, 1000);
  }

  private onQRPaymentCompleted(orderId: number): void {
    if (this.qrCompletado()) return;
    this.detenerTodoQR();
    this.mostrandoQR.set(false);
    this.qrCompletado.set(true);
    this.orderService.cargarOrdenes();
    this.cartService.vaciar();
    limpiarClaveOrden();
    setTimeout(() => {
      this.router.navigate(['/checkout/success'], { queryParams: { orden: orderId } });
      this.cancelarFlujoQR();
    }, 2000);
  }

  private detenerPollingQR(): void {
    const timer = this.qrPollingTimer();
    if (timer) {
      clearInterval(timer);
      this.qrPollingTimer.set(null);
    }
  }

  private detenerCountdownQR(): void {
    if (this.qrCountdownTimer) {
      clearInterval(this.qrCountdownTimer);
      this.qrCountdownTimer = null;
    }
  }
}
