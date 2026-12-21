import { Component, ChangeDetectionStrategy, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { DatePipe } from '@angular/common';
import { OrderService } from '../../core/services/order.service';
import { PaymentService, PaymentOrderStatus } from '../../core/services/payment.service';
import { CupCurrencyPipe } from '../../shared/pipes/currency.pipe';
import { estadoEnEspanol, colorBadge } from '../../shared/utils/order-status.util';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { TransPipe, TranslationService } from '../../core/i18n';
import { AnalyticsService } from '../../core/services/analytics.service';
import { leerCallbackEnzona } from './checkout-callback';

/**
 * Estados visuales de la página de confirmación (URL de retorno de EnZona).
 * - 'verificando': cargando / polling en curso
 * - 'exito':       backend confirma completed/paid
 * - 'fallo':       backend confirma failed
 * - 'reembolsado': backend confirma refunded
 * - 'proceso':     timeout sin estado terminal (el webhook lo resolverá)
 *
 * La decisión sale del backend (fuente de verdad), no de los códigos de la URL.
 */
type ResultadoPago = 'verificando' | 'exito' | 'fallo' | 'reembolsado' | 'proceso';

@Component({
  selector: 'app-checkout-success',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, CupCurrencyPipe, BadgeComponent, TransPipe],
  template: `
    <div class="py-12">
      <div class="max-w-2xl mx-auto">
        @if (consultandoPago() || pollingActivo()) {
          <!-- Consultando estado del pago -->
          <div class="text-center mb-8">
            <div class="w-20 h-20 bg-blue-100 rounded-full mx-auto mb-4 flex items-center justify-center">
              <span class="text-blue-600 text-4xl">🔄</span>
            </div>
            <h1 class="text-3xl font-bold text-blue-800 mb-2">{{ 'checkout.success.verifying' | trans }}</h1>
            <p class="text-blue-600">{{ 'checkout.success.verifyingMessage' | trans }}</p>
          </div>
        } @else if (resultado() === 'fallo') {
          <!-- Fallo confirmado por el backend -->
          <div class="text-center mb-8">
            <div class="w-20 h-20 bg-red-100 rounded-full mx-auto mb-4 flex items-center justify-center">
              <span class="text-red-600 text-4xl">✕</span>
            </div>
            <h1 class="text-3xl font-bold text-gray-800 mb-2">{{ 'checkout.success.failedTitle' | trans }}</h1>
            <p class="text-gray-600">{{ 'checkout.success.failedMessage' | trans }}</p>
          </div>
        } @else if (resultado() === 'reembolsado') {
          <!-- Reembolsado -->
          <div class="text-center mb-8">
            <div class="w-20 h-20 bg-amber-100 rounded-full mx-auto mb-4 flex items-center justify-center">
              <span class="text-amber-600 text-4xl">↩</span>
            </div>
            <h1 class="text-3xl font-bold text-gray-800 mb-2">{{ 'checkout.success.reimbursedTitle' | trans }}</h1>
            <p class="text-gray-600">{{ 'checkout.success.reimbursedMessage' | trans }}</p>
          </div>
        } @else if (resultado() === 'proceso') {
          <!-- Sin estado terminal aún (el webhook lo resolverá) -->
          <div class="text-center mb-8">
            <div class="w-20 h-20 bg-amber-100 rounded-full mx-auto mb-4 flex items-center justify-center">
              <span class="text-amber-600 text-4xl">⏳</span>
            </div>
            <h1 class="text-3xl font-bold text-gray-800 mb-2">{{ 'checkout.success.processingTitle' | trans }}</h1>
            <p class="text-gray-600">{{ 'checkout.success.processingMessage' | trans }}</p>
          </div>
        } @else {
          <!-- Header de éxito -->
          <div class="text-center mb-8">
            <div class="w-20 h-20 bg-green-100 rounded-full mx-auto mb-4 flex items-center justify-center">
              <span class="text-green-600 text-4xl">✓</span>
            </div>
            <h1 class="text-3xl font-bold text-gray-800 mb-2">{{ 'checkout.success.title' | trans }}</h1>
            <p class="text-gray-600">{{ 'checkout.success.subtitle' | trans }}</p>
          </div>
        }

        @if (orden()) {
          <div class="space-y-4">
            <!-- Número de orden -->
            <div class="bg-white rounded-lg shadow-md p-6">
              <div class="flex items-center justify-between mb-4">
                <h2 class="text-xl font-bold text-gray-800">{{ 'checkout.success.orderNumber' | trans:{id: orden()!.id} }}</h2>
                <app-badge [texto]="estadoEnEspanol(orden()!.status)" [color]="colorBadge(orden()!.status)" />
              </div>
              <p class="text-sm text-gray-500">{{ 'checkout.success.date' | trans }} {{ orden()!.createdAt | date:'dd/MM/yyyy HH:mm' }}</p>
            </div>

            <!-- Items -->
            <div class="bg-white rounded-lg shadow-md p-6">
              <h3 class="font-bold text-gray-800 mb-3">{{ 'checkout.success.products' | trans }}</h3>
              @for (item of orden()!.items; track item.productId) {
                <div class="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
                  <div>
                    <p class="font-medium">{{ item.nombre || item.productName || ('checkout.success.productFallback' | trans:{id: item.productId}) }}</p>
                    <p class="text-sm text-gray-500">{{ 'checkout.quantity' | trans:{count: item.quantity} }}</p>
                  </div>
                  <span class="font-medium">{{ item.subtotal || (item.price * item.quantity) | cupCurrency:orden()!.currency }}</span>
                </div>
              }
              <div class="flex justify-between font-bold text-lg mt-3 pt-3 border-t border-gray-200">
                <span>{{ 'checkout.success.total' | trans }}</span>
                <span>{{ orden()!.total | cupCurrency:orden()!.currency }}</span>
              </div>
            </div>

            <!-- Dirección de envío -->
            @if (orden()!.direccionEnvio) {
              <div class="bg-white rounded-lg shadow-md p-6">
                <h3 class="font-bold text-gray-800 mb-2">{{ 'checkout.success.shippingAddress' | trans }}</h3>
                <p class="text-gray-700">{{ orden()!.direccionEnvio!.nombreDestinatario || '' }}</p>
                <p class="text-gray-700">{{ orden()!.direccionEnvio!.calle }} {{ orden()!.direccionEnvio!.numero }}</p>
                @if (orden()!.direccionEnvio!.entreCalles) {
                  <p class="text-gray-500 text-sm">Entre {{ orden()!.direccionEnvio!.entreCalles }}</p>
                }
                <p class="text-gray-700">{{ orden()!.direccionEnvio!.municipio || orden()!.direccionEnvio!.ciudad }}, {{ orden()!.direccionEnvio!.provincia }}</p>
                <p class="text-gray-500 text-sm">Cuba{{ orden()!.direccionEnvio!.codigoPostal ? ' · CP ' + orden()!.direccionEnvio!.codigoPostal : '' }}</p>
                @if (orden()!.direccionEnvio!.telefono) {
                  <p class="text-gray-500 text-sm">Tel: {{ orden()!.direccionEnvio!.telefono }}</p>
                }
              </div>
            }

            <!-- Método de pago -->
            @if (orden()!.metodoPago) {
              <div class="bg-white rounded-lg shadow-md p-6">
                <h3 class="font-bold text-gray-800 mb-2">{{ 'checkout.success.paymentMethod' | trans }}</h3>
                <p class="text-gray-700">{{ metodoPagoLabel(orden()!.metodoPago!) }}</p>
              </div>
            }
          </div>
        } @else if (!consultandoPago() && !pollingActivo()) {
          <div class="bg-white rounded-lg shadow-md p-8 text-center">
            <p class="text-gray-600 mb-4">{{ 'checkout.success.couldNotLoad' | trans }}</p>
          </div>
        }

        <!-- Estado del pago (backend = fuente de verdad) + código de la pasarela (pista de UX) -->
        @if (estadoPago()) {
          <div class="bg-white rounded-lg shadow-md p-6 mt-4">
            <h3 class="font-bold text-gray-800 mb-2">{{ 'checkout.success.paymentStatus' | trans }}</h3>
            <div class="text-sm text-gray-700 space-y-1">
              <p><span class="font-semibold">{{ 'checkout.success.status' | trans }}</span> {{ estadoPago()!.status }}</p>
              <p><span class="font-semibold">{{ 'checkout.success.method' | trans }}</span> {{ estadoPago()!.method }}</p>
              <p><span class="font-semibold">{{ 'checkout.success.amount' | trans }}</span> {{ estadoPago()!.amount | cupCurrency:estadoPago()!.currency }}</p>
            </div>
            @if (codigoGateway()) {
              <p class="text-xs text-gray-400 mt-3">{{ 'checkout.success.gatewayCode' | trans:{code: codigoGateway()!} }}</p>
            }
          </div>
        }

        <!-- Acciones según resultado -->
        @if (resultado() === 'fallo') {
          <div class="flex gap-4 justify-center mt-8">
            <a
              routerLink="/checkout"
              class="bg-green-600 text-white px-6 py-3 rounded-lg hover:bg-green-700 font-semibold no-underline"
            >
              {{ 'checkout.success.retryPayment' | trans }}
            </a>
            <a
              routerLink="/"
              class="bg-gray-200 text-gray-800 px-6 py-3 rounded-lg hover:bg-gray-300 font-semibold no-underline"
            >
              {{ 'checkout.success.continueShopping' | trans }}
            </a>
          </div>
        } @else {
          <div class="flex gap-4 justify-center mt-8">
            <a
              routerLink="/orders"
              class="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 font-semibold no-underline"
            >
              {{ 'checkout.success.viewOrders' | trans }}
            </a>
            <a
              routerLink="/"
              class="bg-gray-200 text-gray-800 px-6 py-3 rounded-lg hover:bg-gray-300 font-semibold no-underline"
            >
              {{ 'checkout.success.continueShopping' | trans }}
            </a>
          </div>
        }
      </div>
    </div>
  `,
})
export class CheckoutSuccessComponent implements OnInit, OnDestroy {
  private readonly orderService = inject(OrderService);
  private readonly paymentService = inject(PaymentService);
  private readonly route = inject(ActivatedRoute);
  private readonly t = inject(TranslationService);
  private readonly analytics = inject(AnalyticsService);
  readonly estadoEnEspanol = estadoEnEspanol;
  readonly colorBadge = colorBadge;

  readonly orden = signal<any>(null);
  readonly consultandoPago = signal(false);
  readonly pollingActivo = signal(false);
  readonly estadoPago = signal<PaymentOrderStatus | null>(null);
  readonly codigoGateway = signal<string | null>(null);
  readonly transactionIdGateway = signal<string | null>(null);

  readonly resultado = computed<ResultadoPago>(() => {
    const s = this.estadoPago()?.status;
    if (s === 'completed' || s === 'paid') return 'exito';
    if (s === 'failed') return 'fallo';
    if (s === 'refunded') return 'reembolsado';
    if (this.consultandoPago() || this.pollingActivo()) return 'verificando';
    return 'proceso';
  });

  private pollingIntervalId: ReturnType<typeof setInterval> | null = null;

  async ngOnInit(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const callback = leerCallbackEnzona(params);

    // Fallback a localStorage (se setea antes de redirigir a la pasarela).
    let ordenId = callback.orderId;
    if (!ordenId && typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('pending_order_id');
      if (stored) {
        const n = Number(stored);
        if (Number.isFinite(n) && n > 0) ordenId = n;
      }
    }

    // Etapa "compra" del embudo: sólo cuando el retorno trae una orden asociada.
    if (ordenId) {
      this.analytics.registrar('purchase');
    }

    // Códigos que EnZona adjunta a la URL de confirmación. Son una pista de UX;
    // el estado definitivo lo decide el backend (webhook + GET status).
    this.codigoGateway.set(callback.gatewayStatus);
    this.transactionIdGateway.set(callback.transactionId);

    if (callback.transactionId || ordenId) {
      await this.cargarOrdenYEstadoPago(ordenId);
    } else {
      await this.cargarOrdenesYBuscar(ordenId);
    }

    // Limpiar pending_order_id de localStorage
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('pending_order_id');
      localStorage.removeItem('pending_order_currency');
    }
  }

  ngOnDestroy(): void {
    this.detenerPolling();
  }

  private async cargarOrdenYEstadoPago(orderId: number | null): Promise<void> {
    this.consultandoPago.set(true);

    try {
      await this.orderService.cargarOrdenes();

      if (orderId) {
        const found = this.orderService.ordenes().find(o => o.id === orderId);
        if (found) this.orden.set(found);

        // Consultar estado del pago al backend (fuente de verdad)
        try {
          const estado = await this.paymentService.obtenerPagoPorOrden(orderId);
          if (estado?.found) {
            this.estadoPago.set(estado);
          }
        } catch {
          // Sin estado del pago todavía: el polling se encarga de reintentar
        }
      } else if (this.orderService.ordenes().length > 0) {
        this.orden.set(this.orderService.ordenes()[0]);
      }

      // Si el pago aún no está en estado terminal, iniciar polling
      if (orderId && (!this.estadoPago() || this.estadoPago()?.status === 'pending')) {
        this.iniciarPollingPago(orderId);
      }
    } finally {
      this.consultandoPago.set(false);
    }
  }

  private async cargarOrdenesYBuscar(orderId: number | null): Promise<void> {
    await this.orderService.cargarOrdenes();
    if (orderId) {
      const found = this.orderService.ordenes().find(o => o.id === orderId);
      if (found) this.orden.set(found);
    } else {
      const ordenes = this.orderService.ordenes();
      if (ordenes.length > 0) this.orden.set(ordenes[0]);
    }
  }

  private iniciarPollingPago(orderId: number): void {
    this.detenerPolling();
    this.pollingActivo.set(true);
    let intentos = 0;
    const MAX_INTENTOS = 20; // ~2 minutos (6s × 20)

    this.pollingIntervalId = setInterval(async () => {
      intentos++;
      try {
        const estado = await this.paymentService.obtenerPagoPorOrden(orderId);
        if (estado?.found) {
          this.estadoPago.set(estado);

          if (estado.status === 'completed' || estado.status === 'failed' || estado.status === 'refunded') {
            // Recargar la orden para reflejar el nuevo estado
            await this.orderService.cargarOrdenes();
            const found = this.orderService.ordenes().find(o => o.id === orderId);
            if (found) this.orden.set(found);
            this.detenerPolling();
          }
        }
      } catch {
        // Error transitorio al consultar el pago: se reintenta en el siguiente ciclo
      }

      if (intentos >= MAX_INTENTOS) {
        this.detenerPolling();
      }
    }, 6000);
  }

  private detenerPolling(): void {
    this.pollingActivo.set(false);
    if (this.pollingIntervalId) {
      clearInterval(this.pollingIntervalId);
      this.pollingIntervalId = null;
    }
  }

  metodoPagoLabel(metodo: string): string {
    const keyMap: Record<string, string> = {
      enzona_wallet: 'checkout.success.enzonaWallet',
      enzona_transfer: 'checkout.success.bankTransfer',
      enzona_qr: 'checkout.success.qrPayment',
    };
    const key = keyMap[metodo];
    return key ? this.t.translate(key) : metodo;
  }
}
