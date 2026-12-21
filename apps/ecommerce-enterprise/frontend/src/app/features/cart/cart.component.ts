import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartService } from '../../core/services/cart.service';
import { CupCurrencyPipe } from '../../shared/pipes/currency.pipe';
import { MONEDAS_SOPORTADAS } from '../../core/services/exchange-rate.service';
import { SeoService } from '../../core/services/seo.service';
import { TransPipe } from '../../core/i18n';

@Component({
  selector: 'app-cart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CupCurrencyPipe, TransPipe],
  template: `
    <div class="space-y-6">
      <h1 class="text-3xl font-bold text-gray-800">{{ 'cart.title' | trans }}</h1>

      @if (cartService.vacio()) {
        <div class="bg-white rounded-lg shadow-md p-12 text-center">
          <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          <h2 class="mt-4 text-xl font-semibold text-gray-700">{{ 'cart.emptyTitle' | trans }}</h2>
          <p class="mt-2 text-gray-600">{{ 'cart.emptySubtitle' | trans }}</p>
          <a
            routerLink="/catalog"
            class="mt-6 inline-block bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-6 rounded-lg transition-colors no-underline"
          >
            {{ 'cart.viewProducts' | trans }}
          </a>
        </div>
      } @else {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <!-- Items del carrito -->
          <div class="lg:col-span-2 space-y-4">
            @for (item of cartService.items(); track item.producto.id) {
              <div class="bg-white rounded-lg shadow-md p-4">
                <div class="flex gap-4">
                  <a [routerLink]="['/catalog', item.producto.id]" class="flex-shrink-0">
                    @if (item.producto.imagen) {
                      <img loading="lazy" [src]="item.producto.imagen" [alt]="item.producto.nombre" class="w-24 h-24 object-cover rounded-lg" />
                    } @else {
                      <div class="w-24 h-24 bg-gray-100 rounded-lg flex items-center justify-center">
                        <span class="text-3xl">📦</span>
                      </div>
                    }
                  </a>

                  <div class="flex-1 min-w-0">
                    <div class="flex justify-between">
                      <div>
                        <a [routerLink]="['/catalog', item.producto.id]" class="text-lg font-semibold text-gray-800 hover:text-blue-600 no-underline">
                          {{ item.producto.nombre }}
                        </a>
                        @if (item.producto.categoria) {
                          <p class="text-sm text-gray-600 mt-1">{{ item.producto.categoria }}</p>
                        }
                      </div>

                      <button
                        (click)="cartService.eliminar(item.producto.id)"
                        class="text-gray-400 hover:text-red-500 transition-colors cursor-pointer bg-transparent border-none"
                      >
                        <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>

                    <div class="flex items-center justify-between mt-4">
                      <!-- Controles de cantidad -->
                      <div class="flex items-center border border-gray-300 rounded-lg">
                        <button
                          (click)="cartService.cambiarCantidad(item.producto.id, item.cantidad - 1)"
                          [disabled]="item.cantidad <= 1"
                          class="px-3 py-1 disabled:opacity-50 hover:bg-gray-100 transition-colors cursor-pointer bg-transparent border-none text-base"
                        >−</button>
                        <span class="px-4 py-1 border-x border-gray-300">{{ item.cantidad }}</span>
                        <button
                          (click)="cartService.cambiarCantidad(item.producto.id, item.cantidad + 1)"
                          [disabled]="item.cantidad >= item.producto.stock"
                          class="px-3 py-1 disabled:opacity-50 hover:bg-gray-100 transition-colors cursor-pointer bg-transparent border-none text-base"
                        >+</button>
                      </div>

                      <!-- Precio -->
                      <div class="text-right">
                        <p class="text-2xl font-bold text-blue-600">
                          {{ cartService.precioEnMoneda(item.producto.precio * item.cantidad) | cupCurrency:cartService.monedaSeleccionada() }}
                        </p>
                        <p class="text-sm text-gray-600">
                          {{ cartService.precioEnMoneda(item.producto.precio) | cupCurrency:cartService.monedaSeleccionada() }} {{ 'cart.each' | trans }}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            }
          </div>

          <!-- Resumen del pedido -->
          <div class="lg:col-span-1">
            <div class="bg-white rounded-lg shadow-md p-6 sticky top-4">
              <h2 class="text-xl font-bold text-gray-800 mb-4">{{ 'cart.orderSummary' | trans }}</h2>

              <!-- Selector de moneda -->
              <div class="mb-4">
                <h3 class="block text-sm font-medium text-gray-700 mb-2">{{ 'cart.viewPricesIn' | trans }}</h3>
                <div class="flex gap-2">
                  @for (moneda of monedas; track moneda) {
                    <button
                      (click)="cartService.cambiarMoneda(moneda)"
                      [class.bg-blue-600]="cartService.monedaSeleccionada() === moneda"
                      [class.text-white]="cartService.monedaSeleccionada() === moneda"
                      [class.bg-gray-200]="cartService.monedaSeleccionada() !== moneda"
                      [class.text-gray-800]="cartService.monedaSeleccionada() !== moneda"
                      class="px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer border-none transition-colors"
                    >
                      {{ moneda }}
                    </button>
                  }
                </div>
              </div>

              <div class="space-y-3">
                <div class="flex justify-between text-gray-600">
                  <span>{{ 'cart.subtotal' | trans:{count: cartService.cantidadTotal()} }}</span>
                  <span>{{ cartService.totalEnMoneda() | cupCurrency:cartService.monedaSeleccionada() }}</span>
                </div>

                <div class="flex justify-between text-gray-600">
                  <span>{{ 'cart.shipping' | trans }}</span>
                  <span class="text-green-600">{{ 'cart.freeShipping' | trans }}</span>
                </div>

                <div class="border-t border-gray-200 pt-3">
                  <div class="flex justify-between text-xl font-bold text-gray-800">
                    <span>{{ 'cart.total' | trans }}</span>
                    <span>{{ cartService.totalEnMoneda() | cupCurrency:cartService.monedaSeleccionada() }}</span>
                  </div>
                </div>
              </div>

              <a
                routerLink="/checkout"
                class="mt-6 w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg transition-colors block text-center no-underline"
              >
                {{ 'cart.proceedToCheckout' | trans }}
              </a>

              <a
                routerLink="/catalog"
                class="mt-3 w-full bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium py-2 px-4 rounded-lg transition-colors block text-center no-underline"
              >
                {{ 'cart.continueShopping' | trans }}
              </a>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class CartComponent {
  readonly cartService = inject(CartService);
  private readonly seoService = inject(SeoService);
  readonly monedas = MONEDAS_SOPORTADAS;

  constructor() {
    this.seoService.set({ title: 'Carrito', description: 'Revisa los productos en tu carrito de compras.' });
  }
}
