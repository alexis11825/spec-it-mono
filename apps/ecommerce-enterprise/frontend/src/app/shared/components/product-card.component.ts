import { Component, ChangeDetectionStrategy, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslationService } from '../../core/i18n';
import { TransPipe } from '../../core/i18n/trans.pipe';
import { StockBadgeComponent } from './stock-badge/stock-badge.component';
import { RatingStarsComponent } from './rating-stars/rating-stars.component';
import { PriceTagComponent } from './price-tag/price-tag.component';
import { IProducto, EtiquetaProducto } from '../../core/interfaces';

@Component({
  selector: 'app-product-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TransPipe, StockBadgeComponent, RatingStarsComponent, PriceTagComponent],
  template: `
    <div
      (click)="abrirVista.emit(producto())"
      (keydown.enter)="abrirVista.emit(producto())"
      role="button"
      tabindex="0"
      class="bg-white rounded-xl shadow-sm hover:shadow-xl transition-all duration-300 overflow-hidden border border-gray-100 group cursor-pointer"
    >
      <!-- Imagen del producto -->
      <div class="relative aspect-square bg-gray-50 overflow-hidden">
        @if (producto().imagen) {
          <img
            [src]="producto().imagen!"
            [alt]="producto().nombre"
            loading="lazy"
            class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        } @else {
          <div class="w-full h-full flex items-center justify-center bg-gray-100">
            <span class="text-6xl opacity-50">📦</span>
          </div>
        }
        
        <!-- Etiqueta (oferta/nuevo/popular) -->
        @if (producto().etiqueta) {
          <span
            class="absolute top-3 left-3 z-10 px-3 py-1 text-xs font-bold rounded-full shadow-sm text-white"
            [class]="claseEtiqueta(producto().etiqueta!)"
          >
            {{ textoEtiqueta(producto().etiqueta!) }}
          </span>
        }
        
        <!-- Botón Lista de deseos -->
        <button
          (click)="$event.stopPropagation(); toggleWishlist.emit(producto())"
          class="absolute top-3 right-3 z-10 bg-white/90 hover:bg-white p-2 rounded-full shadow-md transition-all cursor-pointer border-none opacity-0 group-hover:opacity-100"
          [class.text-red-500]="enWishlist()"
          [class.text-gray-400]="!enWishlist()"
          [attr.aria-label]="enWishlist() ? ('catalog.list.removeFromWishlist' | trans) : ('catalog.list.addToWishlist' | trans)"
        >
          <svg class="w-5 h-5" [attr.fill]="enWishlist() ? 'currentColor' : 'none'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
        </button>
      </div>

      <!-- Información del producto -->
      <div class="p-4">
        <h3 class="text-lg font-semibold text-gray-800 mb-1 line-clamp-1 group-hover:text-blue-600 transition-colors">
          {{ producto().nombre }}
        </h3>
        
        <p class="text-sm text-gray-600 mb-3 line-clamp-2">{{ producto().descripcion }}</p>

        <!-- Calificación -->
        @if (producto().calificacion) {
          <app-rating-stars 
            [rating]="producto().calificacion ?? 0" 
            [reviewCount]="producto().numResenas ?? 0"
            class="mb-2"
          />
        }

        <!-- Precio -->
        <div class="flex items-center justify-between mb-3">
          <app-price-tag 
            [price]="producto().precio" 
            [originalPrice]="producto().precioOriginal"
            [currency]="producto().currency || 'CUP'"
          />
        </div>

        <!-- Stock Badge -->
        <div class="mb-3">
          <app-stock-badge [stock]="stockDisponible()" />
        </div>

        <!-- CTA -->
        <button
          (click)="$event.stopPropagation(); agregarCarrito.emit(producto())"
          [disabled]="stockDisponible() <= 0"
          class="w-full py-3 px-4 rounded-lg font-medium text-sm transition-all duration-200 cursor-pointer border-none
            bg-blue-600 hover:bg-blue-700 text-white
            disabled:bg-gray-200 disabled:text-gray-500 disabled:cursor-not-allowed
            focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >
          @if (stockDisponible() > 0) {
            {{ 'shared.productCard.addToCart' | trans }}
          } @else {
            {{ 'shared.productCard.notAvailable' | trans }}
          }
        </button>
      </div>
    </div>
  `,
})
export class ProductCardComponent {
  readonly producto = input.required<IProducto>();
  readonly agregarCarrito = output<IProducto>();
  readonly toggleWishlist = output<IProducto>();
  readonly abrirVista = output<IProducto>();
  readonly enWishlist = input<boolean>(false);

  private readonly t = inject(TranslationService);

  stockDisponible(): number {
    const p = this.producto();
    return p.stockDisponible ?? p.stock;
  }

  textoEtiqueta(etiqueta: EtiquetaProducto): string {
    const map: Record<EtiquetaProducto, string> = {
      oferta: this.t.translate('shared.productCard.offer'),
      nuevo: this.t.translate('shared.productCard.new'),
      popular: this.t.translate('shared.productCard.popular'),
    };
    return map[etiqueta];
  }

  claseEtiqueta(etiqueta: EtiquetaProducto): string {
    const map: Record<EtiquetaProducto, string> = {
      oferta: 'bg-red-500',
      nuevo: 'bg-emerald-500',
      popular: 'bg-blue-500',
    };
    return map[etiqueta];
  }
}