import { Component, ChangeDetectionStrategy, inject, signal, computed, effect, ElementRef, ViewChild, DestroyRef } from '@angular/core';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ProductService } from '../../core/services/product.service';
import { Producto } from '../../core/services/product.service';
import { CartService } from '../../core/services/cart.service';
import { CupCurrencyPipe } from '../../shared/pipes/currency.pipe';
import { SafeUrlPipe } from '../../shared/pipes/safe-url.pipe';
import { SafeHtmlPipe } from '../../shared/pipes/safe-html.pipe';
import { ToastrService } from '../../core/services/toastr.service';
import { AuthService } from '../../core/services/auth.service';
import { ReviewService } from '../../core/services/review.service';
import { SeoService } from '../../core/services/seo.service';
import { TransPipe, TranslationService } from '../../core/i18n';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CupCurrencyPipe, SafeUrlPipe, SafeHtmlPipe, DatePipe, FormsModule, TransPipe],
  template: `
    @if (producto(); as prod) {
      <div class="space-y-8">
        <!-- Breadcrumb -->
        <nav class="flex text-sm text-gray-500">
          <a routerLink="/catalog" class="hover:text-blue-600 no-underline text-gray-500">{{ 'catalog.detail.breadcrumbCatalog' | trans }}</a>
          <span class="mx-2">/</span>
          @if (prod.categoria) {
            <span class="text-gray-700">{{ prod.categoria }}</span>
            <span class="mx-2">/</span>
          }
          <span class="text-gray-900 font-medium">{{ prod.nombre }}</span>
        </nav>

        <div class="bg-white rounded-lg shadow-lg overflow-hidden">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
            <!-- Galería de imágenes -->
            <div class="p-6">
              <div class="flex flex-col md:flex-row gap-3">
                <!-- Thumbnails laterales (vertical en desktop) -->
                @if (todasLasImagenes().length > 1) {
                  <div class="flex md:flex-col gap-2 overflow-x-auto md:overflow-y-auto md:max-h-[420px] pb-2 md:pb-0 md:pr-1">
                    @for (img of todasLasImagenes(); track $index) {
                      <button
                        type="button"
                        (click)="seleccionarImagen(img)"
                        (mouseenter)="seleccionarImagen(img)"
                        class="flex-shrink-0 w-16 h-16 md:w-20 md:h-20 rounded-lg overflow-hidden border-2 transition-all duration-200 cursor-pointer bg-transparent p-0 hover:border-blue-400"
                        [class.border-blue-500]="imagenSeleccionada() === img"
                        [class.border-gray-200]="imagenSeleccionada() !== img"
                        [class.ring-2]="imagenSeleccionada() === img"
                        [class.ring-blue-300]="imagenSeleccionada() === img"
                      >
                        <img loading="lazy" [src]="img | safeUrl" [alt]="'Thumbnail ' + ($index + 1)" class="w-full h-full object-cover" />
                      </button>
                    }
                  </div>
                }

                <!-- Imagen principal con lens zoom -->
                <div class="relative flex-1 overflow-hidden rounded-lg cursor-zoom-in"
                     #zoomContainer
                     (mouseenter)="mostrarLens.set(true)"
                     (mouseleave)="mostrarLens.set(false); lensTransform.set('')"
                     (mousemove)="onZoomMove($event)"
                     (touchstart)="onTouchStart($event)"
                     (touchmove)="onTouchMove($event)"
                     (touchend)="onTouchEnd()">
                  @if (imagenSeleccionada()) {
                    <img
                      [src]="imagenSeleccionada() | safeUrl"
                      [alt]="prod.nombre"
                      class="w-full h-80 md:h-96 object-cover transition-transform duration-200"
                    />
                    <!-- Lens overlay -->
                    @if (mostrarLens()) {
                      <div
                        class="absolute inset-0 pointer-events-none z-10 border-2 border-blue-400 rounded-lg overflow-hidden"
                        [style.transform]="lensTransform()"
                      >
                        <img
                          [src]="imagenSeleccionada() | safeUrl"
                          [alt]="prod.nombre"
                          class="w-full h-80 md:h-96 object-cover scale-[2.5] -translate-x-[25%] -translate-y-[25%]"
                          [style.transform]="imagenLensTransform()"
                        />
                      </div>
                    }
                  } @else {
                    <div class="w-full h-80 md:h-96 bg-gray-100 rounded-lg flex items-center justify-center">
                      <span class="text-7xl">📦</span>
                    </div>
                  }
                </div>
              </div>
            </div>

            <!-- Info del producto -->
            <div class="p-6 space-y-4">
              <div>
                @if (prod.categoria) {
                  <span class="text-sm text-blue-600 font-medium">{{ prod.categoria }}</span>
                }
                <h1 class="text-3xl font-bold text-gray-800 mt-2">{{ prod.nombre }}</h1>
              </div>

              <!-- Calificación -->
              @if (prod.calificacion) {
                <div class="flex items-center gap-2">
                  <div class="flex items-center">
                    @for (estrella of [1,2,3,4,5]; track estrella) {
                      <svg
                        [class.text-yellow-400]="estrella <= prod.calificacion!"
                        [class.text-gray-300]="estrella > prod.calificacion!"
                        class="w-5 h-5"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                    }
                  </div>
                  <span class="text-gray-600">{{ prod.calificacion }} @if (prod.resenas) { ({{ prod.resenas.length }} {{ 'catalog.detail.reviewsCount' | trans:{count: prod.resenas.length} }}) }</span>
                </div>
              }

              <div class="text-4xl font-bold text-blue-600">
                {{ prod.precio | cupCurrency:(prod.currency || 'CUP') }}
              </div>

              <!-- Stock y entrega estimada -->
              <div class="flex items-center gap-2 text-sm">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                </svg>
                <span [class.text-green-600]="prod.stock > 0" [class.text-red-600]="prod.stock === 0">
                  {{ prod.stock > 0 ? prod.stock + ' ' + ('catalog.detail.inStock' | trans) : ('catalog.detail.outOfStock' | trans) }}
                </span>
              </div>

              @if (prod.stock > 0) {
                <div class="flex items-center gap-2 text-sm text-gray-600">
                  <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span [innerHTML]="'catalog.detail.estimatedDelivery' | trans | safeHtml"></span>
                </div>
              }

              <!-- Selector de cantidad -->
              @if (prod.stock > 0) {
                <div class="flex items-center gap-4">
                  <span id="cantidad-etiqueta" class="text-gray-700 font-medium">{{ 'catalog.detail.quantity' | trans }}</span>
                  <div class="flex items-center border border-gray-300 rounded-lg" role="group" aria-labelledby="cantidad-etiqueta">
                    <button
                      (click)="decrementar()"
                      [disabled]="cantidad() <= 1"
                      class="px-3 py-2 disabled:opacity-50 hover:bg-gray-100 cursor-pointer bg-transparent border-none text-base"
                    >−</button>
                    <span class="px-4 py-2 border-x border-gray-300">{{ cantidad() }}</span>
                    <button
                      (click)="incrementar()"
                      [disabled]="cantidad() >= prod.stock"
                      class="px-3 py-2 disabled:opacity-50 hover:bg-gray-100 cursor-pointer bg-transparent border-none text-base"
                    >+</button>
                  </div>
                </div>

                <!-- Botones de acción -->
                <div class="flex gap-3">
                  <button
                    (click)="agregarAlCarrito(prod)"
                    class="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg transition-colors cursor-pointer border-none"
                  >
                    {{ 'catalog.detail.addToCart' | trans }}
                  </button>
                  <button
                    (click)="comprarAhora(prod)"
                    class="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-medium py-3 px-4 rounded-lg transition-colors cursor-pointer border-none"
                  >
                    {{ 'catalog.detail.buyNow' | trans }}
                  </button>
                  <button
                    (click)="toggleWishlist(prod)"
                    class="py-3 px-4 rounded-lg transition-colors cursor-pointer border-none"
                    [class.text-red-500]="cartService.enWishlist(prod.id)"
                    [class.text-gray-400]="!cartService.enWishlist(prod.id)"
                    [class.bg-white]="true"
                    [class.border]="true"
                    [class.border-gray-300]="!cartService.enWishlist(prod.id)"
                    [class.border-red-300]="cartService.enWishlist(prod.id)"
                    [title]="cartService.enWishlist(prod.id) ? ('catalog.detail.removeFromWishlist' | trans) : ('catalog.detail.addToWishlist' | trans)"
                  >
                    <svg class="w-6 h-6 inline-block" [attr.fill]="cartService.enWishlist(prod.id) ? 'currentColor' : 'none'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                    </svg>
                  </button>
                </div>
              }

              <!-- Compartir -->
              <div class="flex items-center gap-3 pt-2">
                <span class="text-sm text-gray-500">{{ 'catalog.detail.share' | trans }}</span>
                <button
                  type="button"
                  (click)="compartirWhatsApp(prod)"
                  class="inline-flex items-center gap-1.5 text-sm text-green-600 hover:text-green-700 font-medium cursor-pointer bg-transparent border-none"
                >
                  <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                  </svg>
                  WhatsApp
                </button>
                <button
                  type="button"
                  (click)="compartirTelegram(prod)"
                  class="inline-flex items-center gap-1.5 text-sm text-blue-500 hover:text-blue-600 font-medium cursor-pointer bg-transparent border-none"
                >
                  <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M11.944 0A12 12 0 000 12a12 12 0 0012 12 12 12 0 0012-12A12 12 0 0012 0a12 12 0 00-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 01.171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.479.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
                  </svg>
                  Telegram
                </button>
                <button
                  type="button"
                  (click)="copiarEnlace(prod)"
                  class="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 font-medium cursor-pointer bg-transparent border-none"
                >
                  <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                  </svg>
                  {{ 'catalog.detail.copyLink' | trans }}
                </button>
              </div>
            </div>
          </div>

          <!-- Pestañas -->
          <div class="border-t border-gray-200">
            <div class="flex border-b border-gray-200">
              @for (tab of tabs; track tab.id) {
                <button
                  type="button"
                  (click)="tabActiva.set(tab.id)"
                  class="px-6 py-3 text-sm font-medium border-b-2 transition-colors cursor-pointer bg-transparent border-x-0 border-t-0"
                  [class.border-blue-600]="tabActiva() === tab.id"
                  [class.text-blue-600]="tabActiva() === tab.id"
                  [class.border-transparent]="tabActiva() !== tab.id"
                  [class.text-gray-500]="tabActiva() !== tab.id"
                  [class.hover:text-gray-700]="tabActiva() !== tab.id"
                >
                  {{ tab.labelKey | trans }}
                </button>
              }
            </div>

            <!-- Contenido de pestañas -->
            <div class="p-6">
              <!-- Descripción -->
              @if (tabActiva() === 'descripcion') {
                <div class="prose max-w-none text-gray-700">
                  <p>{{ prod.descripcion }}</p>
                </div>
              }

              <!-- Especificaciones -->
              @if (tabActiva() === 'especificaciones') {
                @if (prod.especificaciones && ObjectKeys(prod.especificaciones).length > 0) {
                  <div class="max-w-xl">
                    <table class="w-full">
                      @for (key of ObjectKeys(prod.especificaciones); track key) {
                        <tr class="border-b border-gray-100">
                          <td class="py-2 pr-4 font-medium text-gray-700 w-1/3">{{ key }}</td>
                          <td class="py-2 text-gray-600">{{ prod.especificaciones![key] }}</td>
                        </tr>
                      }
                    </table>
                  </div>
                } @else {
                  <p class="text-gray-500 text-center py-4">{{ 'catalog.detail.noSpecs' | trans }}</p>
                }
              }

              <!-- Reseñas -->
              @if (tabActiva() === 'resenas') {
                <div class="space-y-6">
                  <!-- Formulario para dejar reseña -->
                  @if (authService.autenticado()) {
                    <div class="bg-gray-50 rounded-lg p-4">
                      <h3 class="font-semibold text-gray-800 mb-3">{{ 'catalog.detail.leaveReview' | trans }}</h3>
                      <form (ngSubmit)="enviarResena(prod.id)" class="space-y-3">
                        <div class="flex items-center gap-2">
                          <span class="text-sm text-gray-600">{{ 'catalog.detail.ratingLabel' | trans }}</span>
                          <div class="flex">
                            @for (estrella of [1,2,3,4,5]; track estrella) {
                              <button
                                type="button"
                                (click)="nuevaCalificacion.set(estrella)"
                                class="cursor-pointer bg-transparent border-none p-0"
                              >
                                <svg
                                  [class.text-yellow-400]="estrella <= (nuevaCalificacion() ?? 0)"
                                  [class.text-gray-300]="estrella > (nuevaCalificacion() ?? 0)"
                                  class="w-6 h-6"
                                  fill="currentColor"
                                  viewBox="0 0 20 20"
                                >
                                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                                </svg>
                              </button>
                            }
                          </div>
                        </div>
                        <textarea
                          [(ngModel)]="nuevoComentario"
                          name="comentario"
                          rows="3"
                          required
                          class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                          [placeholder]="'catalog.detail.reviewPlaceholder' | trans"
                        ></textarea>
                        <button
                          type="submit"
                          [disabled]="!nuevaCalificacion() || !nuevoComentario"
                          class="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors cursor-pointer border-none text-sm"
                        >
                          {{ 'catalog.detail.publishReview' | trans }}
                        </button>
                      </form>
                    </div>
                  } @else {
                    <div class="bg-blue-50 rounded-lg p-4 text-center">
                      <p class="text-sm text-blue-700">
                        <a routerLink="/auth" class="font-medium underline no-underline text-blue-700">{{ 'catalog.detail.loginToReview' | trans }}</a> {{ 'catalog.detail.loginToReviewSuffix' | trans }}
                      </p>
                    </div>
                  }

                  <!-- Lista de reseñas existentes -->
                  @if (prod.resenas && prod.resenas.length > 0) {
                    <div class="space-y-4">
                      @for (resena of prod.resenas; track resena.id) {
                        <div class="bg-gray-50 rounded-lg p-4">
                          <div class="flex items-center justify-between mb-2">
                            <span class="font-medium text-gray-800">{{ resena.nombreUsuario }}</span>
                            <span class="text-sm text-gray-500">{{ resena.createdAt | date:'mediumDate' }}</span>
                          </div>
                          <div class="flex items-center mb-2">
                            @for (e of [1,2,3,4,5]; track e) {
                              <svg
                                [class.text-yellow-400]="e <= resena.calificacion"
                                [class.text-gray-300]="e > resena.calificacion"
                                class="w-4 h-4"
                                fill="currentColor"
                                viewBox="0 0 20 20"
                              >
                                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                              </svg>
                            }
                          </div>
                          <p class="text-gray-600">{{ resena.comentario }}</p>
                        </div>
                      }
                    </div>
                  } @else {
                    <p class="text-gray-500 text-center py-4">{{ 'catalog.detail.noReviews' | trans }}</p>
                  }
                </div>
              }
            </div>
          </div>
        </div>

        <!-- Productos relacionados -->
        @if (productosRelacionados().length > 0) {
          <div class="bg-white rounded-lg shadow-lg p-6">
            <h2 class="text-2xl font-bold text-gray-800 mb-4">{{ 'catalog.detail.relatedProducts' | trans }}</h2>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
              @for (rel of productosRelacionados(); track rel.id) {
                <a [routerLink]="['/catalog', rel.id]" class="block bg-gray-50 rounded-lg overflow-hidden hover:shadow-md transition-shadow no-underline">
                  @if (rel.imagen) {
                    <img loading="lazy" [src]="rel.imagen | safeUrl" [alt]="rel.nombre" class="w-full h-32 object-cover" />
                  } @else {
                    <div class="w-full h-32 bg-gray-100 flex items-center justify-center">
                      <span class="text-3xl">📦</span>
                    </div>
                  }
                  <div class="p-3">
                    <h3 class="text-sm font-semibold text-gray-800 truncate">{{ rel.nombre }}</h3>
                    <p class="text-lg font-bold text-blue-600 mt-1">{{ rel.precio | cupCurrency }}</p>
                  </div>
                </a>
              }
            </div>
          </div>
        }
      </div>
    } @else {
      <div class="flex justify-center items-center min-h-[60vh]">
        <div class="text-center">
          <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p class="mt-4 text-gray-600">{{ 'catalog.detail.loadingProduct' | trans }}</p>
        </div>
      </div>
    }
  `,
})
export class ProductDetailComponent {
  private readonly productService = inject(ProductService);
  readonly cartService = inject(CartService);
  private readonly toastr = inject(ToastrService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly authService = inject(AuthService);
  private readonly reviewService = inject(ReviewService);
  private readonly seoService = inject(SeoService);
  private readonly t = inject(TranslationService);

  readonly producto = this.productService.productoSeleccionado;
  // Auto‑select first image when product loads
  readonly mostrarLens = signal(false);
  readonly lensTransform = signal<string>('');
  readonly imagenLensTransform = signal<string>('');
  @ViewChild('zoomContainer') zoomContainer?: ElementRef<HTMLDivElement>;
  readonly cantidad = signal(1);
  readonly nuevaCalificacion = signal<number | null>(null);
  readonly nuevoComentario = signal<string>('');
  readonly tabActiva = signal<'descripcion' | 'especificaciones' | 'resenas'>('descripcion');
  readonly imagenSeleccionada = signal<string | null>(null);

  readonly tabs = [
    { id: 'descripcion' as const, labelKey: 'catalog.detail.tabDescription' },
    { id: 'especificaciones' as const, labelKey: 'catalog.detail.tabSpecs' },
    { id: 'resenas' as const, labelKey: 'catalog.detail.tabReviews' },
  ];

  readonly todasLasImagenes = computed(() => {
    const prod = this.producto();
    if (!prod) return [];
    const imgs: string[] = [];
    if (prod.imagen) imgs.push(prod.imagen);
    if (prod.imagenes && prod.imagenes.length > 0) {
      for (const img of prod.imagenes) {
        if (img && !imgs.includes(img)) imgs.push(img);
      }
    }
    return imgs;
  });

  readonly productosRelacionados = computed(() => {
    const prod = this.producto();
    if (!prod) return [];
    return this.productService.productos()
      .filter(p => p.id !== prod.id && p.categoria === prod.categoria && p.stock > 0)
      .slice(0, 4);
  });

  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = Number(params.get('id'));
      if (id) {
        this.imagenSeleccionada.set(null);
        this.cantidad.set(1);
        this.tabActiva.set('descripcion');
        this.productService.obtenerProducto(id);
      }
    });

    // Auto‑select first image when product data arrives
    effect(() => {
      const prod = this.producto();
      if (prod) {
        const imgs = this.todasLasImagenes();
        if (imgs.length) {
          this.imagenSeleccionada.set(imgs[0]);
        }
        this.seoService.set({ title: prod.nombre, description: prod.descripcion, image: prod.imagen || undefined });
      }
    });
  }

  onZoomMove(event: MouseEvent): void {
    if (!this.zoomContainer?.nativeElement) return;
    const rect = this.zoomContainer.nativeElement.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const percentX = (x / rect.width) * 100;
    const percentY = (y / rect.height) * 100;
    this.lensTransform.set(`translate(${percentX}% , ${percentY}%)`);
    this.imagenLensTransform.set(`translate(-${percentX}% , -${percentY}%)`);
  }

  onTouchStart(event: TouchEvent): void {
    event.preventDefault();
    this.mostrarLens.set(true);
    this.actualizarZoomDesdeTouch(event);
  }

  onTouchMove(event: TouchEvent): void {
    event.preventDefault();
    this.actualizarZoomDesdeTouch(event);
  }

  onTouchEnd(): void {
    this.mostrarLens.set(false);
    this.lensTransform.set('');
  }

  private actualizarZoomDesdeTouch(event: TouchEvent): void {
    if (!this.zoomContainer?.nativeElement || !event.touches.length) return;
    const touch = event.touches[0];
    const rect = this.zoomContainer.nativeElement.getBoundingClientRect();
    const x = touch.clientX - rect.left;
    const y = touch.clientY - rect.top;
    const percentX = (x / rect.width) * 100;
    const percentY = (y / rect.height) * 100;
    this.lensTransform.set(`translate(${percentX}% , ${percentY}%)`);
    this.imagenLensTransform.set(`translate(-${percentX}% , -${percentY}%)`);
  }

  ObjectKeys(obj: Record<string, string>): string[] {
    return Object.keys(obj);
  }

  seleccionarImagen(img: string): void {
    this.imagenSeleccionada.set(img);
  }

  incrementar(): void {
    const prod = this.producto();
    if (prod && this.cantidad() < prod.stock) {
      this.cantidad.update((q) => q + 1);
    }
  }

  decrementar(): void {
    if (this.cantidad() > 1) {
      this.cantidad.update((q) => q - 1);
    }
  }

  agregarAlCarrito(producto: Producto): void {
    this.cartService.agregar(producto, this.cantidad());
    this.toastr.exito(this.t.translate('catalog.list.addedToCart', { name: producto.nombre }));
    this.cantidad.set(1);
  }

  comprarAhora(producto: Producto): void {
    this.cartService.agregar(producto, this.cantidad());
    this.router.navigate(['/checkout']);
  }

  toggleWishlist(producto: Producto): void {
    this.cartService.toggleWishlist(producto);
    if (this.cartService.enWishlist(producto.id)) {
      this.toastr.exito(this.t.translate('catalog.detail.addToWishlist', { name: producto.nombre }));
    } else {
      this.toastr.info(this.t.translate('catalog.detail.removeFromWishlist', { name: producto.nombre }));
    }
  }

  compartirWhatsApp(prod: Producto): void {
    const texto = encodeURIComponent(`¡Mira este producto! ${prod.nombre} - ${prod.precio} CUP`);
    const url = encodeURIComponent(window.location.href);
    window.open(`https://wa.me/?text=${texto}%0A${url}`, '_blank');
  }

  compartirTelegram(prod: Producto): void {
    const url = encodeURIComponent(window.location.href);
    const texto = encodeURIComponent(`¡Mira este producto! ${prod.nombre}`);
    window.open(`https://t.me/share/url?url=${url}&text=${texto}`, '_blank');
  }

  copiarEnlace(prod: Producto): void {
    navigator.clipboard.writeText(window.location.href).then(() => {
      this.toastr.exito(this.t.translate('catalog.detail.copiedLink'));
    }).catch(() => {
      this.toastr.error(this.t.translate('catalog.detail.copyLink'));
    });
  }

  enviarResena(productId: number): void {
    const calificacion = this.nuevaCalificacion();
    const comentario = this.nuevoComentario();
    if (!calificacion || !comentario) return;
    const payload = {
      productId,
      calificacion,
      comentario,
    };
    this.reviewService.crearResena(payload).subscribe({
      next: () => {
        this.toastr.exito(this.t.translate('catalog.detail.reviewThanks'));
        this.nuevaCalificacion.set(null);
        this.nuevoComentario.set('');
        this.productService.obtenerProducto(productId);
      },
      error: (err) => {
        console.error('Error al publicar reseña', err);
        this.toastr.error(this.t.translate('catalog.detail.reviewError'));
      },
    });
  }
}
