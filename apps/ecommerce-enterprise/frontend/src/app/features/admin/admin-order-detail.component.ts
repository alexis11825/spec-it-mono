import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CurrencyDisplayPipe } from '../../shared/pipes/currency.pipe';
import { AdminProduct, AdminService, AdminOrder, AdminUser, AdminOrderPayment, AdminOrderStatusHistory, AdminPickupLocation, AdminOrderDocument, TipoDocumentoOrden, ComprobanteContable } from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';
import {
  ORDER_STATUS_COLORS,
  ORDER_STATUS_KEYS,
  estadoEsTerminal,
  puedeReactivar as puedeReactivarEstado,
  transicionesPermitidas,
} from './order-status.util';

@Component({
  selector: 'app-admin-order-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TransPipe, RouterLink, CurrencyDisplayPipe],
  template: `
    <div class="space-y-6">
      <div class="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">{{ 'admin.order.title' | trans: { id: orden()?.id ?? '' } }}</h1>
          <p class="text-gray-500 text-sm">{{ 'admin.details.placedOn' | trans: { date: formatDate(orden()?.createdAt) } }}</p>
        </div>
        <button routerLink="/admin/orders" class="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition">{{ 'admin.order.back' | trans }}</button>
      </div>

      @if (!orden()) {
        <div class="flex items-center justify-center py-20">
          <div class="text-center">
            <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p class="text-gray-500 text-sm">{{ 'admin.order.loading' | trans }}</p>
          </div>
        </div>
      } @else {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">

          <!-- Cliente y pago -->
          <div class="lg:col-span-1 space-y-6">
            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.customer' | trans }}</h3>
              <p class="text-gray-800 font-medium">{{ nombreCliente() }}</p>
              @if (emailCliente(); as email) {
                <p class="text-gray-500 text-xs mt-1">{{ email }}</p>
              }
              <p class="text-gray-400 text-xs mt-1">{{ 'admin.order.userId' | trans }}: {{ orden()!.userId }}</p>
            </div>

            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.paymentMethod' | trans }}</h3>
              <p class="text-gray-700 text-sm">{{ orden()!.metodoPago || ('admin.order.notSpecified' | trans) }}</p>
            </div>
          </div>

          <!-- Resumen -->
          <div class="lg:col-span-1 space-y-6">
            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.summary' | trans }}</h3>
              <table class="w-full text-sm text-left">
                <tr class="border-b border-gray-50">
                  <td class="py-2 text-gray-500">{{ 'admin.order.subtotal' | trans }}</td>
                  <td class="py-2 text-right font-medium text-gray-800">{{ orden()!.subtotal | currencyDisplay }}</td>
                </tr>
                @if (orden()!.discountAmount > 0) {
                  <tr class="border-b border-gray-50">
                    <td class="py-2 text-gray-500">{{ 'admin.order.discount' | trans }}</td>
                    <td class="py-2 text-right font-medium text-red-600">- {{ orden()!.discountAmount | currencyDisplay }}</td>
                  </tr>
                }
                <tr class="border-b border-gray-50">
                  <td class="py-2 text-gray-500">{{ 'admin.order.tax' | trans }}</td>
                  <td class="py-2 text-right font-medium text-gray-800">$0.00</td>
                </tr>
                <tr class="border-t-2 border-gray-200">
                  <td class="py-2 text-gray-800 font-bold">{{ 'admin.order.total' | trans }}</td>
                  <td class="py-2 text-right font-bold text-emerald-700 text-lg">{{ orden()!.total | currencyDisplay }}</td>
                </tr>
              </table>
            </div>

            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.coupons' | trans }}</h3>
              <p class="text-gray-600 text-sm">{{ orden()!.couponCode || ('admin.order.noCoupon' | trans) }}</p>
            </div>
          </div>

          <!-- Estado y acciones -->
          <div class="lg:col-span-1 space-y-6">
            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.statusLabel' | trans }}</h3>
              <span class="inline-block px-3 py-1 text-xs font-semibold rounded-full {{ statusColor(orden()!.status) }}">
                {{ statusKey(orden()!.status) | trans }}
              </span>
            </div>

            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.changeStatus' | trans }}</h3>
              @if (estadoTerminal()) {
                <p class="text-xs text-gray-500">{{ 'admin.order.terminalStatus' | trans }}</p>
              } @else if (transicionesDisponibles().length === 0) {
                @if (puedeEnviar()) {
                  <p class="text-xs text-blue-600">{{ 'admin.order.shipViaLogistics' | trans }}</p>
                } @else {
                  <p class="text-xs text-gray-500">{{ 'admin.order.noTransitions' | trans }}</p>
                }
              } @else {
                <select
                  [value]="orden()!.status"
                  (change)="onEstadoSeleccionado($any($event.target).value)"
                  class="border rounded px-2 py-1 text-sm w-full disabled:opacity-50"
                  [disabled]="guardando()">
                  <option [value]="orden()!.status">{{ statusKey(orden()!.status) | trans }}</option>
                  @for (e of transicionesDisponibles(); track e) {
                    <option [value]="e">{{ statusKey(e) | trans }}</option>
                  }
                </select>
                <p class="text-xs text-gray-500 mt-2">{{ 'admin.order.allowedTransitions' | trans }}: {{ transicionesTexto() }}</p>
                @if (puedeEnviar()) {
                  <p class="text-xs text-blue-600 mt-1">{{ 'admin.order.shipViaLogistics' | trans }}</p>
                }
              }
            </div>

            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.actions' | trans }}</h3>
              <div class="space-y-2">
                <button
                  (click)="descargarRecibo()"
                  class="w-full px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm hover:bg-gray-300 transition disabled:opacity-50"
                  [disabled]="descargando()">
                  {{ (descargando() ? 'admin.order.downloading' : 'admin.order.printReceipt') | trans }}
                </button>
                @if (puedeCancelar()) {
                  <button
                    (click)="cancelar()"
                    class="w-full px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 transition disabled:opacity-50"
                    [disabled]="cancelando()">
                    {{ (cancelando() ? 'admin.order.cancelling' : 'admin.order.cancelOrder') | trans }}
                  </button>
                }
                @if (puedeReactivar()) {
                  <button
                    (click)="abrirConfirmacionReactivacion()"
                    class="w-full px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm hover:bg-emerald-700 transition disabled:opacity-50"
                    [disabled]="reactivando()">
                    {{ (reactivando() ? 'admin.order.reactivating' : 'admin.order.reactivate') | trans }}
                  </button>
                }
              </div>
            </div>

            <!-- Logística / envío -->
            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.logistics' | trans }}</h3>

              @if (puedeEnviar()) {
                <div class="space-y-2">
                  <input
                    [value]="tracking()"
                    (input)="tracking.set($any($event.target).value)"
                    [placeholder]="'admin.order.trackingPlaceholder' | trans"
                    class="border rounded px-2 py-1 text-sm w-full" />
                  <input
                    [value]="mensajeria()"
                    (input)="mensajeria.set($any($event.target).value)"
                    [placeholder]="'admin.order.carrier' | trans"
                    class="border rounded px-2 py-1 text-sm w-full" />
                  <input
                    [value]="trackingUrl()"
                    (input)="trackingUrl.set($any($event.target).value)"
                    [placeholder]="'admin.order.trackingUrlPlaceholder' | trans"
                    class="border rounded px-2 py-1 text-sm w-full" />
                  <input
                    type="number" min="0" step="0.01"
                    [value]="costoEnvio()"
                    (input)="costoEnvio.set($any($event.target).value)"
                    [placeholder]="'admin.order.shippingCost' | trans"
                    class="border rounded px-2 py-1 text-sm w-full" />
                  <button
                    (click)="enviar()"
                    [disabled]="enviando()"
                    class="w-full px-4 py-2 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700 transition disabled:opacity-50">
                    {{ (enviando() ? 'admin.order.shipping' : 'admin.order.markShipped') | trans }}
                  </button>
                </div>
              } @else {
                @if (tieneLogistica()) {
                  <div class="space-y-1 text-sm">
                    @if (orden()!.trackingNumber) {
                      <p class="text-gray-700"><strong>{{ 'admin.order.tracking' | trans }}:</strong> {{ orden()!.trackingNumber }}</p>
                    }
                    @if (orden()!.carrier) {
                      <p class="text-gray-700"><strong>{{ 'admin.order.carrier' | trans }}:</strong> {{ orden()!.carrier }}</p>
                    }
                    @if (orden()!.trackingUrl) {
                      <p class="text-gray-700"><strong>{{ 'admin.order.trackingUrl' | trans }}:</strong>
                        <a [href]="orden()!.trackingUrl!" target="_blank" rel="noopener noreferrer"
                           class="text-blue-600 hover:underline break-all">{{ orden()!.trackingUrl }}</a>
                      </p>
                    }
                    @if (this.orden()?.shippingCost && this.orden()!.shippingCost! > 0) {
                      <p class="text-gray-700"><strong>{{ 'admin.order.shippingCost' | trans }}:</strong> {{ this.orden()!.shippingCost | currencyDisplay }}</p>
                    }
                    @if (orden()!.shippedAt) {
                      <p class="text-gray-500 text-xs">{{ 'admin.order.shippedAt' | trans: { date: this.formatDate(orden()!.shippedAt ?? undefined) } }}</p>
                    }
                    @if (orden()!.deliveredAt) {
                      <p class="text-gray-500 text-xs">{{ 'admin.order.deliveredAt' | trans: { date: this.formatDate(orden()!.deliveredAt ?? undefined) } }}</p>
                    }
                  </div>
                } @else {
                  <p class="text-xs text-gray-500">{{ 'admin.order.noLogistics' | trans }}</p>
                }
              }

              @if (puedeEntregar()) {
                <button
                  (click)="entregar()"
                  [disabled]="entregando()"
                  class="mt-3 w-full px-4 py-2 bg-teal-600 text-white rounded-lg text-sm hover:bg-teal-700 transition disabled:opacity-50">
                  {{ (entregando() ? 'admin.order.delivering' : 'admin.order.markDelivered') | trans }}
                </button>
              }
            </div>

            <!-- Documentos (papeles) -->
            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.documents' | trans }}</h3>

              <div class="space-y-2">
                <select
                  [value]="tipoDocumento()"
                  (change)="tipoDocumento.set($any($event.target).value)"
                  class="border rounded px-2 py-1 text-sm w-full">
                  @for (tipo of tiposDocumento; track tipo.value) {
                    <option [value]="tipo.value">{{ tipo.labelKey | trans }}</option>
                  }
                </select>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  (change)="onArchivoSeleccionado($event)"
                  class="block w-full text-sm text-gray-600 file:mr-3 file:px-3 file:py-1.5 file:rounded file:border-0 file:bg-blue-50 file:text-blue-700" />
                <button
                  (click)="subirDocumento()"
                  [disabled]="subiendoDocumento() || !archivoSeleccionado()"
                  class="w-full px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition disabled:opacity-50">
                  {{ (subiendoDocumento() ? 'admin.order.uploading' : 'admin.order.uploadDocument') | trans }}
                </button>
                <button
                  (click)="generarDocumento()"
                  [disabled]="generandoDocumento() || tipoDocumento() === 'otro'"
                  class="w-full px-4 py-2 bg-white text-blue-700 border border-blue-300 rounded-lg text-sm hover:bg-blue-50 transition disabled:opacity-50">
                  {{ (generandoDocumento() ? 'admin.order.generating' : 'admin.order.generateDocument') | trans }}
                </button>
                <p class="text-xs text-gray-500">{{ 'admin.order.generateHint' | trans }}</p>
              </div>

              @if (documentos().length) {
                <ul class="mt-4 divide-y divide-gray-100 text-sm">
                  @for (doc of documentos(); track doc.id) {
                    <li class="py-2 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-medium text-gray-800 truncate">{{ doc.nombre }}</p>
                        <p class="text-xs text-gray-500">
                          {{ etiquetaTipoDocumento(doc.tipo) }} · {{ formatearTamanio(doc.tamanio) }} ·
                          {{ formatDate(doc.creadoEn) }}
                        </p>
                      </div>
                      <div class="flex items-center gap-2 flex-shrink-0">
                        <a [href]="urlDescarga(doc)" target="_blank" rel="noopener noreferrer"
                           class="text-blue-600 hover:underline text-xs">{{ 'admin.order.download' | trans }}</a>
                        <button
                          (click)="eliminarDocumento(doc)"
                          [disabled]="eliminandoDocumento() === doc.id"
                          class="text-red-600 hover:underline text-xs bg-transparent border-none cursor-pointer p-0 disabled:opacity-50">{{ 'admin.order.delete' | trans }}</button>
                      </div>
                    </li>
                  }
                </ul>
              } @else {
                <p class="mt-4 text-xs text-gray-500">{{ 'admin.order.noDocuments' | trans }}</p>
              }
            </div>

            <!-- Comprobantes contables (Odoo) -->
            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.accounting' | trans }}</h3>

              @if (comprobantes().length) {
                <ul class="divide-y divide-gray-100 text-sm">
                  @for (c of comprobantes(); track c.id) {
                    <li class="py-2">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-medium text-gray-800">{{ ('admin.contabilidad.tipo.' + c.tipo) | trans }}</span>
                        <span class="text-xs font-medium px-2 py-0.5 rounded-full" [class]="estadoContableClase(c.estado)">
                          {{ ('admin.contabilidad.estado.' + c.estado) | trans }}
                        </span>
                      </div>
                      <p class="text-xs text-gray-500">
                        {{ c.monto | currencyDisplay }} {{ c.moneda }}
                        @if (c.odooRef) { · {{ c.odooRef }} }
                        @if (c.intentos) { · {{ 'admin.order.accountingAttempts' | trans: { count: c.intentos } }} }
                      </p>
                      @if (c.ultimoError) {
                        <p class="text-xs text-red-600 break-words">{{ c.ultimoError }}</p>
                      }
                      @if (c.estado !== 'sincronizado') {
                        <button
                          (click)="reintentarComprobante(c)"
                          [disabled]="reintentandoComprobante() === c.id"
                          class="mt-1 text-xs px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition disabled:opacity-50">
                          {{ (reintentandoComprobante() === c.id ? 'admin.contabilidad.retrying' : 'admin.contabilidad.retry') | trans }}
                        </button>
                      }
                    </li>
                  }
                </ul>
              } @else {
                <p class="text-xs text-gray-500">{{ 'admin.order.noAccounting' | trans }}</p>
              }
            </div>

            <!-- Devolución / Reembolso -->
            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.refund' | trans }}</h3>

              @if (pago()?.status === 'refunded') {
                <p class="text-xs text-orange-700 bg-orange-50 border border-orange-200 rounded-lg px-3 py-2">{{ 'admin.order.refundAlreadyDone' | trans }}</p>
              } @else if (pago()?.status === 'completed') {
                @if (!reembolsoNoDisponible()) {
                  <button
                    (click)="pedirReembolso()"
                    class="w-full px-4 py-2 bg-orange-600 text-white rounded-lg text-sm hover:bg-orange-700 transition">
                    {{ 'admin.order.refundButton' | trans }}
                  </button>
                } @else {
                  <p class="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    {{ 'admin.order.refundUnsupportedMethod' | trans: { method: pago()!.method ?? '' } }}
                  </p>
                }
                <button
                  (click)="abrirReembolsoManual()"
                  class="mt-3 w-full px-4 py-2 bg-white text-orange-700 border border-orange-300 rounded-lg text-sm hover:bg-orange-50 transition">
                  {{ 'admin.order.refundManualButton' | trans }}
                </button>
              } @else if (pago()) {
                <p class="text-xs text-gray-500">{{ 'admin.order.refundNotCompleted' | trans: { status: pago()!.status } }}</p>
              } @else {
                <p class="text-xs text-gray-500">{{ 'admin.order.refundNoPayment' | trans }}</p>
              }
            </div>
          </div>

        </div>

        <!-- Artículos -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.items' | trans }}</h3>
          <div class="overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead class="bg-gray-50">
                <tr>
                  <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.order.product' | trans }}</th>
                  <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.order.quantity' | trans }}</th>
                  <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.order.unitPrice' | trans }}</th>
                  <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.order.subtotal' | trans }}</th>
                </tr>
              </thead>
              <tbody>
                @for (item of items(); track item.id) {
                  <tr class="border-b border-gray-50 hover:bg-gray-50">
                    <td class="px-4 py-2 text-gray-800">{{ item.nombre }}</td>
                    <td class="px-4 py-2 text-right text-gray-600 font-medium">{{ item.quantity }}</td>
                    <td class="px-4 py-2 text-right text-gray-600">{{ item.price | currencyDisplay }}</td>
                    <td class="px-4 py-2 text-right font-medium text-gray-800">{{ item.price * item.quantity | currencyDisplay }}</td>
                  </tr>
                } @empty {
                  <tr>
                    <td class="px-4 py-2 text-center text-gray-400" colspan="4">{{ 'admin.order.noItems' | trans }}</td>
                  </tr>
                }
              </tbody>
              <tfoot>
                <tr class="border-t border-gray-200">
                  <td class="px-4 py-3 text-right font-bold text-gray-800" colspan="3">{{ 'admin.order.total' | trans }}</td>
                  <td class="px-4 py-3 text-right font-bold text-emerald-700">{{ orden()!.total | currencyDisplay }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <!-- Historial de estados -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.statusHistory' | trans }}</h3>
          @if (historial().length === 0) {
            <p class="text-xs text-gray-500">{{ 'admin.order.noStatusHistory' | trans }}</p>
          } @else {
            <ol class="relative border-l border-gray-200 ml-2 space-y-4">
              @for (h of historial(); track h.id) {
                <li class="ml-4">
                  <span class="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full {{ statusColor(h.toStatus) }}">
                      {{ statusKey(h.toStatus) | trans }}
                    </span>
                    <span class="text-xs text-gray-400">
                      {{ 'admin.order.fromStatus' | trans }} {{ statusKey(h.fromStatus) | trans }}
                    </span>
                  </div>
                  <p class="text-xs text-gray-500 mt-1">{{ formatDate(h.timestamp) }}</p>
                  <p class="text-xs text-gray-500">{{ responsableNombre(h) }}</p>
                </li>
              }
            </ol>
          }
        </div>

        <!-- Dirección y notas -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.shippingAddress' | trans }}</h3>

            @if (esRecogida()) {
              <div class="space-y-1 text-gray-700 text-sm">
                <span class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full bg-purple-100 text-purple-700 mb-2">{{ 'admin.order.pickupMode' | trans }}</span>
                @if (puntoRecogida(); as punto) {
                  <p class="font-medium">{{ punto.nombre }}</p>
                  <p>{{ punto.direccion }}</p>
                  <p>{{ punto.municipio }}, {{ punto.provincia }}</p>
                  @if (punto.horario) {
                    <p class="text-gray-500 text-xs">{{ 'admin.order.pickupHours' | trans }}: {{ punto.horario }}</p>
                  }
                  @if (punto.telefono) {
                    <p class="text-gray-500 text-xs">{{ 'admin.order.phone' | trans }}: {{ punto.telefono }}</p>
                  }
                } @else {
                  <p class="text-gray-500">{{ 'admin.order.pickupUnknown' | trans }}</p>
                }
                <hr class="border-gray-100 my-2" />
                <p class="font-medium">{{ direccionEnvio?.nombre || nombreCliente() }}</p>
                @if (direccionEnvio?.carnetIdentidad) {
                  <p class="text-gray-500 text-xs">{{ 'admin.order.idCard' | trans }}: {{ direccionEnvio!.carnetIdentidad }}</p>
                }
                <p>{{ direccionEnvio?.telefono || ('admin.order.noPhone' | trans) }}</p>
              </div>
            } @else {
              <div class="space-y-1 text-gray-700 text-sm">
                @if (direccionEnvio) {
                  <p class="font-medium">{{ direccionEnvio!.nombre || nombreCliente() }}</p>
                  <p>{{ direccionEnvio!.calle || '—' }}{{ direccionEnvio!.numero ? ' ' + direccionEnvio!.numero : '' }}</p>
                  @if (direccionEnvio!.entreCalles) {
                    <p class="text-gray-500 text-xs">{{ 'admin.order.betweenStreets' | trans }}: {{ direccionEnvio!.entreCalles }}</p>
                  }
                  <p>{{ formatCiudadProvincia(direccionEnvio) }}</p>
                  @if (direccionEnvio!.codigoPostal) {
                    <p class="text-gray-500 text-xs">{{ 'admin.order.postalCode' | trans }}: {{ direccionEnvio!.codigoPostal }}</p>
                  }
                  @if (direccionEnvio!.pais) {
                    <p>{{ direccionEnvio!.pais }}</p>
                  }
                  <p>{{ direccionEnvio!.telefono || ('admin.order.noPhone' | trans) }}</p>
                } @else {
                  <p class="font-medium">{{ nombreCliente() }}</p>
                  <p class="text-gray-400">{{ 'admin.order.noAddress' | trans }}</p>
                }
              </div>
            }
          </div>
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.order.deliveryNotes' | trans }}</h3>
            <p class="text-gray-600 text-sm">{{ notasEntrega || ('admin.order.noNotes' | trans) }}</p>
          </div>
        </div>
      }

      @if (error()) {
        <div class="bg-red-50 border border-red-200 rounded-lg p-4">
          <p class="text-red-700 text-sm">{{ error() }}</p>
        </div>
      }

      @if (confirmarCancelacion()) {
        <div
          class="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
          (click)="$event.target === $event.currentTarget && cerrarConfirmacion()"
          (keydown.escape)="cerrarConfirmacion()"
          tabindex="0"
          role="dialog"
          aria-modal="true">
          <div class="bg-white rounded-lg shadow-xl p-6 w-full max-w-md space-y-4">
            <h3 class="text-lg font-bold text-gray-800">{{ 'admin.order.cancelConfirmTitle' | trans: { id: orden()?.id ?? '' } }}</h3>
            <p class="text-sm text-gray-600">{{ 'admin.order.cancelConfirmMessage' | trans }}</p>
            <div class="flex justify-end gap-3 pt-2">
              <button (click)="cerrarConfirmacion()" class="px-4 py-2 text-sm text-gray-600 border rounded hover:bg-gray-50">{{ 'admin.order.keepOrder' | trans }}</button>
              <button (click)="confirmarCancelacionOrden()" class="px-4 py-2 text-sm bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50" [disabled]="cancelando()">
                {{ (cancelando() ? 'admin.order.cancelling' : 'admin.order.confirmCancel') | trans }}
              </button>
            </div>
          </div>
        </div>
      }

      @if (confirmarReactivacion()) {
        <div
          class="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
          (click)="$event.target === $event.currentTarget && cerrarConfirmacionReactivacion()"
          (keydown.escape)="cerrarConfirmacionReactivacion()"
          tabindex="0"
          role="dialog"
          aria-modal="true">
          <div class="bg-white rounded-lg shadow-xl p-6 w-full max-w-md space-y-4">
            <h3 class="text-lg font-bold text-gray-800">{{ 'admin.order.reactivateConfirmTitle' | trans: { id: orden()?.id ?? '' } }}</h3>
            @if (!mostrarOverride()) {
              <p class="text-sm text-gray-600">{{ 'admin.order.reactivateConfirmMessage' | trans }}</p>
            } @else {
              <p class="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">{{ 'admin.order.overrideWarning' | trans }}</p>
              <p class="text-xs text-gray-600">{{ overrideError() }}</p>
              <label for="override-motivo" class="block text-xs font-medium text-gray-600">{{ 'admin.order.overrideReason' | trans }}</label>
              <textarea
                id="override-motivo"
                [value]="motivoOverride()"
                (input)="motivoOverride.set($any($event.target).value)"
                rows="3"
                class="w-full border rounded px-2 py-1 text-sm"
                [placeholder]="'admin.order.overrideReasonPlaceholder' | trans"></textarea>
            }
            <div class="flex justify-end gap-3 pt-2">
              <button (click)="cerrarConfirmacionReactivacion()" class="px-4 py-2 text-sm text-gray-600 border rounded hover:bg-gray-50">{{ 'admin.order.keepOrder' | trans }}</button>
              @if (!mostrarOverride()) {
                <button (click)="confirmarReactivacionOrden()" class="px-4 py-2 text-sm bg-emerald-600 text-white rounded hover:bg-emerald-700 disabled:opacity-50" [disabled]="reactivando()">
                  {{ (reactivando() ? 'admin.order.reactivating' : 'admin.order.reactivate') | trans }}
                </button>
              } @else {
                <button (click)="confirmarOverrideReactivacion()" class="px-4 py-2 text-sm bg-amber-600 text-white rounded hover:bg-amber-700 disabled:opacity-50" [disabled]="reactivando()">
                  {{ (reactivando() ? 'admin.order.reactivating' : 'admin.order.overrideConfirm') | trans }}
                </button>
              }
            </div>
          </div>
        </div>
      }

      @if (confirmarReembolso()) {
        <div
          class="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
          (click)="$event.target === $event.currentTarget && cerrarConfirmacionReembolso()"
          (keydown.escape)="cerrarConfirmacionReembolso()"
          tabindex="0"
          role="dialog"
          aria-modal="true">
          <div class="bg-white rounded-lg shadow-xl p-6 w-full max-w-md space-y-4">
            <h3 class="text-lg font-bold text-gray-800">{{ 'admin.order.refundConfirmTitle' | trans: { id: orden()?.id ?? '' } }}</h3>
            <p class="text-sm text-gray-600">{{ 'admin.order.refundConfirmMessage' | trans }}</p>
            @if (pago(); as p) {
              <dl class="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-sm text-gray-700 space-y-1">
                <div class="flex justify-between gap-3">
                  <dt class="text-gray-500">{{ 'admin.order.refundAmount' | trans }}</dt>
                  <dd class="font-semibold">{{ p.amount | currencyDisplay }}</dd>
                </div>
                <div class="flex justify-between gap-3">
                  <dt class="text-gray-500">{{ 'admin.order.paymentMethod' | trans }}</dt>
                  <dd>{{ p.method || '—' }}</dd>
                </div>
              </dl>
              <p class="text-xs text-gray-500">{{ 'admin.order.refundGatewayNote' | trans }}</p>
            }
            <div class="flex justify-end gap-3 pt-2">
              <button (click)="cerrarConfirmacionReembolso()" class="px-4 py-2 text-sm text-gray-600 border rounded hover:bg-gray-50">{{ 'admin.order.keepOrder' | trans }}</button>
              <button (click)="confirmarReembolsoPago()" class="px-4 py-2 text-sm bg-orange-600 text-white rounded hover:bg-orange-700 disabled:opacity-50" [disabled]="reembolsando()">
                {{ (reembolsando() ? 'admin.order.refunding' : 'admin.order.refundConfirm') | trans }}
              </button>
            </div>
          </div>
        </div>
      }

      @if (confirmarReembolsoManual()) {
        <div
          class="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
          (click)="$event.target === $event.currentTarget && cerrarReembolsoManual()"
          (keydown.escape)="cerrarReembolsoManual()"
          tabindex="0"
          role="dialog"
          aria-modal="true">
          <div class="bg-white rounded-lg shadow-xl p-6 w-full max-w-md space-y-4">
            <h3 class="text-lg font-bold text-gray-800">{{ 'admin.order.refundManualTitle' | trans: { id: orden()?.id ?? '' } }}</h3>
            <p class="text-sm text-gray-600">{{ 'admin.order.refundManualMessage' | trans }}</p>
            @if (pago(); as p) {
              <dl class="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-sm text-gray-700 space-y-1">
                <div class="flex justify-between gap-3">
                  <dt class="text-gray-500">{{ 'admin.order.refundAmount' | trans }}</dt>
                  <dd class="font-semibold">{{ p.amount | currencyDisplay }}</dd>
                </div>
                <div class="flex justify-between gap-3">
                  <dt class="text-gray-500">{{ 'admin.order.paymentMethod' | trans }}</dt>
                  <dd>{{ p.method || '—' }}</dd>
                </div>
              </dl>
            }
            <div>
              <label for="refund-manual-reference" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.order.refundManualReference' | trans }}</label>
              <input
                id="refund-manual-reference"
                type="text"
                [value]="referenciaManual()"
                (input)="referenciaManual.set($any($event.target).value)"
                [placeholder]="'admin.order.refundManualReferencePlaceholder' | trans"
                maxlength="200"
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500">
            </div>
            <div>
              <label for="refund-manual-reason" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.order.refundManualReason' | trans }}</label>
              <textarea
                id="refund-manual-reason"
                rows="2"
                [value]="motivoManual()"
                (input)="motivoManual.set($any($event.target).value)"
                [placeholder]="'admin.order.refundManualReasonPlaceholder' | trans"
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"></textarea>
            </div>
            <p class="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{{ 'admin.order.refundManualGatewayNote' | trans }}</p>
            <div class="flex justify-end gap-3 pt-2">
              <button (click)="cerrarReembolsoManual()" class="px-4 py-2 text-sm text-gray-600 border rounded hover:bg-gray-50">{{ 'admin.order.keepOrder' | trans }}</button>
              <button
                (click)="confirmarReembolsoManualPago()"
                class="px-4 py-2 text-sm bg-orange-600 text-white rounded hover:bg-orange-700 disabled:opacity-50"
                [disabled]="!referenciaManual().trim() || reembolsandoManual()">
                {{ (reembolsandoManual() ? 'admin.order.refunding' : 'admin.order.refundManualConfirm') | trans }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminOrderDetailComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly route = inject(ActivatedRoute);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  orden = signal<AdminOrder | null>(null);
  pago = signal<AdminOrderPayment | null>(null);
  historial = signal<AdminOrderStatusHistory[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);
  guardando = signal(false);
  descargando = signal(false);
  cancelando = signal(false);
  confirmarCancelacion = signal(false);
  enviando = signal(false);
  entregando = signal(false);
  reembolsando = signal(false);
  confirmarReembolso = signal(false);
  reembolsandoManual = signal(false);
  confirmarReembolsoManual = signal(false);
  referenciaManual = signal('');
  motivoManual = signal('');
  confirmarReactivacion = signal(false);
  reactivando = signal(false);
  mostrarOverride = signal(false);
  overrideError = signal('');
  motivoOverride = signal('');
  tracking = signal('');
  mensajeria = signal('');
  trackingUrl = signal('');
  costoEnvio = signal('');

  documentos = signal<AdminOrderDocument[]>([]);
  tipoDocumento = signal<TipoDocumentoOrden>('lista_empaque');
  archivoSeleccionado = signal<File | null>(null);
  subiendoDocumento = signal(false);
  generandoDocumento = signal(false);
  eliminandoDocumento = signal<string | null>(null);

  comprobantes = signal<ComprobanteContable[]>([]);
  reintentandoComprobante = signal<number | null>(null);

  /** Tipos de papel con su clave de traducción. */
  readonly tiposDocumento: { value: TipoDocumentoOrden; labelKey: string }[] = [
    { value: 'lista_empaque', labelKey: 'admin.order.documentType.lista_empaque' },
    { value: 'factura', labelKey: 'admin.order.documentType.factura' },
    { value: 'manifiesto', labelKey: 'admin.order.documentType.manifiesto' },
    { value: 'comprobante_entrega', labelKey: 'admin.order.documentType.comprobante_entrega' },
    { value: 'otro', labelKey: 'admin.order.documentType.otro' },
  ];

  clientes = signal<Map<number, AdminUser>>(new Map());
  productos = signal<Map<number, AdminProduct>>(new Map());
  puntosRecogida = signal<AdminPickupLocation[]>([]);

  direccionEnvio: {
    nombre?: string;
    calle?: string;
    numero?: string;
    entreCalles?: string;
    municipio?: string;
    ciudad?: string;
    provincia?: string;
    codigoPostal?: string;
    pais?: string;
    telefono?: string;
    carnetIdentidad?: string;
  } | null = null;
  notasEntrega = '';

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) {
      void this.cargarOrden(id);
    }
  }

  async cargarOrden(id: number): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [orden, productos, clientes, pago, historial, puntos, documentos, comprobantes] = await Promise.all([
        this.adminService.obtenerOrdenPorId(id),
        this.adminService.obtenerProductosMapa().catch(() => new Map<number, AdminProduct>()),
        this.adminService.obtenerUsuariosMapa().catch(() => new Map<number, AdminUser>()),
        this.adminService.obtenerPagoOrden(id).catch(() => null),
        this.adminService.obtenerHistorialOrden(id).catch(() => [] as AdminOrderStatusHistory[]),
        this.adminService.obtenerPuntosRecogidaTodos().catch(() => [] as AdminPickupLocation[]),
        this.adminService.listarDocumentosOrden(id).catch(() => [] as AdminOrderDocument[]),
        this.adminService.listarComprobantesOrden(id).catch(() => [] as ComprobanteContable[]),
      ]);
      this.orden.set(orden);
      this.productos.set(productos);
      this.clientes.set(clientes);
      this.pago.set(pago);
      this.historial.set(historial);
      this.puntosRecogida.set(puntos);
      this.documentos.set(documentos);
      this.comprobantes.set(comprobantes);
      this.hidratarEnvio(orden);
      // Los datos de logística ya guardados (tracking, mensajería, costo) se
      // muestran en el formulario para que el admin los vea y ajuste al enviar.
      this.tracking.set(orden.trackingNumber ?? '');
      this.mensajeria.set(orden.carrier ?? '');
      this.trackingUrl.set(orden.trackingUrl ?? '');
      this.costoEnvio.set(orden.shippingCost != null ? String(orden.shippingCost) : '');
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.order.loadError'));
    } finally {
      this.cargando.set(false);
    }
  }

  esRecogida(): boolean {
    return this.orden()?.tipoEnvio === 'recogida';
  }

  puntoRecogida(): AdminPickupLocation | undefined {
    const id = this.orden()?.puntoRecogidaId;
    if (!id) return undefined;
    return this.puntosRecogida().find(p => p.id === id);
  }

  nombreCliente(): string {
    const userId = this.orden()?.userId;
    if (!userId) return '—';
    return AdminService.nombreUsuario(this.clientes().get(userId), userId);
  }

  /** Helper para plantillas Angular (no se puede usar Array.prototype.filter). */
  formatCiudadProvincia(direccion: Record<string, unknown> | undefined): string {
    const parts = [direccion?.['municipio'], direccion?.['provincia']].filter(Boolean);
    return parts.length ? parts.join(', ') : '—';
  }

  emailCliente(): string | null {
    const userId = this.orden()?.userId;
    if (!userId) return null;
    return this.clientes().get(userId)?.email ?? null;
  }

  items(): { id: number; nombre: string; price: number; quantity: number }[] {
    const productos = this.productos();
    return this.orden()?.items?.map(item => ({
      id: item.id,
      nombre: item.nombre || productos.get(item.productId)?.nombre || `Producto #${item.productId}`,
      price: item.price,
      quantity: item.quantity,
    })) ?? [];
  }

  private hidratarEnvio(orden: AdminOrder): void {
    const raw = orden as unknown as Record<string, unknown>;
    const dir = (orden.direccionEnvio ?? raw['shippingAddress']) as Record<string, unknown> | undefined;
    if (dir && typeof dir === 'object') {
      const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
      // El checkout guarda la dirección con las claves de IDireccion
      // (nombreDestinatario, calle, numero, entreCalles, municipio, provincia…);
      // se conservan además los alias en inglés por órdenes antiguas.
      this.direccionEnvio = {
        nombre: str(dir['nombreDestinatario']) ?? str(dir['nombre']) ?? str(dir['recipientName']),
        calle: str(dir['calle']) ?? str(dir['street']),
        numero: str(dir['numero']) ?? str(dir['streetNumber']),
        entreCalles: str(dir['entreCalles']) ?? str(dir['betweenStreets']),
        municipio: str(dir['municipio']) ?? str(dir['municipality']),
        ciudad: str(dir['ciudad']) ?? str(dir['city']),
        provincia: str(dir['provincia']) ?? str(dir['province']),
        codigoPostal: str(dir['codigoPostal']) ?? str(dir['postalCode']),
        pais: str(dir['pais']) ?? str(dir['country']),
        telefono: str(dir['telefono']) ?? str(dir['phone']),
        carnetIdentidad: str(dir['carnetIdentidad']) ?? str(dir['identityCard']),
      };
    } else {
      this.direccionEnvio = null;
    }
    const notas = orden.notas ?? raw?.['notasEntrega'] ?? raw?.['deliveryNotes'];
    this.notasEntrega = typeof notas === 'string' ? notas.trim() : '';
  }

  // ── Transiciones de estado ─────────────────────────────────

  transicionesDisponibles(): string[] {
    const actual = this.orden()?.status;
    if (!actual) return [];
    // 'cancelled', 'refunded' y 'shipped' no se cambian a mano: la cancelación
    // y el reembolso tienen acciones propias, y 'shipped' exige el formulario
    // de Logística/Envío (genera guía y URL de rastreo).
    return transicionesPermitidas(actual).filter(
      e => e !== 'cancelled' && e !== 'refunded' && e !== 'shipped',
    );
  }

  estadoTerminal(): boolean {
    return estadoEsTerminal(this.orden()?.status ?? '');
  }

  puedeCancelar(): boolean {
    return transicionesPermitidas(this.orden()?.status ?? '').includes('cancelled');
  }

  transicionesTexto(): string {
    return this.transicionesDisponibles()
      .map(e => this.t.translate(this.statusKey(e)))
      .join(' · ');
  }

  onEstadoSeleccionado(nuevoEstado: string): void {
    const actual = this.orden()?.status;
    if (!actual || nuevoEstado === actual) return;
    if (!transicionesPermitidas(actual).includes(nuevoEstado)) {
      this.toastr.error(this.t.translate('admin.order.transitionInvalid'));
      return;
    }
    void this.cambiarEstado(this.orden()!.id, nuevoEstado);
  }

  async cambiarEstado(ordenId: number, nuevoEstado: string): Promise<void> {
    this.guardando.set(true);
    this.error.set(null);
    try {
      await this.adminService.actualizarEstadoOrden(ordenId, nuevoEstado);
      await this.cargarOrden(ordenId);
      this.toastr.exito(this.t.translate('admin.order.statusUpdated', {
        id: ordenId,
        status: this.t.translate(this.statusKey(nuevoEstado)),
      }));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.order.statusError'));
      this.toastr.error(e?.message || this.t.translate('admin.order.statusError'));
    } finally {
      this.guardando.set(false);
    }
  }

  // ── Recibo (el backend devuelve HTML, no PDF) ──────────────

  async descargarRecibo(): Promise<void> {
    this.descargando.set(true);
    try {
      const html = await this.adminService.descargarOrdenPdf(this.orden()!.id);
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `orden-${this.orden()!.id}-recibo.html`;
      a.click();
      URL.revokeObjectURL(url);
      this.toastr.exito(this.t.translate('admin.order.receiptDownloaded'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.order.receiptError'));
      this.toastr.error(e?.message || this.t.translate('admin.order.receiptError'));
    } finally {
      this.descargando.set(false);
    }
  }

  // ── Cancelación ────────────────────────────────────────────

  cancelar(): void {
    this.confirmarCancelacion.set(true);
  }

  cerrarConfirmacion(): void {
    this.confirmarCancelacion.set(false);
  }

  async confirmarCancelacionOrden(): Promise<void> {
    this.cancelando.set(true);
    this.error.set(null);
    try {
      await this.adminService.cancelarOrden(this.orden()!.id);
      this.confirmarCancelacion.set(false);
      await this.cargarOrden(this.orden()!.id);
      this.toastr.exito(this.t.translate('admin.order.cancelSuccess'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.order.cancelError'));
      this.toastr.error(e?.message || this.t.translate('admin.order.cancelError'));
    } finally {
      this.cancelando.set(false);
    }
  }

  // ── Reactivación (orden atascada con pago verificado en EnZona) ──

  puedeReactivar(): boolean {
    return puedeReactivarEstado(this.orden()?.status ?? '');
  }

  abrirConfirmacionReactivacion(): void {
    this.mostrarOverride.set(false);
    this.overrideError.set('');
    this.motivoOverride.set('');
    this.confirmarReactivacion.set(true);
  }

  cerrarConfirmacionReactivacion(): void {
    if (this.reactivando()) return;
    this.confirmarReactivacion.set(false);
    this.mostrarOverride.set(false);
    this.overrideError.set('');
  }

  /**
   * Reactiva una orden atascada. El backend verifica el pago en EnZona:
   * si está pagado cambia estados, completa el pago y re-deduce stock.
   * Si EnZona no confirma, se ofrece el override manual auditado.
   */
  async confirmarReactivacionOrden(): Promise<void> {
    if (this.reactivando()) return;
    this.reactivando.set(true);
    this.error.set(null);
    try {
      const ordenId = this.orden()!.id;
      const resultado = await this.adminService.reactivarOrden(ordenId);
      this.confirmarReactivacion.set(false);
      this.mostrarOverride.set(false);
      await this.cargarOrden(ordenId);
      this.toastr.exito(this.t.translate('admin.order.reactivateSuccess', {
        id: ordenId,
        status: this.t.translate(this.statusKey(resultado.status)),
      }));
    } catch (e: any) {
      if (e?.status === 409) {
        // EnZona no confirmó automáticamente: pedir el override explícito.
        this.overrideError.set(e?.error?.message || e?.message || '');
        this.mostrarOverride.set(true);
      } else {
        const mensaje = e?.error?.message || e?.message || this.t.translate('admin.order.reactivateError');
        this.error.set(mensaje);
        this.toastr.error(mensaje);
      }
    } finally {
      this.reactivando.set(false);
    }
  }

  /**
   * Override manual: el admin confirma que soporte de EnZona validó el pago
   * aunque la API no lo refleje. Queda auditado en el pago y el historial.
   */
  async confirmarOverrideReactivacion(): Promise<void> {
    if (this.reactivando()) return;
    this.reactivando.set(true);
    this.error.set(null);
    try {
      const ordenId = this.orden()!.id;
      const resultado = await this.adminService.reactivarOrden(ordenId, {
        force: true,
        reason: this.motivoOverride().trim() || undefined,
      });
      this.confirmarReactivacion.set(false);
      this.mostrarOverride.set(false);
      await this.cargarOrden(ordenId);
      this.toastr.exito(this.t.translate('admin.order.reactivateSuccessOverride', {
        id: ordenId,
        status: this.t.translate(this.statusKey(resultado.status)),
      }));
    } catch (e: any) {
      const mensaje = e?.error?.message || e?.message || this.t.translate('admin.order.reactivateError');
      this.error.set(mensaje);
      this.toastr.error(mensaje);
    } finally {
      this.reactivando.set(false);
    }
  }

  // ── Logística / envío ────────────────────────────────────

  puedeEnviar(): boolean {
    const s = this.orden()?.status;
    return s === 'paid' || s === 'confirmed';
  }

  puedeEntregar(): boolean {
    return this.orden()?.status === 'shipped';
  }

  tieneLogistica(): boolean {
    const o = this.orden();
    return Boolean(o && (o.trackingNumber || o.carrier || o.shippedAt || o.deliveredAt));
  }

  async enviar(): Promise<void> {
    this.enviando.set(true);
    this.error.set(null);
    try {
      const rawCosto = this.costoEnvio().trim();
      const costoNum = rawCosto === '' ? NaN : Number(rawCosto);
      const shippingCost = Number.isFinite(costoNum) && costoNum >= 0 ? costoNum : undefined;
      await this.adminService.enviarOrden(this.orden()!.id, {
        trackingNumber: this.tracking().trim() || undefined,
        carrier: this.mensajeria().trim() || undefined,
        trackingUrl: this.trackingUrl().trim() || undefined,
        shippingCost,
      });
      this.tracking.set('');
      this.mensajeria.set('');
      this.trackingUrl.set('');
      this.costoEnvio.set('');
      await this.cargarOrden(this.orden()!.id);
      this.toastr.exito(this.t.translate('admin.order.shipSuccess'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.order.shipError'));
      this.toastr.error(e?.message || this.t.translate('admin.order.shipError'));
    } finally {
      this.enviando.set(false);
    }
  }

  async entregar(): Promise<void> {
    this.entregando.set(true);
    this.error.set(null);
    try {
      await this.adminService.entregarOrden(this.orden()!.id);
      await this.cargarOrden(this.orden()!.id);
      this.toastr.exito(this.t.translate('admin.order.deliverSuccess'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.order.deliverError'));
      this.toastr.error(e?.message || this.t.translate('admin.order.deliverError'));
    } finally {
      this.entregando.set(false);
    }
  }

  // ── Documentos (papeles) ──────────────────────────────────

  etiquetaTipoDocumento(tipo: string): string {
    return this.t.translate('admin.order.documentType.' + tipo);
  }

  formatearTamanio(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  onArchivoSeleccionado(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.archivoSeleccionado.set(input.files?.[0] ?? null);
  }

  async subirDocumento(): Promise<void> {
    const archivo = this.archivoSeleccionado();
    if (!archivo || !this.orden()) return;
    if (archivo.size > 5 * 1024 * 1024) {
      this.toastr.error(this.t.translate('admin.order.documentTooLarge'));
      return;
    }
    this.subiendoDocumento.set(true);
    try {
      await this.adminService.subirDocumentoOrden(this.orden()!.id, this.tipoDocumento(), archivo);
      this.archivoSeleccionado.set(null);
      await this.cargarDocumentos(this.orden()!.id);
      this.toastr.exito(this.t.translate('admin.order.documentUploaded'));
    } catch (e: any) {
      this.toastr.error(
        e?.error?.message || e?.message || this.t.translate('admin.order.documentUploadError'),
      );
    } finally {
      this.subiendoDocumento.set(false);
    }
  }

  /** Genera el documento del tipo seleccionado con los datos de la orden. */
  async generarDocumento(): Promise<void> {
    const tipo = this.tipoDocumento();
    if (!this.orden() || tipo === 'otro') return;
    this.generandoDocumento.set(true);
    try {
      await this.adminService.generarDocumentoOrden(this.orden()!.id, tipo);
      await this.cargarDocumentos(this.orden()!.id);
      this.toastr.exito(this.t.translate('admin.order.documentGenerated'));
    } catch (e: any) {
      this.toastr.error(
        e?.error?.message || e?.message || this.t.translate('admin.order.documentGenerateError'),
      );
    } finally {
      this.generandoDocumento.set(false);
    }
  }

  async eliminarDocumento(doc: AdminOrderDocument): Promise<void> {
    if (!this.orden()) return;
    this.eliminandoDocumento.set(doc.id);
    try {
      await this.adminService.eliminarDocumentoOrden(this.orden()!.id, doc.id);
      await this.cargarDocumentos(this.orden()!.id);
      this.toastr.exito(this.t.translate('admin.order.documentDeleted'));
    } catch (e: any) {
      this.toastr.error(
        e?.error?.message || e?.message || this.t.translate('admin.order.documentDeleteError'),
      );
    } finally {
      this.eliminandoDocumento.set(null);
    }
  }

  async cargarDocumentos(ordenId: number): Promise<void> {
    try {
      this.documentos.set(await this.adminService.listarDocumentosOrden(ordenId));
    } catch {
      this.documentos.set([]);
    }
  }

  urlDescarga(doc: AdminOrderDocument): string {
    return this.adminService.urlDescargaDocumento(doc.orderId, doc.id);
  }

  // ── Comprobantes contables ──────────────────────────────────

  estadoContableClase(estado: ComprobanteContable['estado']): string {
    switch (estado) {
      case 'sincronizado': return 'bg-emerald-100 text-emerald-700';
      case 'pendiente': return 'bg-amber-100 text-amber-700';
      case 'error': return 'bg-orange-100 text-orange-700';
      default: return 'bg-red-100 text-red-700';
    }
  }

  async cargarComprobantes(ordenId: number): Promise<void> {
    try {
      this.comprobantes.set(await this.adminService.listarComprobantesOrden(ordenId));
    } catch {
      this.comprobantes.set([]);
    }
  }

  async reintentarComprobante(comprobante: ComprobanteContable): Promise<void> {
    this.reintentandoComprobante.set(comprobante.id);
    try {
      await this.adminService.reintentarComprobante(comprobante.orderId, comprobante.id);
      this.toastr.exito(this.t.translate('admin.order.accountingRetried'));
      await this.cargarComprobantes(comprobante.orderId);
    } catch (e: any) {
      this.toastr.error(e?.message || this.t.translate('admin.order.accountingRetryError'));
    } finally {
      this.reintentandoComprobante.set(null);
    }
  }

  // ── Devolución / Reembolso ──────────────────────────────────

  /**
   * El reembolso automático aplica a los pagos de EnZona (Wallet y QR).
   * Los pagos QR se reconcilian contra la Payment API para obtener su
   * transaction_uuid real. Transfermovil vive en otra pasarela, así que la UI
   * ofrece el registro manual en lugar del botón automático.
   */
  reembolsoNoDisponible(): boolean {
    const pago = this.pago();
    if (!pago || pago.status !== 'completed') return false;
    const metodo = (pago.method ?? '').toLowerCase();
    return !!metodo && !metodo.startsWith('enzona');
  }

  pedirReembolso(): void {
    this.confirmarReembolso.set(true);
  }

  cerrarConfirmacionReembolso(): void {
    this.confirmarReembolso.set(false);
  }

  abrirReembolsoManual(): void {
    this.referenciaManual.set('');
    this.motivoManual.set('');
    this.confirmarReembolsoManual.set(true);
  }

  cerrarReembolsoManual(): void {
    this.confirmarReembolsoManual.set(false);
  }

  async confirmarReembolsoManualPago(): Promise<void> {
    const pago = this.pago();
    if (!pago) {
      this.confirmarReembolsoManual.set(false);
      const mensaje = this.t.translate('admin.order.refundNoPayment');
      this.error.set(mensaje);
      this.toastr.error(mensaje);
      return;
    }
    const reference = this.referenciaManual().trim();
    if (!reference) {
      const mensaje = this.t.translate('admin.order.refundManualReferenceRequired');
      this.error.set(mensaje);
      this.toastr.error(mensaje);
      return;
    }
    this.reembolsandoManual.set(true);
    this.error.set(null);
    try {
      const resultado = await this.adminService.reembolsarPagoManual(
        pago.paymentId,
        reference,
        this.motivoManual().trim() || undefined,
      );
      if (!resultado?.refunded) {
        throw new Error(this.t.translate('admin.order.refundError'));
      }
      this.confirmarReembolsoManual.set(false);
      await this.cargarOrden(pago.orderId);
      this.toastr.exito(
        this.t.translate('admin.order.refundManualSuccessDetail', {
          amount: `${pago.amount} ${pago.currency}`,
          reference,
        }),
      );
    } catch (e: any) {
      const mensaje = e?.message || this.t.translate('admin.order.refundError');
      this.error.set(mensaje);
      this.toastr.error(mensaje);
    } finally {
      this.reembolsandoManual.set(false);
    }
  }

  async confirmarReembolsoPago(): Promise<void> {
    const pago = this.pago();
    if (!pago) {
      this.confirmarReembolso.set(false);
      const mensaje = this.t.translate('admin.order.refundNoPayment');
      this.error.set(mensaje);
      this.toastr.error(mensaje);
      return;
    }
    this.reembolsando.set(true);
    this.error.set(null);
    try {
      const resultado = await this.adminService.reembolsarPago(pago.paymentId);
      if (!resultado?.refunded) {
        throw new Error(this.t.translate('admin.order.refundError'));
      }
      this.confirmarReembolso.set(false);
      await this.cargarOrden(pago.orderId);
      this.toastr.exito(
        this.t.translate('admin.order.refundSuccessDetail', {
          amount: `${pago.amount} ${pago.currency}`,
        }),
      );
    } catch (e: any) {
      // Cerrar el modal en error: si se queda abierto, el mensaje del backend
      // queda oculto detrás del overlay y el administrador no ve qué pasó.
      this.confirmarReembolso.set(false);
      const mensaje = e?.message || this.t.translate('admin.order.refundError');
      this.error.set(mensaje);
      this.toastr.error(mensaje);
    } finally {
      this.reembolsando.set(false);
    }
  }

  statusColor(status: string): string {
    return ORDER_STATUS_COLORS[status] || 'bg-gray-100 text-gray-700';
  }

  statusKey(status: string): string {
    return ORDER_STATUS_KEYS[status] || status;
  }

  responsableNombre(h: AdminOrderStatusHistory): string {
    if (h.userName) return h.userName;
    if (h.userId) {
      return AdminService.nombreUsuario(this.clientes().get(h.userId), h.userId);
    }
    return this.t.translate('admin.order.systemActor');
  }

  formatDate(d: string | undefined): string {
    if (!d) return '—';
    try {
      return new Date(d).toLocaleDateString('es-CU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return d;
    }
  }
}