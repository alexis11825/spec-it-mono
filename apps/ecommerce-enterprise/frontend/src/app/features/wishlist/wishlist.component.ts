import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartService } from '../../core/services/cart.service';
import { CupCurrencyPipe } from '../../shared/pipes/currency.pipe';
import { SeoService } from '../../core/services/seo.service';
import { TransPipe } from '../../core/i18n';

@Component({
  selector: 'app-wishlist',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CupCurrencyPipe, TransPipe],
  template: `
    <div class="space-y-6">
      <h1 class="text-3xl font-bold text-gray-800">{{ 'wishlist.title' | trans }}</h1>

      @if (cartService.wishlist().length === 0) {
        <div class="bg-white rounded-lg shadow-md p-12 text-center">
          <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
          <h2 class="mt-4 text-xl font-semibold text-gray-700">{{ 'wishlist.emptyTitle' | trans }}</h2>
          <p class="mt-2 text-gray-600">{{ 'wishlist.emptySubtitle' | trans }}</p>
          <a
            routerLink="/catalog"
            class="mt-6 inline-block bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-6 rounded-lg transition-colors no-underline"
          >
            {{ 'wishlist.viewProducts' | trans }}
          </a>
        </div>
      } @else {
        <p class="text-sm text-gray-500">{{ 'wishlist.itemsCount' | trans:{count: cartService.wishlist().length} }}</p>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          @for (item of cartService.wishlist(); track item.producto.id) {
            <div class="bg-white rounded-lg shadow-md overflow-hidden hover:shadow-xl transition-shadow relative group">
              <a [routerLink]="['/catalog', item.producto.id]" class="block">
                @if (item.producto.imagen) {
                  <img loading="lazy" [src]="item.producto.imagen" [alt]="item.producto.nombre" class="w-full h-48 object-cover" />
                } @else {
                  <div class="w-full h-48 bg-gray-100 flex items-center justify-center">
                    <span class="text-5xl">📦</span>
                  </div>
                }
              </a>

              <!-- Botón quitar de deseos -->
              <button
                (click)="cartService.eliminarDeWishlist(item.producto.id)"
                class="absolute top-3 right-3 z-10 bg-white/90 hover:bg-white text-red-500 p-2 rounded-full shadow-md cursor-pointer border-none"
                [title]="'wishlist.removeFromWishlist' | trans"
              >
                <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                </svg>
              </button>

              <div class="p-4">
                <a [routerLink]="['/catalog', item.producto.id]" class="block">
                  <h3 class="text-lg font-semibold text-gray-800 hover:text-blue-600 truncate">
                    {{ item.producto.nombre }}
                  </h3>
                </a>

                <p class="text-sm text-gray-600 mt-1 line-clamp-2">{{ item.producto.descripcion }}</p>

                <div class="mt-3 flex items-center justify-between">
                  <span class="text-2xl font-bold text-blue-600">
                    {{ item.producto.precio | cupCurrency }}
                  </span>

                  @if (stockProducto(item.producto) <= 0) {
                    <span class="text-xs px-2 py-0.5 rounded bg-red-50 text-red-700 font-medium">{{ 'wishlist.outOfStock' | trans }}</span>
                  } @else if (stockProducto(item.producto) <= 5) {
                    <span class="text-xs px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">{{ 'wishlist.fewUnits' | trans }}</span>
                  } @else {
                    <span class="text-xs px-2 py-0.5 rounded bg-green-50 text-green-700 font-medium">{{ 'wishlist.inStock' | trans }}</span>
                  }
                </div>

                <div class="mt-3 flex gap-2">
                  <button
                    (click)="cartService.moverAlCarrito(item.producto.id)"
                    [disabled]="stockProducto(item.producto) <= 0"
                    class="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-3 rounded-lg transition-colors cursor-pointer border-none text-sm"
                  >
                    {{ 'wishlist.moveToCart' | trans }}
                  </button>
                  <button
                    (click)="cartService.eliminarDeWishlist(item.producto.id)"
                    class="bg-red-50 hover:bg-red-100 text-red-600 font-medium py-2 px-3 rounded-lg transition-colors cursor-pointer border-none text-sm"
                  >
                    {{ 'wishlist.remove' | trans }}
                  </button>
                </div>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class WishlistComponent {
  readonly cartService = inject(CartService);
  private readonly seoService = inject(SeoService);

  constructor() {
    this.seoService.set({ title: 'Lista de Deseos', description: 'Los productos que te gustan, guardados para después.' });
  }

  stockProducto(producto: { stock: number; stockDisponible?: number }): number {
    return producto.stockDisponible ?? producto.stock;
  }
}
