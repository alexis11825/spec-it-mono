import { Component, ChangeDetectionStrategy, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { CartService } from '../../core/services/cart.service';
import { PaymentService, PaymentOrderStatus } from '../../core/services/payment.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { leerCallbackEnzona } from './checkout-callback';

/**
 * Página de cancelación (URL de cancelación de EnZona).
 *
 * Según el soporte de EnZona, a esta URL llegan TANTO las cancelaciones del
 * cliente como los fallos del pago. Por eso el estado definitivo se consulta
 * al backend (fuente de verdad) y se diferencia:
 * - 'fallido':   backend reporta failed (tarjeta rechazada, saldo insuficiente…)
 * - 'cancelado': el usuario salió sin completar (sin cargo)
 *
 * Si el backend llega a confirmar un pago COMPLETADO (caso defensivo), se
 * redirige a la página de confirmación.
 */
type ModoCancel = 'verificando' | 'fallido' | 'cancelado';

@Component({
  selector: 'app-checkout-cancel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TransPipe],
  template: `
    <div class="py-12">
      <div class="max-w-lg mx-auto">
        @if (modo() === 'verificando') {
          <!-- Comprobando el estado real del pago -->
          <div class="text-center mb-8">
            <div class="w-20 h-20 bg-blue-100 rounded-full mx-auto mb-4 flex items-center justify-center">
              <span class="text-blue-600 text-4xl">🔄</span>
            </div>
            <h1 class="text-3xl font-bold text-blue-800 mb-2">{{ 'checkout.cancel.checking' | trans }}</h1>
            <p class="text-blue-600">{{ 'checkout.cancel.checkingMessage' | trans }}</p>
          </div>
        } @else {
          <!-- Header -->
          @if (modo() === 'fallido') {
            <div class="text-center mb-8">
              <div class="w-20 h-20 bg-red-100 rounded-full mx-auto mb-4 flex items-center justify-center">
                <span class="text-red-600 text-4xl">✕</span>
              </div>
              <h1 class="text-3xl font-bold text-gray-800 mb-2">{{ 'checkout.cancel.failedTitle' | trans }}</h1>
              <p class="text-gray-600">{{ 'checkout.cancel.failedSubtitle' | trans }}</p>
            </div>
          } @else {
            <div class="text-center mb-8">
              <div class="w-20 h-20 bg-red-100 rounded-full mx-auto mb-4 flex items-center justify-center">
                <span class="text-red-600 text-4xl">✕</span>
              </div>
              <h1 class="text-3xl font-bold text-gray-800 mb-2">{{ 'checkout.cancel.title' | trans }}</h1>
              <p class="text-gray-600">{{ 'checkout.cancel.subtitle' | trans }}</p>
            </div>
          }

          <!-- Explicación -->
          <div class="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 class="font-bold text-gray-800 mb-3">{{ 'checkout.cancel.whatHappened' | trans }}</h2>
            @if (modo() === 'fallido') {
              <ul class="space-y-2 text-gray-600">
                <li class="flex items-start gap-2">
                  <span class="text-gray-400 mt-1">•</span>
                  <span>{{ 'checkout.cancel.failedReason1' | trans }}</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-gray-400 mt-1">•</span>
                  <span>{{ 'checkout.cancel.noCharge' | trans }}</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-gray-400 mt-1">•</span>
                  <span>{{ 'checkout.cancel.itemsPreserved' | trans }}</span>
                </li>
              </ul>
            } @else {
              <ul class="space-y-2 text-gray-600">
                <li class="flex items-start gap-2">
                  <span class="text-gray-400 mt-1">•</span>
                  <span>{{ 'checkout.cancel.paymentCancelled' | trans }}</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-gray-400 mt-1">•</span>
                  <span>{{ 'checkout.cancel.noCharge' | trans }}</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-gray-400 mt-1">•</span>
                  <span>{{ 'checkout.cancel.itemsPreserved' | trans }}</span>
                </li>
              </ul>
            }
            @if (codigoGateway()) {
              <p class="text-xs text-gray-400 mt-3">{{ 'checkout.cancel.gatewayCode' | trans:{code: codigoGateway()!} }}</p>
            }
          </div>

          <!-- Sugerencias -->
          <div class="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
            <h2 class="font-bold text-blue-800 mb-2">{{ 'checkout.cancel.whatCanYouDo' | trans }}</h2>
            <ul class="space-y-2 text-blue-700">
              <li>{{ 'checkout.cancel.retrySameMethod' | trans }}</li>
              <li>{{ 'checkout.cancel.changeMethod' | trans }}</li>
              <li>{{ 'checkout.cancel.checkFunds' | trans }}</li>
            </ul>
          </div>

          <!-- Acciones -->
          <div class="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              (click)="reintentar()"
              class="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-lg font-semibold cursor-pointer border-none"
            >
              {{ 'checkout.cancel.retry' | trans }}
            </button>
            <a
              routerLink="/cart"
              class="bg-gray-200 text-gray-800 px-6 py-3 rounded-lg hover:bg-gray-300 font-semibold no-underline text-center"
            >
              {{ 'checkout.cancel.backToCart' | trans }}
            </a>
          </div>
        }
      </div>
    </div>
  `,
})
export class CheckoutCancelComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly cartService = inject(CartService);
  private readonly paymentService = inject(PaymentService);
  readonly t = inject(TranslationService);

  readonly consultandoPago = signal(false);
  readonly pollingActivo = signal(false);
  readonly estadoPago = signal<PaymentOrderStatus | null>(null);
  readonly codigoGateway = signal<string | null>(null);
  readonly transactionIdGateway = signal<string | null>(null);

  readonly modo = computed<ModoCancel>(() => {
    const s = this.estadoPago()?.status;
    if (s === 'failed') return 'fallido';
    if (this.consultandoPago() || this.pollingActivo()) return 'verificando';
    return 'cancelado';
  });

  private pollingIntervalId: ReturnType<typeof setInterval> | null = null;

  async ngOnInit(): Promise<void> {
    const callback = leerCallbackEnzona(this.route.snapshot.queryParamMap);

    // Fallback a localStorage (se setea antes de redirigir a la pasarela).
    let ordenId = callback.orderId;
    if (!ordenId && typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('pending_order_id');
      if (stored) {
        const n = Number(stored);
        if (Number.isFinite(n) && n > 0) ordenId = n;
      }
    }

    // Códigos que la pasarela adjunta a la URL (pista de UX; el backend decide).
    this.codigoGateway.set(callback.gatewayStatus);
    this.transactionIdGateway.set(callback.transactionId);

    if (ordenId) {
      await this.cargarEstadoPago(ordenId);
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('pending_order_id');
      localStorage.removeItem('pending_order_currency');
    }
  }

  ngOnDestroy(): void {
    this.detenerPolling();
  }

  /**
   * Consulta el estado del pago al backend. Si llega a estar COMPLETADO,
   * redirige a la página de confirmación (caso defensivo). Si sigue pendiente,
   * inicia un polling breve para capturar webhooks tardíos.
   */
  private async cargarEstadoPago(orderId: number): Promise<void> {
    this.consultandoPago.set(true);
    try {
      const estado = await this.paymentService.obtenerPagoPorOrden(orderId);
      if (estado?.found) {
        this.estadoPago.set(estado);
        if (estado.status === 'completed' || estado.status === 'paid') {
          this.irAConfirmacion(orderId);
          return;
        }
      }
      // Pendiente o sin dato: polling breve
      this.iniciarPolling(orderId);
    } catch {
      // Sin datos del backend → tratar como cancelado (estado por defecto)
    } finally {
      this.consultandoPago.set(false);
    }
  }

  private iniciarPolling(orderId: number): void {
    this.detenerPolling();
    this.pollingActivo.set(true);
    let intentos = 0;
    const MAX_INTENTOS = 10; // ~30 segundos (3s × 10)

    this.pollingIntervalId = setInterval(async () => {
      intentos++;
      try {
        const estado = await this.paymentService.obtenerPagoPorOrden(orderId);
        if (estado?.found) {
          this.estadoPago.set(estado);
          if (estado.status === 'completed' || estado.status === 'paid') {
            this.irAConfirmacion(orderId);
            this.detenerPolling();
            return;
          }
          if (estado.status === 'failed') {
            this.detenerPolling();
            return;
          }
        }
      } catch {
        // Si el sondeo falla se reintenta en el siguiente ciclo
      }

      if (intentos >= MAX_INTENTOS) {
        this.detenerPolling();
      }
    }, 3000);
  }

  private detenerPolling(): void {
    this.pollingActivo.set(false);
    if (this.pollingIntervalId) {
      clearInterval(this.pollingIntervalId);
      this.pollingIntervalId = null;
    }
  }

  /** Redirige a la página de confirmación (defensivo: el pago sí se completó). */
  private irAConfirmacion(orderId: number): void {
    this.detenerPolling();
    this.router.navigate(['/checkout/success'], { queryParams: { orden: String(orderId) } });
  }

  reintentar(): void {
    if (!this.cartService.vacio()) {
      this.router.navigate(['/checkout']);
    } else {
      this.router.navigate(['/']);
    }
  }
}
