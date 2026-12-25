import { Component, ChangeDetectionStrategy, signal, inject, computed, effect, OnDestroy, OnInit } from '@angular/core';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CartService } from '../../core/services/cart.service';
import { OrderService } from '../../core/services/order.service';
import { PaymentService } from '../../core/services/payment.service';
import { ProductService } from '../../core/services/product.service';
import { ShippingService, LocalidadEnvio } from '../../core/services/shipping.service';
import { CupCurrencyPipe } from '../../shared/pipes/currency.pipe';
import { ToastrService } from '../../core/services/toastr.service';
import { QrCodeComponent } from '../../shared/components/qr-code/qr-code.component';
import { IDireccion, PROVINCIAS_CUBA, IItemCarrito, TipoEnvio, IPuntoRecogida, IProducto } from '../../core/interfaces';
import { SeoService } from '../../core/services/seo.service';
import { ExchangeRateService, CurrencyCode } from '../../core/services/exchange-rate.service';
import { CheckoutQrService } from './checkout-qr.service';
import { OdooHttpService } from '../../core/services/odoo-http.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { longitudMaxima, carnetIdentidadCubanoValidator, telefonoValidator } from './checkout.validators';
import { TransPipe, TranslationService } from '../../core/i18n';
import { limpiarClaveOrden } from '../../core/services/order-idempotency';

type PasoCheckout = 'envio' | 'pago' | 'confirmar';

interface DireccionGuardada {
  alias: string;
  direccion: IDireccion;
}

@Component({
  selector: 'app-checkout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ReactiveFormsModule, CupCurrencyPipe, QrCodeComponent, TransPipe],
  template: `
    <div class="space-y-6">
      <h1 class="text-3xl font-bold text-gray-800">{{ 'checkout.title' | trans }}</h1>

      @if (qrService.mostrandoQR() || qrService.qrCompletado()) {
        <!-- ═══ VISTA QR ═══ -->
        <div class="bg-white rounded-lg shadow-md p-8 text-center max-w-md mx-auto">
          @if (qrService.qrCompletado()) {
            <div class="space-y-4">
              <div class="text-5xl">✅</div>
              <h2 class="text-2xl font-bold text-green-600">{{ 'checkout.qrPaymentReceived' | trans }}</h2>
              <p class="text-gray-600">{{ 'checkout.qrRedirecting' | trans }}</p>
            </div>
          } @else if (qrService.qrExpirado()) {
            <div class="space-y-4">
              <div class="text-5xl">⏰</div>
              <h2 class="text-2xl font-bold text-red-600">{{ 'checkout.qrExpired' | trans }}</h2>
              <p class="text-gray-600">{{ 'checkout.qrExpiredMessage' | trans }}</p>
              <button
                (click)="regenerarQR()"
                class="bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-8 rounded-lg transition-colors cursor-pointer border-none"
              >
                {{ 'checkout.qrGenerateNew' | trans }}
              </button>
              <button
                (click)="cancelarQR()"
                class="text-gray-500 hover:text-gray-700 text-sm underline cursor-pointer bg-transparent border-none"
              >
                {{ 'checkout.qrCancelAndReturn' | trans }}
              </button>
            </div>
          } @else {
            <div class="space-y-6">
              <h2 class="text-2xl font-bold text-gray-800">
                {{ (qrService.qrEstatico() ? 'checkout.qrStaticTitle' : 'checkout.qrTitle') | trans }}
              </h2>
              <p class="text-gray-600">
                {{ (qrService.qrEstatico() ? 'checkout.qrStaticInstructions' : 'checkout.qrInstructions') | trans }}
              </p>
              <div class="flex justify-center">
                @if (qrService.qrImageUrl()) {
                  <img
                    [src]="qrService.qrImageUrl()!"
                    alt="QR estático EnZona"
                    class="w-64 h-64 object-contain rounded-lg border border-gray-200 bg-white p-2" />
                } @else {
                  <app-qr-code [data]="qrService.qrCodeData()!" [size]="256"></app-qr-code>
                }
              </div>
              @if (!qrService.qrEstatico()) {
                <div class="text-center">
                  <span class="inline-flex items-center gap-1 px-4 py-2 rounded-full text-sm font-medium"
                    [class.bg-red-50]="qrService.qrSegundosRestantes() < 120"
                    [class.text-red-700]="qrService.qrSegundosRestantes() < 120"
                    [class.bg-gray-50]="qrService.qrSegundosRestantes() >= 120"
                    [class.text-gray-700]="qrService.qrSegundosRestantes() >= 120"
                  >
                    ⏱ {{ 'checkout.qrTimeRemaining' | trans:{time: qrService.qrTimeLeft()} }}
                  </span>
                </div>
              }
              <div class="flex items-center justify-center gap-2 text-sm text-gray-500">
                <svg class="animate-spin h-4 w-4 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                {{ 'checkout.qrWaiting' | trans }}
              </div>
              <p class="text-xs text-gray-400">{{ 'checkout.qrAutoRefresh' | trans }}</p>
              <button
                (click)="cancelarQR()"
                class="text-gray-500 hover:text-gray-700 text-sm underline cursor-pointer bg-transparent border-none"
              >
                {{ 'checkout.qrCancelAndReturn' | trans }}
              </button>
            </div>
          }
        </div>
      } @else {
        <!-- ═══ WIZARD ═══ -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div class="lg:col-span-2 space-y-6">
            <!-- Progress bar -->
            <div class="flex items-center gap-2 mb-6">
              @for (paso of pasos; track paso.key) {
                <button
                  (click)="irAPaso(paso.key)"
                  [class.bg-blue-600]="pasoActual() === paso.key"
                  [class.text-white]="pasoActual() === paso.key"
                  [class.bg-green-500]="pasoCompletado(paso.key) && pasoActual() !== paso.key"
                  [class.bg-gray-300]="!pasoCompletado(paso.key) && pasoActual() !== paso.key"
                  class="flex-1 py-2 px-4 rounded-lg text-sm font-medium cursor-pointer border-none transition-colors"
                >
                  {{ $index + 1 }}. {{ paso.label | trans }}
                </button>
              }
            </div>

            <!-- ═══ PASO 1: ENVÍO ═══ -->
            @if (pasoActual() === 'envio') {
              <div class="bg-white rounded-lg shadow-md p-6">
                <h2 class="text-xl font-bold text-gray-800 mb-4">{{ 'checkout.shippingAddress' | trans }}</h2>
                <form [formGroup]="envioForm" class="space-y-4">
                  <!-- Direcciones guardadas -->
                  @if (direccionesGuardadas().length > 0) {
                    <div>
                      <label for="direccion-guardada" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.savedAddress' | trans }}</label>
                      <select id="direccion-guardada" (change)="usarDireccionGuardada($any($event.target).value)" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500">
                        <option value="">{{ 'checkout.newAddress' | trans }}</option>
                        @for (dg of direccionesGuardadas(); track dg.alias) {
                          <option [value]="dg.alias">{{ dg.alias }}</option>
                        }
                      </select>
                    </div>
                  }

                  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label for="envio-nombre-destinatario" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.recipientName' | trans }}</label>
                      <input id="envio-nombre-destinatario" formControlName="nombreDestinatario" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" placeholder="Nombre completo" />
                    </div>
                    <div>
                      <label for="envio-carnet" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.idCard' | trans }}</label>
                      <input id="envio-carnet" formControlName="carnetIdentidad" maxlength="11" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" placeholder="11 dígitos" />
                      @if (envioForm.get('carnetIdentidad')?.invalid && envioForm.get('carnetIdentidad')?.touched) {
                        <p class="text-red-500 text-xs mt-1">{{ errorCarnet() }}</p>
                      }
                    </div>
                  </div>

                  <div>
                    <label for="envio-telefono" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.phone' | trans }}</label>
                    <input id="envio-telefono" formControlName="telefono" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" placeholder="+53 5 XXXX XXXX" />
                  </div>

                  <!-- Tipo de envío -->
                  <div>
                    <h3 id="checkout-tipo-envio" class="block text-sm font-medium text-gray-700 mb-2">{{ 'checkout.shippingType' | trans }}</h3>
                    <div class="flex gap-4" role="radiogroup" aria-labelledby="checkout-tipo-envio">
                      <label class="flex items-center gap-2 cursor-pointer">
                        <input type="radio" [checked]="tipoEnvio() === 'domicilio'" (change)="seleccionarTipoEnvio('domicilio')" class="accent-blue-600" />
                        {{ 'checkout.homeDelivery' | trans }}
                      </label>
                      <label class="flex items-center gap-2 cursor-pointer">
                        <input type="radio" [checked]="tipoEnvio() === 'recogida'" (change)="seleccionarTipoEnvio('recogida')" class="accent-blue-600" />
                        {{ 'checkout.pickupPoint' | trans }}
                      </label>
                    </div>
                  </div>

                  @if (tipoEnvio() === 'domicilio') {
                    <div class="space-y-4">
                      <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
                        <div class="col-span-1">
                          <label for="envio-calle" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.street' | trans }}</label>
                          <input id="envio-calle" formControlName="calle" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" />
                        </div>
                        <div>
                          <label for="envio-numero" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.number' | trans }}</label>
                          <input id="envio-numero" formControlName="numero" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" />
                        </div>
                        <div>
                          <label for="envio-entre-calles" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.betweenStreets' | trans }}</label>
                          <input id="envio-entre-calles" formControlName="entreCalles" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" />
                        </div>
                      </div>
                      <div class="grid grid-cols-2 gap-4">
                        @if (localidadesProvincia().length > 0) {
                          <!-- Provincia con localidades: el cliente elige su pueblo;
                               cada pueblo tiene su tarifa y re-cotiza al cambiar. -->
                          <div>
                            <label for="municipio" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.locality' | trans }}</label>
                            <select id="municipio" formControlName="municipio" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500">
                              <option value="">{{ 'checkout.selectLocality' | trans }}</option>
                              @for (loc of localidadesProvincia(); track loc.id) {
                                <option [value]="loc.nombre">
                                  {{ loc.nombre }} ({{ cartService.precioEnMoneda(loc.tarifaFija) | cupCurrency:cartService.monedaSeleccionada() }})
                                </option>
                              }
                            </select>
                          </div>
                        } @else {
                          <div>
                            <label for="municipio" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.municipality' | trans }}</label>
                            <input id="municipio" formControlName="municipio" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" />
                          </div>
                        }
                        <div>
                          <label for="envio-provincia" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.province' | trans }}</label>
                          <select id="envio-provincia" formControlName="provincia" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500">
                            <option value="">{{ 'checkout.select' | trans }}</option>
                            @for (prov of provincias; track prov) {
                              <option [value]="prov">{{ prov }}</option>
                            }
                          </select>
                        </div>
                      </div>
                      <div class="grid grid-cols-2 gap-4">
                        <div>
                          <label for="envio-codigo-postal" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.postalCode' | trans }}</label>
                          <input id="envio-codigo-postal" formControlName="codigoPostal" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" />
                        </div>
                      </div>

                      <!-- Método de envío (M6): disponible según la zona cotizada -->
                      @if (cartService.metodosEnvio().length > 0) {
                        <div>
                          <label for="envio-metodo" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.shippingMethod' | trans }}</label>
                          <select id="envio-metodo" [value]="metodoEnvioSeleccionado()" (change)="seleccionarMetodoEnvio($any($event.target).value)"
                            class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500">
                            @for (metodo of cartService.metodosEnvio(); track metodo) {
                              <option [value]="metodo">{{ metodo }}</option>
                            }
                          </select>
                          @if (cartService.zonaEnvio()) {
                            <p class="text-xs text-gray-500 mt-1">{{ 'checkout.shippingZone' | trans }}: {{ cartService.zonaEnvio() }}</p>
                          }
                        </div>
                      }
                    </div>
                  } @else {
                    <!-- Puntos de recogida -->
                    <div class="space-y-3" role="radiogroup" aria-labelledby="checkout-puntos-recogida">
                      <span id="checkout-puntos-recogida" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.pickupLocation' | trans }}</span>
                      @if (cargandoPuntosRecogida()) {
                        <p class="text-gray-500 text-sm">{{ 'checkout.loadingPickup' | trans }}</p>
                      } @else if (puntosRecogida().length === 0) {
                        <p class="text-gray-500 text-sm">{{ 'checkout.noPickupPoints' | trans }}</p>
                      } @else {
                        @for (punto of puntosRecogida(); track punto.id) {
                          <label class="flex items-start gap-3 p-3 border rounded-lg cursor-pointer"
                            [class.border-blue-500]="puntoRecogidaSeleccionadoId() === punto.id"
                            [class.bg-blue-50]="puntoRecogidaSeleccionadoId() === punto.id"
                          >
                            <input type="radio" name="puntoRecogida" [value]="punto.id"
                              [checked]="puntoRecogidaSeleccionadoId() === punto.id"
                              (change)="seleccionarPuntoRecogida(punto.id)"
                              class="accent-blue-600 mt-1"
                            />
                            <div>
                              <p class="font-medium">{{ punto.nombre }}</p>
                              <p class="text-sm text-gray-600">{{ punto.direccion }}, {{ punto.municipio }}</p>
                              @if (punto.horario) {
                                <p class="text-xs text-gray-500">🕐 {{ punto.horario }}</p>
                              }
                            </div>
                          </label>
                        }
                      }
                    </div>
                  }

                  <div>
                    <label for="envio-notas" class="block text-sm font-medium text-gray-700 mb-1">{{ 'checkout.deliveryNotes' | trans }}</label>
                    <textarea id="envio-notas" formControlName="notas" rows="2" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" [attr.placeholder]="'checkout.deliveryNotesPlaceholder' | trans"></textarea>
                  </div>

                  <div class="flex items-center gap-2">
                    <input type="checkbox" id="guardarDireccion" [checked]="guardarDireccion()" (change)="guardarDireccion.set($any($event.target).checked)" class="accent-blue-600" />
                    <label for="guardarDireccion" class="text-sm text-gray-700">{{ 'checkout.saveAddress' | trans }}</label>
                  </div>

                  <div class="flex justify-end">
                    <button (click)="siguientePaso()" class="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-6 rounded-lg transition-colors cursor-pointer border-none">
                      {{ 'checkout.continue' | trans }}
                    </button>
                  </div>
                </form>
              </div>
            }

            <!-- ═══ PASO 2: PAGO ═══ -->
            @if (pasoActual() === 'pago') {
              <div class="bg-white rounded-lg shadow-md p-6">
                <h2 class="text-xl font-bold text-gray-800 mb-4">{{ 'checkout.paymentMethod' | trans }}</h2>
                <div class="space-y-3">
                  @for (metodo of metodosPago; track metodo.value) {
                    <label class="flex items-center gap-3 p-4 border rounded-lg cursor-pointer"
                      [class.border-blue-500]="metodoPago() === metodo.value"
                      [class.bg-blue-50]="metodoPago() === metodo.value"
                    >
                      <input type="radio" name="metodoPago" [value]="metodo.value"
                        [checked]="metodoPago() === metodo.value"
                        (change)="metodoPago.set(metodo.value)"
                        class="accent-blue-600"
                      />
                      <div>
                        <p class="font-medium">{{ metodo.label | trans }}</p>
                        @if (metodo.desc) {
                          <p class="text-sm text-gray-500">{{ metodo.desc }}</p>
                        }
                      </div>
                    </label>
                  }
                </div>

                <div class="mt-6 space-y-3">
                  <label class="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" id="aceptaTerminos" [checked]="aceptaTerminos()" (change)="aceptaTerminos.set($any($event.target).checked)" class="accent-blue-600" />
                    <span class="text-sm text-gray-700">{{ 'checkout.acceptTerms' | trans }} <a href="#" class="text-blue-600 underline">{{ 'checkout.termsAndConditions' | trans }}</a></span>
                  </label>
                </div>

                <div class="flex justify-between mt-6">
                  <button (click)="pasoAnterior()" class="bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium py-2 px-6 rounded-lg transition-colors cursor-pointer border-none">
                    {{ 'checkout.backToShipping' | trans }}
                  </button>
                  <button (click)="siguientePaso()" [disabled]="!aceptaTerminos()"
                    class="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-6 rounded-lg transition-colors cursor-pointer border-none">
                    {{ 'checkout.continue' | trans }}
                  </button>
                </div>
              </div>
            }

            <!-- ═══ PASO 3: CONFIRMAR ═══ -->
            @if (pasoActual() === 'confirmar') {
              <div class="space-y-4">
                <!-- Resumen de envío -->
                <div class="bg-white rounded-lg shadow-md p-6">
                  <div class="flex justify-between items-center mb-4">
                    <h2 class="text-xl font-bold text-gray-800">{{ 'checkout.shippingAddress' | trans }}</h2>
                    <button (click)="pasoActual.set('envio')" class="text-blue-600 text-sm hover:underline cursor-pointer bg-transparent border-none">
                      {{ 'checkout.edit' | trans }}
                    </button>
                  </div>
                  @if (tipoEnvio() === 'recogida') {
                    <div class="text-gray-700 space-y-1">
                      <p class="font-medium">{{ envioForm.get('nombreDestinatario')?.value }}</p>
                      <p class="text-sm">CI: {{ envioForm.get('carnetIdentidad')?.value }}</p>
                      @if (puntoRecogidaSeleccionado()) {
                        <div class="mt-2 p-3 bg-blue-50 rounded-lg">
                          <p class="font-medium text-blue-800">{{ puntoRecogidaSeleccionado()!.nombre }}</p>
                          <p class="text-sm text-blue-700">{{ puntoRecogidaSeleccionado()!.direccion }}, {{ puntoRecogidaSeleccionado()!.municipio }}</p>
                          @if (puntoRecogidaSeleccionado()!.horario) {
                            <p class="text-xs text-blue-600 mt-1">🕐 {{ puntoRecogidaSeleccionado()!.horario }}</p>
                          }
                        </div>
                      }
                      <p class="text-gray-500 text-sm mt-1">Tel: {{ envioForm.get('telefono')?.value }}</p>
                    </div>
                  } @else {
                    <div class="text-gray-700 space-y-1">
                      <p class="font-medium">{{ envioForm.get('nombreDestinatario')?.value }}</p>
                      <p class="text-sm">CI: {{ envioForm.get('carnetIdentidad')?.value }}</p>
                      <p>{{ envioForm.get('calle')?.value }} {{ envioForm.get('numero')?.value }}{{ envioForm.get('entreCalles')?.value ? ', entre ' + envioForm.get('entreCalles')?.value : '' }}</p>
                      <p>{{ envioForm.get('municipio')?.value }}, {{ envioForm.get('provincia')?.value }}{{ envioForm.get('codigoPostal')?.value ? ', CP ' + envioForm.get('codigoPostal')?.value : '' }}</p>
                      <p>Cuba</p>
                      <p class="text-gray-500">Tel: {{ envioForm.get('telefono')?.value }}</p>
                    </div>
                  }
                </div>

                <!-- Resumen de pago -->
                <div class="bg-white rounded-lg shadow-md p-6">
                  <div class="flex justify-between items-center mb-4">
                    <h2 class="text-xl font-bold text-gray-800">{{ 'checkout.paymentMethod' | trans }}</h2>
                    <button (click)="pasoActual.set('pago')" class="text-blue-600 text-sm hover:underline cursor-pointer bg-transparent border-none">
                      {{ 'checkout.edit' | trans }}
                    </button>
                  </div>
                  <p class="text-gray-700 font-medium">{{ metodoPagoLabel() }}</p>
                </div>

                <!-- Items del pedido -->
                <div class="bg-white rounded-lg shadow-md p-6">
                  <h2 class="text-xl font-bold text-gray-800 mb-4">{{ 'checkout.products' | trans:{count: cartService.cantidadTotal()} }}</h2>
                  <div class="space-y-3">
                    @for (item of cartService.items(); track item.producto.id) {
                      <div class="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
                        <div class="flex-1">
                          <p class="font-medium text-gray-800">{{ item.producto.nombre }}</p>
                          <p class="text-sm text-gray-500">{{ 'checkout.quantity' | trans:{count: item.cantidad} }}</p>
                        </div>
                        <span class="font-medium">
                          {{ cartService.precioEnMoneda(item.producto.precio * item.cantidad) | cupCurrency:cartService.monedaSeleccionada() }}
                        </span>
                      </div>
                    }
                  </div>
                </div>

                @if (envioForm.get('notas')?.value) {
                  <div class="bg-white rounded-lg shadow-md p-6">
                    <h2 class="text-xl font-bold text-gray-800 mb-2">{{ 'checkout.deliveryNotesTitle' | trans }}</h2>
                    <p class="text-gray-600">{{ envioForm.get('notas')?.value }}</p>
                  </div>
                }

                <!-- Alerta de stock -->
                @if (itemsSinStock().length > 0) {
                  <div class="bg-red-50 border border-red-200 rounded-lg p-4">
                    <p class="text-red-700 font-medium">{{ 'checkout.stockAlert' | trans }}</p>
                    <ul class="list-disc list-inside text-red-600 text-sm mt-1">
                      @for (item of itemsSinStock(); track item.producto.id) {
                        <li>{{ 'checkout.stockAlertItem' | trans:{name: item.producto.nombre, requested: item.cantidad, available: item.producto.stockDisponible ?? item.producto.stock} }}</li>
                      }
                    </ul>
                  </div>
                }

                <div class="flex justify-between">
                  <button (click)="pasoAnterior()" class="bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium py-3 px-6 rounded-lg transition-colors cursor-pointer border-none">
                    {{ 'checkout.backToPayment' | trans }}
                  </button>
                  <button (click)="procesarOrden()" [disabled]="procesando() || itemsSinStock().length > 0"
                    class="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-bold py-3 px-8 rounded-lg transition-colors cursor-pointer border-none text-lg">
                    @if (procesando()) {
                      {{ 'checkout.processing' | trans }}
                    } @else {
                      {{ 'checkout.confirmAndPay' | trans:{amount: ''} }}{{ cartService.totalFinalEnMoneda() | cupCurrency:cartService.monedaSeleccionada() }}
                    }
                  </button>
                </div>
              </div>
            }

            @if (error()) {
              <div class="bg-red-50 border border-red-200 rounded-lg p-4 mt-4">
                <p class="text-red-700">{{ error() }}</p>
              </div>
            }
          </div>

          <!-- Resumen lateral -->
          <div class="lg:col-span-1">
            <div class="bg-white rounded-lg shadow-md p-6 sticky top-4">
              <h2 class="text-xl font-bold text-gray-800 mb-4">{{ 'cart.orderSummary' | trans }}</h2>

              <!-- Selector de moneda -->
              <div class="mb-4">
                <h3 class="block text-sm font-medium text-gray-700 mb-2">{{ 'checkout.payIn' | trans }}</h3>
                <div class="flex gap-2">
                  @for (moneda of monedas; track moneda) {
                    <button (click)="cartService.cambiarMoneda(moneda)"
                      [class.bg-blue-600]="cartService.monedaSeleccionada() === moneda"
                      [class.text-white]="cartService.monedaSeleccionada() === moneda"
                      [class.bg-gray-200]="cartService.monedaSeleccionada() !== moneda"
                      [class.text-gray-800]="cartService.monedaSeleccionada() !== moneda"
                      class="px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer border-none transition-colors">
                      {{ moneda }}
                    </button>
                  }
                </div>
              </div>

              <div class="space-y-3 mb-4">
                @for (item of cartService.items(); track item.producto.id) {
                  <div class="flex justify-between text-sm">
                    <span class="text-gray-600">{{ item.producto.nombre }} x{{ item.cantidad }}</span>
                    <span>{{ cartService.precioEnMoneda(item.producto.precio * item.cantidad) | cupCurrency:cartService.monedaSeleccionada() }}</span>
                  </div>
                }
              </div>

              <div class="border-t border-gray-200 pt-3 space-y-2">
                <!-- Cupón -->
                <div class="pb-3 border-b border-gray-100">
                  @if (cartService.cuponAplicado()) {
                    <div class="flex items-center justify-between bg-green-50 px-3 py-2 rounded-lg">
                      <div>
                        <span class="text-sm font-medium text-green-700">{{ cartService.cuponAplicado()!.codigo }}</span>
                        @if (cartService.cuponAplicado()!.descripcion) {
                          <p class="text-xs text-green-600">{{ cartService.cuponAplicado()!.descripcion }}</p>
                        }
                      </div>
                      <button (click)="cartService.removerCupon()" class="text-red-500 hover:text-red-700 text-sm font-medium cursor-pointer bg-transparent border-none" title="Remover cupón">✕</button>
                    </div>
                  } @else {
                    <div class="flex gap-2">
                      <input type="text" [value]="cuponInput()" (input)="cuponInput.set($any($event.target).value)"
                        (keyup.enter)="aplicarCupon()" placeholder="Código de cupón"
                        class="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                        [class.border-red-400]="cartService.errorCupon()" />
                      <button (click)="aplicarCupon()" [disabled]="!cuponInput().trim() || aplicandoCupon()"
                        class="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white text-sm font-medium rounded-lg cursor-pointer border-none transition-colors">
                        @if (aplicandoCupon()) { ... } @else { Aplicar }
                      </button>
                    </div>
                    @if (cartService.errorCupon()) {
                      <p class="text-red-500 text-xs mt-1">{{ cartService.errorCupon() }}</p>
                    }
                  }
                </div>

                <div class="flex justify-between text-gray-600">
                  <span>{{ 'checkout.subtotal' | trans }}</span>
                  <span>{{ cartService.totalEnMoneda() | cupCurrency:cartService.monedaSeleccionada() }}</span>
                </div>
                @if (cartService.ahorroEnMoneda() > 0) {
                  <div class="flex justify-between text-green-600">
                    <span>{{ 'checkout.discount' | trans:{percent: cartService.cuponAplicado()!.descuento} }}</span>
                    <span>-{{ cartService.ahorroEnMoneda() | cupCurrency:cartService.monedaSeleccionada() }}</span>
                  </div>
                }
                <div class="flex justify-between text-gray-600">
                  <span>{{ 'checkout.shippingLabel' | trans }}</span>
                  @if (cartService.costoEnvioEnMoneda() === 0) {
                    <span class="text-green-600">{{ 'cart.freeShipping' | trans }}</span>
                  } @else {
                    <span>{{ cartService.costoEnvioEnMoneda() | cupCurrency:cartService.monedaSeleccionada() }}</span>
                  }
                </div>
                <div class="flex justify-between font-bold text-lg border-t pt-2">
                  <span>{{ 'checkout.total' | trans }}</span>
                  <span>{{ cartService.totalFinalEnMoneda() | cupCurrency:cartService.monedaSeleccionada() }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class CheckoutComponent implements OnDestroy, OnInit {
  readonly cartService = inject(CartService);
  private readonly orderService = inject(OrderService);
  private readonly paymentService = inject(PaymentService);
  private readonly productService = inject(ProductService);
  private readonly shipping = inject(ShippingService);
  private readonly odooHttp = inject(OdooHttpService);
  private readonly toastr = inject(ToastrService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  /** Orden de origen cuando llega `?duplicar=` (firma distinta de una compra nueva). */
  private duplicarOrdenId: number | null = null;
  private readonly exchangeRate = inject(ExchangeRateService);
  private readonly fb = inject(FormBuilder);
  readonly qrService = inject(CheckoutQrService);
  private readonly t = inject(TranslationService);
  private readonly analytics = inject(AnalyticsService);

  readonly pasos: { key: PasoCheckout; label: string }[] = [
    { key: 'envio', label: 'checkout.stepShipping' },
    { key: 'pago', label: 'checkout.stepPayment' },
    { key: 'confirmar', label: 'checkout.stepConfirm' },
  ];

  readonly metodosPago = [
    { value: 'enzona_wallet', label: 'checkout.success.enzonaWallet', desc: 'Paga directamente desde tu billetera EnZona' },
    { value: 'enzona_transfer', label: 'checkout.success.bankTransfer', desc: 'Transferencia desde tu cuenta bancaria' },
    { value: 'enzona_qr', label: 'checkout.success.qrPayment', desc: 'Genera un código QR para pagar desde la app' },
    { value: 'enzona_qr_statico', label: 'checkout.success.qrStaticPayment', desc: 'Escanea el QR estático del comercio y paga el monto desde la app EnZona' },
    { value: 'transfermovil', label: 'Transfermovil', desc: 'Paga con Transfermovil' },
  ];

  readonly monedas = ['CUP', 'MLC', 'USD'] as const;
  readonly provincias = PROVINCIAS_CUBA;

  pasoActual = signal<PasoCheckout>('envio');
  metodoPago = signal('enzona_wallet');
  aceptaTerminos = signal(false);
  tipoEnvio = signal<TipoEnvio>('domicilio');
  metodoEnvioSeleccionado = signal('');
  guardarDireccion = signal(true);
  procesando = signal(false);
  error = signal<string | null>(null);
  itemsSinStock = signal<IItemCarrito[]>([]);

  // Localidades (pueblos con tarifa propia) de la provincia seleccionada.
  // Si la lista no está vacía, el checkout muestra el selector de pueblo en
  // lugar del input de municipio libre; si está vacía, todo es como antes.
  localidadesProvincia = signal<LocalidadEnvio[]>([]);
  cargandoLocalidades = signal(false);
  /** Descarta respuestas de localidades que llegan después de cambiar de provincia. */
  private solicitudesLocalidades = 0;

  // Puntos de recogida
  puntosRecogida = signal<IPuntoRecogida[]>([]);
  cargandoPuntosRecogida = signal(false);
  puntoRecogidaSeleccionadoId = signal<number | null>(null);
  puntoRecogidaSeleccionado = computed(() =>
    this.puntosRecogida().find(p => p.id === this.puntoRecogidaSeleccionadoId()) ?? null,
  );

  // Direcciones guardadas
  direccionesGuardadas = signal<DireccionGuardada[]>(this.cargarDireccionesGuardadas());

  // Cupón
  cuponInput = signal('');
  aplicandoCupon = signal(false);

  // Formulario de envío
  envioForm: FormGroup = this.fb.group({
    nombreDestinatario: ['', [Validators.required, longitudMaxima(100)]],
    carnetIdentidad: ['', [Validators.required, carnetIdentidadCubanoValidator()]],
    telefono: ['', [Validators.required, telefonoValidator()]],
    calle: ['', [Validators.required, longitudMaxima(120)]],
    numero: ['', [Validators.required, longitudMaxima(20)]],
    entreCalles: [''],
    municipio: ['', [Validators.required, longitudMaxima(80)]],
    provincia: ['', Validators.required],
    codigoPostal: [''],
    notas: [''],
  });

  esMock = signal(false);

  constructor() {
    // El servicio QR vive en la raíz: un checkout nuevo nunca debe heredar la
    // pantalla QR de una visita anterior.
    this.qrService.cancelarFlujoQR();
    inject(SeoService).set({ title: 'Checkout', description: 'Completa tu compra de forma segura.' });
    // El checkout se crea con tipoEnvio='domicilio'; resetea un flag de recogida de una visita anterior.
    this.cartService.setCobrarEnvio(this.tipoEnvio() === 'domicilio');
    this.paymentService.obtenerStatus().then(s => this.esMock.set(s.mock));

    // Etapa "checkout" del embudo de conversión (una vez por sesión)
    this.analytics.registrar('checkout', { unaPorSesion: true });

    effect(() => {
      if (this.pasoActual() === 'confirmar') {
        this.verificarStock();
      }
    });

    // Cotización real de envío (M6): la suscripción cubre los cambios de
    // provincia y de municipio/pueblo, y el effect, los de subtotal (umbral
    // de envío gratis). Al cambiar de provincia se consultan sus localidades:
    // si las hay, el form muestra el selector de pueblo con tarifa propia.
    this.envioForm.get('provincia')?.valueChanges.subscribe(() => {
      this.cargarLocalidades();
      this.cotizarEnvio();
    });
    this.envioForm.get('municipio')?.valueChanges.subscribe(() => this.cotizarEnvio());
    effect(() => {
      const subtotal = this.cartService.totalConDescuento();
      const provincia = this.envioForm.get('provincia')?.value ?? '';
      const municipio = this.envioForm.get('municipio')?.value ?? '';
      void this.cartService.cotizarEnvio(provincia, subtotal, municipio);
    });

    // Los métodos válidos dependen de la zona que respondió la cotización; si
    // la selección anterior ya no está habilitada, se elige el primero.
    effect(() => {
      const metodos = this.cartService.metodosEnvio();
      const actual = this.metodoEnvioSeleccionado();
      if (metodos.length > 0 && !metodos.includes(actual)) {
        this.metodoEnvioSeleccionado.set(metodos[0]);
      }
    });
  }

  /**
   * Precarga el checkout cuando llega `?duplicar=<ordenId>` desde el detalle de
   * una orden: reemplaza el carrito con los artículos del pedido y restaura
   * dirección, tipo de envío, punto de recogida, método de pago y notas. La
   * orden nueva se crea al confirmar, con stock y precios validados de nuevo.
   */
  async ngOnInit(): Promise<void> {
    const duplicarId = Number(this.route.snapshot.queryParamMap.get('duplicar'));
    if (!Number.isFinite(duplicarId) || duplicarId <= 0) return;
    this.duplicarOrdenId = duplicarId;
    await this.precargarDesdeOrden(duplicarId);
  }

  private async precargarDesdeOrden(ordenId: number): Promise<void> {
    try {
      const orden = await this.orderService.obtenerOrden(ordenId);
      if (!orden?.items?.length) {
        this.toastr.error(this.t.translate('checkout.duplicateError'));
        return;
      }

      // El carrito trabaja en CUP y convierte al mostrar/crear; los precios
      // guardados en la orden están en la moneda con la que se creó.
      const monedaGuardada = String(orden.currency ?? 'CUP');
      const moneda = (this.monedas as readonly string[]).includes(monedaGuardada)
        ? (monedaGuardada as CurrencyCode)
        : 'CUP';
      this.cartService.vaciar();
      for (const item of orden.items) {
        this.cartService.agregar({
          id: item.productId,
          nombre: item.nombre || item.productName || `Producto #${item.productId}`,
          descripcion: '',
          precio: this.exchangeRate.convertirSync(item.price, moneda, 'CUP'),
          stock: 0,
        } as IProducto, item.quantity);
      }
      this.cartService.cambiarMoneda(moneda);

      if (orden.direccionEnvio) {
        this.envioForm.patchValue({
          nombreDestinatario: orden.direccionEnvio.nombreDestinatario ?? '',
          carnetIdentidad: orden.direccionEnvio.carnetIdentidad ?? '',
          telefono: orden.direccionEnvio.telefono ?? '',
          calle: orden.direccionEnvio.calle ?? '',
          numero: orden.direccionEnvio.numero ?? '',
          entreCalles: orden.direccionEnvio.entreCalles ?? '',
          municipio: orden.direccionEnvio.municipio ?? '',
          provincia: orden.direccionEnvio.provincia ?? '',
          codigoPostal: orden.direccionEnvio.codigoPostal ?? '',
        });
      }
      this.envioForm.get('notas')?.setValue(orden.notas ?? '');

      const esRecogida = orden.tipoEnvio === 'recogida';
      // Cargar los puntos antes de seleccionar el tipo evita que
      // seleccionarTipoEnvio dispare una segunda carga concurrente.
      if (esRecogida) {
        await this.cargarPuntosRecogida();
      }
      this.seleccionarTipoEnvio(esRecogida ? 'recogida' : 'domicilio');
      if (orden.metodoPago && this.metodosPago.some(m => m.value === orden.metodoPago)) {
        this.metodoPago.set(orden.metodoPago);
      }

      if (
        esRecogida &&
        orden.puntoRecogidaId &&
        this.puntosRecogida().some(p => p.id === orden.puntoRecogidaId)
      ) {
        this.puntoRecogidaSeleccionadoId.set(orden.puntoRecogidaId);
      }

      this.pasoActual.set(this.pasoEnvioValido() ? 'pago' : 'envio');
      this.toastr.info(this.t.translate('checkout.duplicateLoaded', { id: orden.id }));
    } catch {
      this.toastr.error(this.t.translate('checkout.duplicateError'));
    } finally {
      // Ya aplicado: un refresco no debe vaciar el carrito otra vez.
      void this.router.navigate([], {
        queryParams: { duplicar: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  /** Cotiza el envío con la provincia y el municipio/pueblo actuales del formulario. */
  private cotizarEnvio(): void {
    const provincia = this.envioForm.get('provincia')?.value ?? '';
    const municipio = this.envioForm.get('municipio')?.value ?? '';
    void this.cartService.cotizarEnvio(provincia, this.cartService.totalConDescuento(), municipio);
  }

  /**
   * Consulta las localidades (pueblos) de la provincia elegida.
   *
   * Si la provincia tiene pueblos se muestra el selector y cualquier valor de
   * municipio que no sea uno de ellos (texto libre o pueblo de otra provincia)
   * se limpia para forzar una elección válida. Con provincias sin pueblos no
   * se toca el municipio: el input libre sigue funcionando como siempre.
   */
  private async cargarLocalidades(): Promise<void> {
    const provincia = this.envioForm.get('provincia')?.value ?? '';
    this.localidadesProvincia.set([]);
    if (!provincia.trim()) return;

    const solicitud = ++this.solicitudesLocalidades;
    this.cargandoLocalidades.set(true);
    try {
      const localidades = await this.shipping.obtenerLocalidades(provincia);
      // Cambió la provincia mientras cargaba: la respuesta ya no aplica.
      if (solicitud !== this.solicitudesLocalidades) return;
      this.localidadesProvincia.set(localidades);

      const municipioActual = String(this.envioForm.get('municipio')?.value ?? '').trim().toLowerCase();
      const esPuebloValido = localidades.some(
        l => l.nombre.trim().toLowerCase() === municipioActual,
      );
      if (localidades.length > 0 && !esPuebloValido) {
        this.envioForm.get('municipio')?.setValue('');
      }
    } finally {
      if (solicitud === this.solicitudesLocalidades) this.cargandoLocalidades.set(false);
    }
  }

  private async verificarStock(): Promise<void> {
    const items = this.cartService.items();
    if (items.length === 0) {
      this.itemsSinStock.set([]);
      return;
    }

    try {
      const payload = {
        items: items.map(i => ({ productId: i.producto.id, quantity: i.cantidad })),
      };
      const resp = await firstValueFrom(
        this.odooHttp.post<{ valid: boolean; items: { productId: number; requested: number; available: number; sufficient: boolean }[] }>(
          '/inventory/validate-stock',
          payload,
        ),
      );
      if (resp) {
        const sinStock: IItemCarrito[] = [];
        for (const result of resp.items) {
          if (!result.sufficient) {
            const cartItem = items.find(i => i.producto.id === result.productId);
            if (cartItem) {
              sinStock.push({
                ...cartItem,
                producto: { ...cartItem.producto, stockDisponible: result.available, stock: result.available },
              });
            }
          }
        }
        this.itemsSinStock.set(sinStock);
        return;
      }
    } catch {
      // Fallback a verificación local si el backend no responde
    }

    const productos = this.productService.productos();
    const sinStock: IItemCarrito[] = [];
    for (const item of items) {
      const actualizado = productos.find(p => p.id === item.producto.id);
      const stockDisponible = actualizado
        ? (actualizado.stockDisponible ?? actualizado.stock)
        : (item.producto.stockDisponible ?? item.producto.stock);
      if (item.cantidad > stockDisponible) {
        sinStock.push({ ...item, producto: actualizado ? { ...actualizado } : item.producto });
      }
    }
    this.itemsSinStock.set(sinStock);
  }

  async aplicarCupon(): Promise<void> {
    const codigo = this.cuponInput().trim();
    if (!codigo) return;
    this.aplicandoCupon.set(true);
    try {
      await this.cartService.aplicarCupon(codigo);
      if (this.cartService.cuponAplicado()) this.cuponInput.set('');
    } finally {
      this.aplicandoCupon.set(false);
    }
  }

  indicePaso(paso: PasoCheckout): number {
    return this.pasos.findIndex(p => p.key === paso);
  }

  pasoCompletado(paso: PasoCheckout): boolean {
    if (paso === 'envio') return this.pasoEnvioValido();
    if (paso === 'pago') return this.aceptaTerminos();
    return false;
  }

  irAPaso(paso: PasoCheckout): void {
    const idx = this.indicePaso(paso);
    const currentIdx = this.indicePaso(this.pasoActual());
    if (idx <= currentIdx || this.pasoCompletado(paso)) {
      this.pasoActual.set(paso);
    }
  }

  siguientePaso(): void {
    const idx = this.indicePaso(this.pasoActual());
    if (idx < this.pasos.length - 1) {
      if (this.pasoActual() === 'envio') {
        this.envioForm.markAllAsTouched();
        if (!this.pasoEnvioValido()) return;
      }
      this.pasoActual.set(this.pasos[idx + 1].key);
    }
  }

  pasoAnterior(): void {
    const idx = this.indicePaso(this.pasoActual());
    if (idx > 0) this.pasoActual.set(this.pasos[idx - 1].key);
  }

  pasoEnvioValido(): boolean {
    if (!this.envioForm.get('nombreDestinatario')?.valid) return false;
    if (!this.envioForm.get('carnetIdentidad')?.valid) return false;
    if (!this.envioForm.get('telefono')?.valid) return false;
    if (this.tipoEnvio() === 'domicilio') return this.envioForm.valid;
    return !!this.puntoRecogidaSeleccionadoId();
  }

  seleccionarTipoEnvio(tipo: TipoEnvio): void {
    this.tipoEnvio.set(tipo);
    // La recogida en punto no cobra envío: anula la cotización en el pago y el payload.
    this.cartService.setCobrarEnvio(tipo === 'domicilio');
    if (tipo === 'recogida') this.metodoEnvioSeleccionado.set('');
    if (tipo === 'recogida' && this.puntosRecogida().length === 0 && !this.cargandoPuntosRecogida()) {
      this.cargarPuntosRecogida();
    }
    if (tipo === 'recogida') {
      ['calle', 'numero', 'municipio', 'provincia'].forEach(ctrl => {
        this.envioForm.get(ctrl)?.clearValidators();
        this.envioForm.get(ctrl)?.updateValueAndValidity();
      });
    } else {
      this.envioForm.get('calle')?.setValidators([Validators.required, longitudMaxima(120)]);
      this.envioForm.get('numero')?.setValidators([Validators.required, longitudMaxima(20)]);
      this.envioForm.get('municipio')?.setValidators([Validators.required, longitudMaxima(80)]);
      this.envioForm.get('provincia')?.setValidators([Validators.required]);
      ['calle', 'numero', 'municipio', 'provincia'].forEach(ctrl => {
        this.envioForm.get(ctrl)?.updateValueAndValidity();
      });
    }
  }

  seleccionarMetodoEnvio(metodo: string): void {
    this.metodoEnvioSeleccionado.set(metodo);
  }

  seleccionarPuntoRecogida(id: number): void {
    this.puntoRecogidaSeleccionadoId.set(id);
  }

  errorCarnet(): string {
    const ctrl = this.envioForm.get('carnetIdentidad');
    if (!ctrl?.errors) return 'Carnet inválido';
    if (ctrl.errors['required']) return 'Carnet de identidad requerido';
    const err = ctrl.errors['carnetInvalido'];
    return err?.msg ?? 'Carnet de identidad inválido';
  }

  private async cargarPuntosRecogida(): Promise<void> {
    this.cargandoPuntosRecogida.set(true);
    try {
      const puntos = await this.orderService.obtenerPuntosRecogida();
      this.puntosRecogida.set(puntos);
    } catch {
      this.puntosRecogida.set([]);
    } finally {
      this.cargandoPuntosRecogida.set(false);
    }
  }

  metodoPagoLabel(): string {
    const keyMap: Record<string, string> = {
      enzona_wallet: 'checkout.success.enzonaWallet',
      enzona_transfer: 'checkout.success.bankTransfer',
      enzona_qr: 'checkout.success.qrPayment',
      enzona_qr_statico: 'checkout.success.qrStaticPayment',
      transfermovil: 'checkout.success.transfermovil',
    };
    const key = keyMap[this.metodoPago()];
    return key ? this.t.translate(key) : this.metodoPago();
  }

  usarDireccionGuardada(alias: string): void {
    if (!alias) return;
    const dg = this.direccionesGuardadas().find(d => d.alias === alias);
    if (!dg) return;
    const dir = dg.direccion;
    this.envioForm.patchValue({
      nombreDestinatario: dir.nombreDestinatario || '',
      carnetIdentidad: dir.carnetIdentidad || '',
      calle: dir.calle,
      numero: dir.numero,
      entreCalles: dir.entreCalles,
      municipio: dir.municipio,
      provincia: dir.provincia,
      codigoPostal: dir.codigoPostal,
      telefono: dir.telefono || '',
    });
  }

  private sanitizarTexto(texto: string): string {
    return texto.replace(/<[^>]*>/g, '').trim();
  }

  private guardarDireccionActual(): void {
    if (!this.guardarDireccion()) return;
    const dir = this.construirDireccion();
    const alias = `${dir.nombreDestinatario} — ${dir.calle} ${dir.numero}`;
    const yaExiste = this.direccionesGuardadas().some(d =>
      d.direccion.calle === dir.calle && d.direccion.numero === dir.numero && d.direccion.municipio === dir.municipio
    );
    if (yaExiste) return;
    const nuevas = [...this.direccionesGuardadas(), { alias, direccion: dir }];
    this.direccionesGuardadas.set(nuevas);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('direcciones_guardadas', JSON.stringify(nuevas));
    }
  }

  private cargarDireccionesGuardadas(): DireccionGuardada[] {
    if (typeof sessionStorage === 'undefined') return [];
    try {
      const guardado = sessionStorage.getItem('direcciones_guardadas');
      return guardado ? JSON.parse(guardado) : [];
    } catch {
      return [];
    }
  }

  private construirDireccion(): IDireccion {
    const v = this.envioForm.value;
    return {
      calle: this.sanitizarTexto(v.calle || ''),
      numero: this.sanitizarTexto(v.numero || ''),
      entreCalles: this.sanitizarTexto(v.entreCalles || ''),
      municipio: this.sanitizarTexto(v.municipio || ''),
      ciudad: this.sanitizarTexto(v.municipio || ''),
      provincia: v.provincia || '',
      codigoPostal: this.sanitizarTexto(v.codigoPostal || ''),
      pais: 'Cuba',
      ...(this.metodoEnvioSeleccionado() ? { metodoEnvio: this.metodoEnvioSeleccionado() } : {}),
      nombreDestinatario: this.sanitizarTexto(v.nombreDestinatario || ''),
      telefono: this.sanitizarTexto(v.telefono || ''),
      carnetIdentidad: this.sanitizarTexto(v.carnetIdentidad || ''),
    };
  }

  /**
   * Clave estable por orden e importe. Si el usuario reintenta, recarga la página
   * o el navegador reenvía la petición, el backend reconoce la misma intención de
   * cobro y no crea un segundo pago. Si el importe cambia, la clave cambia y se
   * permite un intento nuevo.
   */
  private generarClaveIdempotencia(ordenId: number, importe: number): string {
    return `pay_order_${ordenId}_${Math.round(importe * 100)}`;
  }

  async procesarOrden(): Promise<void> {
    if (!this.pasoEnvioValido() || !this.aceptaTerminos()) {
      this.toastr.error('Por favor completa todos los campos requeridos y acepta los términos');
      return;
    }

    if (this.itemsSinStock().length > 0) {
      this.toastr.error('Algunos productos ya no tienen stock disponible. Modifica tu carrito.');
      return;
    }

    this.procesando.set(true);
    this.error.set(null);
    let redirigiendo = false;

    const currency = this.cartService.monedaSeleccionada();

    try {
      this.guardarDireccionActual();
      const direccionEnvio = this.construirDireccion();

      const orden = await this.orderService.crearOrden(this.cartService.items(), {
        direccionEnvio,
        metodoPago: this.metodoPago(),
        notas: this.sanitizarTexto(this.envioForm.value.notas || '') || undefined,
        currency,
        cupon: this.cartService.cuponAplicado(),
        tipoEnvio: this.tipoEnvio(),
        puntoRecogidaId: this.puntoRecogidaSeleccionadoId() ?? undefined,
        shippingCost: this.cartService.costoEnvio(),
        duplicarId: this.duplicarOrdenId ?? undefined,
      });
      if (!orden) {
        this.error.set('No se pudo crear la orden');
        return;
      }

      const amountInCurrency = this.cartService.totalFinalEnMoneda();
      const idempotencyKey = this.generarClaveIdempotencia(orden.id, amountInCurrency);

      const pagoResp = await this.paymentService.crearPago({
        order_id: orden.id,
        amount: amountInCurrency,
        currency,
        method: this.metodoPago(),
        description: `Orden No${orden.id}`,
        items: this.cartService.items().map(i => ({
          productId: i.producto.id,
          name: i.producto.nombre || `Producto ${i.producto.id}`,
          description: i.producto.descripcion || i.producto.nombre || `Producto ${i.producto.id}`,
          quantity: i.cantidad,
          price: i.producto.precio,
          tax: 0,
        })),
        return_url: `${window.location.origin}/checkout/success?orden=${orden.id}`,
        cancel_url: `${window.location.origin}/checkout/cancel?orden=${orden.id}`,
        merchant_op_id: `order_${orden.id}`,
        idempotencyKey,
        discountAmount: this.cartService.ahorroEnMoneda(),
        freeShipping: this.cartService.cuponAplicado()?.freeShipping ?? false,
      });

      if (pagoResp.error) {
        this.error.set(pagoResp.message || 'Error al crear el pago');
        return;
      }

      // La orden ya tenía un pago completado: el backend reutilizó el pago y no
      // generó un segundo cobro. Se lleva al usuario a la pantalla de éxito.
      if (pagoResp.status === 'completed') {
        await this.orderService.cargarOrdenes();
        this.cartService.vaciar();
        limpiarClaveOrden();
        this.router.navigate(['/checkout/success'], { queryParams: { orden: orden.id } });
        return;
      }

      if (this.esMock()) {
        await this.paymentService.completarPagoMock(pagoResp.enzonaTransactionId ?? '', orden.id, amountInCurrency);
        await this.orderService.cargarOrdenes();
        this.cartService.vaciar();
        limpiarClaveOrden();
        this.router.navigate(['/checkout/success'], { queryParams: { orden: orden.id } });
      } else if (pagoResp.redirectUrl) {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('pending_order_id', String(orden.id));
          localStorage.setItem('pending_order_currency', currency);
        }
        redirigiendo = true;
        window.location.href = pagoResp.redirectUrl;
      } else if (pagoResp.qrCode) {
        this.procesando.set(false);
        this.qrService.iniciarFlujoQR(orden.id, pagoResp.paymentId, pagoResp.qrCode, {
          estatico: this.metodoPago() === 'enzona_qr_statico',
          qrImageUrl: pagoResp.qrImageUrl ?? null,
        });
      } else {
        await this.orderService.cargarOrdenes();
        this.cartService.vaciar();
        limpiarClaveOrden();
        this.router.navigate(['/checkout/success'], { queryParams: { orden: orden.id } });
      }
    } catch (e: any) {
      // 409 del backend trae un mensaje útil (pago en proceso o ya pagado).
      this.error.set(e?.error?.message || e?.message || 'Error al procesar el pago');
    } finally {
      if (!redirigiendo) this.procesando.set(false);
    }
  }

  async cancelarQR(): Promise<void> {
    // Antes de cerrar la vista QR comprobar si el pago ya se confirmó.
    if (await this.qrService.verificarEstadoActual()) return;
    this.qrService.cancelarFlujoQR();
    // Volver a elegir método de pago en lugar de dejar la vista QR activa.
    this.pasoActual.set('pago');
  }

  async regenerarQR(): Promise<void> {
    if (await this.qrService.verificarEstadoActual()) return;
    await this.qrService.regenerarQR();
    this.pasoActual.set('confirmar');
  }

  ngOnDestroy(): void {
    // Al salir del checkout (o cerrar sesión) el sondeo y el WebSocket no deben
    // seguir activos ni dejar la pantalla QR lista para la próxima visita.
    this.qrService.cancelarFlujoQR();
  }
}
