import { Component, ChangeDetectionStrategy, inject, signal, PLATFORM_ID } from '@angular/core';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { OrderService } from '../../core/services/order.service';
import { CartService } from '../../core/services/cart.service';
import { CupCurrencyPipe } from '../../shared/pipes/currency.pipe';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import {
  colorBadge,
  estadoEnEspanol,
  indiceTimeline,
  TIMELINE_STEPS,
} from '../../shared/utils/order-status.util';
import { itemsOrdenACarrito } from '../../shared/utils/reorder.util';
import { ToastrService } from '../../core/services/toastr.service';
import { IOrden, IItemOrden, EstadoOrden, IOrdenDocumento } from '../../core/interfaces';
import { TransPipe, TranslationService } from '../../core/i18n';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, CupCurrencyPipe, BadgeComponent, TransPipe],
  template: `
    <div class="py-8">
      @if (cargando()) {
        <div class="text-center py-12">
          <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p class="mt-4 text-gray-500">{{ 'orders.detail.loading' | trans }}</p>
        </div>
      } @else if (orden(); as o) {
        <div class="mb-6">
          <a routerLink="/orders" class="text-blue-600 hover:underline no-underline">{{ 'orders.detail.backToOrders' | trans }}</a>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 class="text-3xl font-bold">{{ 'orders.detail.orderNumber' | trans:{id: o.id} }}</h1>
            <p class="text-gray-600">{{ 'orders.detail.placedOn' | trans:{date: (o.createdAt | date:'fullDate') ?? ''} }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button (click)="imprimirRecibo()"
              class="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium py-2 px-4 rounded-lg cursor-pointer border-none text-sm">
              {{ 'orders.detail.printReceipt' | trans }}
            </button>
            <button (click)="descargarPdf(o.id)"
              class="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg cursor-pointer border-none text-sm">
              {{ 'orders.detail.downloadPdf' | trans }}
            </button>
            <button (click)="reordenar(o)"
              class="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg cursor-pointer border-none text-sm">
              {{ 'orders.detail.reorder' | trans }}
            </button>
            <button (click)="solicitarDuplicar()"
              class="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded-lg cursor-pointer border-none text-sm">
              {{ 'orders.detail.duplicate' | trans }}
            </button>
            @if (puedeCancelar(o.status)) {
              <button (click)="solicitarCancelacion()"
                class="bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-lg cursor-pointer border-none text-sm">
                {{ 'orders.detail.cancelOrder' | trans }}
              </button>
            }
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <!-- Columna principal -->
          <div class="lg:col-span-2 space-y-6">

            <!-- Timeline de seguimiento -->
            <div class="bg-white rounded-lg shadow-md p-6">
              <h2 class="text-xl font-bold mb-6">{{ 'orders.detail.tracking' | trans }}</h2>

              @if (o.status === 'cancelled') {
                <div class="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
                  <span class="text-2xl">🚫</span>
                  <div>
                    <p class="font-semibold text-red-800">{{ 'orders.detail.orderCancelled' | trans }}</p>
                    <p class="text-sm text-red-600">{{ 'orders.detail.cancelMessage' | trans }}</p>
                  </div>
                </div>
              } @else {
                <div class="flex items-start justify-between relative">
                  <!-- Línea de fondo -->
                  <div class="absolute top-5 left-0 right-0 h-1 bg-gray-200 z-0"></div>
                  <!-- Línea de progreso -->
                  <div class="absolute top-5 left-0 h-1 bg-blue-500 z-0"
                    [style.width.%]="porcentajeTimeline(o.status)"></div>

                  @for (step of timelineSteps; track step.key) {
                    <div class="flex flex-col items-center relative z-10 flex-1">
                      <div [class]="esStepCompletado(o.status, step.key)
                        ? 'w-10 h-10 rounded-full bg-blue-500 text-white flex items-center justify-center text-lg shadow-md'
                        : esStepActual(o.status, step.key)
                          ? 'w-10 h-10 rounded-full bg-blue-100 border-2 border-blue-500 text-blue-600 flex items-center justify-center text-lg shadow-md'
                          : 'w-10 h-10 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center text-lg'">
                        {{ step.icon }}
                      </div>
                      <p [class]="esStepCompletado(o.status, step.key) || esStepActual(o.status, step.key)
                        ? 'text-xs mt-2 font-medium text-blue-700 text-center'
                        : 'text-xs mt-2 text-gray-400 text-center'">
                        {{ step.labelKey | trans }}
                      </p>
                    </div>
                  }
                </div>
              }

              <!-- Guía de envío (estado del envío por transportista) -->
              @if (o.trackingNumber || o.carrier) {
                <div class="mt-6 p-4 bg-gray-50 border border-gray-200 rounded-lg space-y-1 text-sm text-gray-700">
                  @if (o.carrier) {
                    <p><span class="font-semibold">{{ 'orders.detail.carrier' | trans }}:</span> {{ o.carrier }}</p>
                  }
                  @if (o.trackingNumber) {
                    <p><span class="font-semibold">{{ 'orders.detail.trackingNumber' | trans }}:</span> {{ o.trackingNumber }}</p>
                  }
                </div>
              }

              <!-- Seguimiento del envío -->
              @if (o.trackingUrl || o.trackingNumber) {
                <div class="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg flex items-center gap-3">
                  <span class="text-2xl">🔗</span>
                  <div>
                    <p class="font-semibold text-blue-800">{{ 'orders.detail.trackingAvailable' | trans }}</p>
                    @if (o.trackingNumber) {
                      <a [routerLink]="['/rastreo', o.trackingNumber]"
                        class="text-blue-600 hover:underline text-sm no-underline">
                        {{ 'orders.detail.viewTracking' | trans }}
                      </a>
                    } @else if (o.trackingUrl) {
                      <a [href]="o.trackingUrl" target="_blank" rel="noopener noreferrer"
                        class="text-blue-600 hover:underline text-sm no-underline">
                        {{ 'orders.detail.viewTracking' | trans }}
                      </a>
                    }
                  </div>
                </div>
              }
            </div>

            <!-- Documentos (papeles del pedido) -->
            @if (documentos().length) {
              <div class="bg-white rounded-lg shadow-md p-6">
                <h2 class="text-xl font-bold mb-4">{{ 'orders.detail.documents' | trans }}</h2>
                <ul class="divide-y divide-gray-100 text-sm">
                  @for (doc of documentos(); track doc.id) {
                    <li class="py-3 flex items-center justify-between gap-3">
                      <div class="min-w-0">
                        <p class="font-medium text-gray-800 truncate">{{ doc.nombre }}</p>
                        <p class="text-xs text-gray-500">
                          {{ etiquetaTipoDocumento(doc.tipo) }} · {{ formatearTamanio(doc.tamanio) }} ·
                          {{ doc.creadoEn | date:'short' }}
                        </p>
                      </div>
                      <a [href]="urlDescarga(doc)" target="_blank" rel="noopener noreferrer"
                        class="text-blue-600 hover:underline text-xs flex-shrink-0 no-underline">
                        {{ 'orders.detail.download' | trans }}
                      </a>
                    </li>
                  }
                </ul>
              </div>
            }

            <!-- Items -->
            <div class="bg-white rounded-lg shadow-md p-6">
              <h2 class="text-xl font-bold mb-4">{{ 'orders.detail.articles' | trans }}</h2>
              <div class="space-y-4">
                @for (item of o.items; track item.productId) {
                  <div class="flex gap-4 py-4 border-b last:border-b-0">
                    <div class="w-20 h-20 bg-gray-100 rounded flex items-center justify-center flex-shrink-0">
                      <span class="text-gray-400 text-xs">{{ 'orders.detail.product' | trans }}</span>
                    </div>
                    <div class="flex-1">
                      <h3 class="font-semibold">{{ item.nombre || item.productName || ('Producto #' + item.productId) }}</h3>
                      <p class="text-gray-600 text-sm">{{ 'orders.detail.quantity' | trans:{count: item.quantity} }}</p>
                    </div>
                    <div class="text-right">
                      <p class="font-semibold">{{ item.price * item.quantity | cupCurrency:(item.currency || o.currency || 'CUP') }}</p>
                      <p class="text-sm text-gray-600">{{ item.price | cupCurrency:(item.currency || o.currency || 'CUP') }} {{ 'orders.detail.each' | trans }}</p>
                    </div>
                  </div>
                }
              </div>
            </div>
          </div>

          <!-- Columna lateral -->
          <div class="lg:col-span-1 space-y-6">
            <!-- Estado -->
            <div class="bg-white rounded-lg shadow-md p-6">
              <h2 class="text-xl font-bold mb-4">{{ 'orders.detail.orderStatus' | trans }}</h2>
              <app-badge [texto]="estadoEnEspanol(o.status, t)" [color]="colorBadge(o.status)" />
              @if (o.updatedAt) {
                <p class="text-xs text-gray-400 mt-2">{{ 'orders.detail.lastUpdate' | trans:{date: (o.updatedAt | date:'dd/MM/yyyy HH:mm') ?? ''} }}</p>
              }
            </div>

            <!-- Resumen -->
            <div class="bg-white rounded-lg shadow-md p-6">
              <h2 class="text-xl font-bold mb-4">{{ 'orders.detail.summary' | trans }}</h2>
              <div class="space-y-2 mb-4">
                <div class="flex justify-between text-sm">
                  <span>{{ 'orders.detail.subtotal' | trans }}</span>
                  <span>{{ subtotal(o) | cupCurrency:(o.currency || 'CUP') }}</span>
                </div>
                @if ((o.discountAmount ?? 0) > 0) {
                  <div class="flex justify-between text-sm text-green-600">
                    <span>{{ 'checkout.discount' | trans:{percent: o.discountPercent ?? 0} }}</span>
                    <span>-{{ o.discountAmount | cupCurrency:(o.currency || 'CUP') }}</span>
                  </div>
                }
                <div class="flex justify-between text-sm">
                  <span>{{ 'orders.detail.shipping' | trans }}</span>
                  @if ((o.shippingCost ?? 0) > 0) {
                    <span>{{ o.shippingCost | cupCurrency:(o.currency || 'CUP') }}</span>
                  } @else if (o.tipoEnvio === 'recogida') {
                    <span>{{ 'checkout.pickupPoint' | trans }}</span>
                  } @else {
                    <span class="text-green-600">{{ 'cart.freeShipping' | trans }}</span>
                  }
                </div>
                @if (descuadreEnvio(o)) {
                  <p class="text-xs text-amber-700">{{ 'orders.detail.legacyTotalNote' | trans }}</p>
                }
              </div>
              <div class="border-t pt-4 mb-4">
                <div class="flex justify-between text-lg font-bold">
                  <span>{{ 'orders.detail.total' | trans }}</span>
                  <span>{{ o.total | cupCurrency:(o.currency || 'CUP') }}</span>
                </div>
              </div>
              @if (o.metodoPago) {
                <div class="text-sm text-gray-600">
                  <p><span class="font-semibold">{{ 'orders.detail.paymentMethod' | trans }}</span> {{ o.metodoPago }}</p>
                </div>
              }
            </div>

            <!-- Dirección de envío -->
            @if (o.direccionEnvio) {
              <div class="bg-white rounded-lg shadow-md p-6">
                <h2 class="text-xl font-bold mb-4">{{ 'orders.detail.shippingAddress' | trans }}</h2>
                <div class="text-sm text-gray-600">
                  <p>{{ o.direccionEnvio.calle }}</p>
                  <p>{{ o.direccionEnvio.ciudad }}, {{ o.direccionEnvio.provincia }} {{ o.direccionEnvio.codigoPostal }}</p>
                  <p>{{ o.direccionEnvio.pais }}</p>
                </div>
              </div>
            }

            <!-- Soporte -->
            <div class="bg-white rounded-lg shadow-md p-6">
              <h2 class="text-xl font-bold mb-4">{{ 'orders.detail.needHelp' | trans }}</h2>
              <div class="space-y-3">
                <a href="https://wa.me/5350000000?text=Hola%2C%20tengo%20una%20consulta%20sobre%20la%20orden%20%23{{ o.id }}"
                  target="_blank" rel="noopener noreferrer"
                  class="flex items-center gap-3 p-3 bg-green-50 hover:bg-green-100 rounded-lg no-underline text-green-800 transition-colors">
                  <span class="text-xl">💬</span>
                  <div>
                    <p class="font-medium text-sm">WhatsApp</p>
                    <p class="text-xs text-green-600">{{ 'orders.detail.chatSupport' | trans }}</p>
                  </div>
                </a>
                <a href="mailto:soporte@specit.cu?subject=Consulta%20Orden%20%23{{ o.id }}"
                  class="flex items-center gap-3 p-3 bg-blue-50 hover:bg-blue-100 rounded-lg no-underline text-blue-800 transition-colors">
                  <span class="text-xl">📧</span>
                  <div>
                    <p class="font-medium text-sm">Email</p>
                    <p class="text-xs text-blue-600">soporte@specit.cu</p>
                  </div>
                </a>
              </div>
            </div>
          </div>
        </div>

        <!-- Modal de cancelación -->
        @if (mostrarModalCancelacion()) {
          <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label="Confirmar cancelación de orden" (keydown.escape)="mostrarModalCancelacion.set(false)">
            <div class="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
              <h3 class="text-xl font-bold mb-2">{{ 'orders.detail.cancelConfirmTitle' | trans:{id: o.id} }}</h3>
              <p class="text-gray-600 mb-6">
                {{ 'orders.detail.cancelConfirmMessage' | trans }}
              </p>
              <div class="flex gap-3 justify-end">
                <button (click)="mostrarModalCancelacion.set(false)"
                  class="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium py-2 px-4 rounded-lg cursor-pointer border-none">
                  {{ 'orders.detail.noKeep' | trans }}
                </button>
                <button (click)="cancelarOrden(o.id)"
                  class="bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-lg cursor-pointer border-none">
                  {{ 'orders.detail.yesCancel' | trans }}
                </button>
              </div>
            </div>
          </div>
        }

        <!-- Modal de duplicado: sólo cuando el carrito ya tiene artículos -->
        @if (mostrarModalDuplicar()) {
          <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label="Confirmar duplicado de orden" (keydown.escape)="mostrarModalDuplicar.set(false)">
            <div class="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
              <h3 class="text-xl font-bold mb-2">{{ 'orders.detail.duplicateConfirmTitle' | trans:{id: o.id} }}</h3>
              <p class="text-gray-600 mb-6">
                {{ 'orders.detail.duplicateConfirmMessage' | trans }}
              </p>
              <div class="flex gap-3 justify-end">
                <button (click)="mostrarModalDuplicar.set(false)"
                  class="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium py-2 px-4 rounded-lg cursor-pointer border-none">
                  {{ 'orders.detail.duplicateBack' | trans }}
                </button>
                <button (click)="duplicar()"
                  class="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded-lg cursor-pointer border-none">
                  {{ 'orders.detail.duplicateConfirm' | trans }}
                </button>
              </div>
            </div>
          </div>
        }

      } @else {
        <div class="text-center py-12">
          <p class="text-gray-500 text-lg">{{ 'orders.detail.orderNotFound' | trans }}</p>
          <a routerLink="/orders" class="text-blue-600 hover:underline mt-2 inline-block no-underline">{{ 'orders.detail.backToOrdersLink' | trans }}</a>
        </div>
      }
    </div>
  `,
})
export class OrderDetailComponent {
  private readonly orderService = inject(OrderService);
  private readonly cartService = inject(CartService);
  private readonly router = inject(Router);
  private readonly toastr = inject(ToastrService);
  private readonly route = inject(ActivatedRoute);
  readonly t = inject(TranslationService);
  readonly isBrowser = inject(PLATFORM_ID) && typeof window !== 'undefined' && window.document ? true : false;

  readonly cargando = signal(false);
  readonly orden = signal<IOrden | null>(null);
  readonly documentos = signal<IOrdenDocumento[]>([]);
  readonly mostrarModalCancelacion = signal(false);
  readonly mostrarModalDuplicar = signal(false);
  readonly estadoEnEspanol = estadoEnEspanol;
  readonly colorBadge = colorBadge;
  readonly timelineSteps = TIMELINE_STEPS;

  constructor() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) {
      this.cargarOrden(id);
    }
  }

  private async cargarOrden(id: number): Promise<void> {
    this.cargando.set(true);
    try {
      const [orden, documentos] = await Promise.all([
        this.orderService.obtenerOrden(id),
        this.orderService.listarDocumentos(id),
      ]);
      if (orden) {
        this.orden.set(orden);
      }
      this.documentos.set(documentos);
    } catch {
      this.toastr.error(this.t.translate('orders.detail.loadError'));
    } finally {
      this.cargando.set(false);
    }
  }

  etiquetaTipoDocumento(tipo: string): string {
    return this.t.translate('orders.detail.documentType.' + tipo);
  }

  formatearTamanio(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  urlDescarga(doc: IOrdenDocumento): string {
    return this.orderService.urlDescargaDocumento(doc.orderId, doc.id);
  }

  subtotal(orden: IOrden): number {
    return orden.items?.reduce((acc: number, i: IItemOrden) => acc + i.price * i.quantity, 0) ?? 0;
  }

  /**
   * true cuando la orden tiene un envío registrado que no está incluido en el
   * total guardado (órdenes creadas antes de que `total` sumara el envío).
   * Permite mostrar una nota en el resumen en lugar de números que no cuadran.
   */
  descuadreEnvio(orden: IOrden): boolean {
    if ((orden.shippingCost ?? 0) <= 0) return false;
    const esperado = this.subtotal(orden) - (orden.discountAmount ?? 0) + (orden.shippingCost ?? 0);
    return Math.abs(orden.total - esperado) > 0.01;
  }

  esStepCompletado(estado: EstadoOrden, stepKey: string): boolean {
    const idx = indiceTimeline(estado);
    if (idx === -1) return false;
    const stepIdx = TIMELINE_STEPS.findIndex(s => s.key === stepKey);
    return stepIdx < idx;
  }

  esStepActual(estado: EstadoOrden, stepKey: string): boolean {
    const idx = indiceTimeline(estado);
    if (idx === -1) return false;
    return TIMELINE_STEPS[idx]?.key === stepKey;
  }

  porcentajeTimeline(estado: EstadoOrden): number {
    const idx = indiceTimeline(estado);
    if (idx === -1) return 0;
    const total = TIMELINE_STEPS.length - 1;
    return total > 0 ? (idx / total) * 100 : 0;
  }

  puedeCancelar(estado: EstadoOrden): boolean {
    return estado === 'draft' || estado === 'confirmed';
  }

  solicitarCancelacion(): void {
    this.mostrarModalCancelacion.set(true);
  }

  async cancelarOrden(id: number): Promise<void> {
    this.mostrarModalCancelacion.set(false);
    try {
      await this.orderService.cancelarOrden(id);
      this.toastr.exito(this.t.translate('orders.detail.cancelSuccess'));
      await this.cargarOrden(id);
    } catch {
      this.toastr.error(this.t.translate('orders.detail.cancelError'));
    }
  }

  reordenar(orden: IOrden): void {
    const nuevosItems = itemsOrdenACarrito(orden.items);
    let agregados = 0;
    for (const item of nuevosItems) {
      const yaEnCarrito = this.cartService.items().some(i => i.producto.id === item.producto.id);
      if (!yaEnCarrito) {
        this.cartService.agregar(item.producto, item.cantidad);
        agregados++;
      }
    }
    if (agregados > 0) {
      this.toastr.exito(this.t.translate('orders.addedToCart', { count: agregados, suffix: agregados > 1 ? 's' : '', suffix2: agregados > 1 ? 's' : '' }));
      this.router.navigate(['/cart']);
    } else {
      this.toastr.error(this.t.translate('orders.allItemsInCart'));
    }
  }

  /**
   * Duplica el pedido con todos sus datos (artículos, envío, método de pago y
   * notas) para pagarlo sin volver a escribirlo. El checkout reemplaza el
   * carrito, así que si ya tiene artículos se pide confirmación.
   */
  solicitarDuplicar(): void {
    if (this.cartService.items().length > 0) {
      this.mostrarModalDuplicar.set(true);
      return;
    }
    this.duplicar();
  }

  duplicar(): void {
    const orden = this.orden();
    if (!orden) return;
    this.mostrarModalDuplicar.set(false);
    this.router.navigate(['/checkout'], { queryParams: { duplicar: orden.id } });
  }

  imprimirRecibo(): void {
    if (!this.isBrowser) return;
    window.print();
  }

  async descargarPdf(id: number): Promise<void> {
    await this.orderService.descargarPdf(id);
  }
}
