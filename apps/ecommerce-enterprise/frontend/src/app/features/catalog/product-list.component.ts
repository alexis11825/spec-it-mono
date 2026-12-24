import { Component, ChangeDetectionStrategy, inject, effect, ChangeDetectorRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ProductService, Producto } from '../../core/services/product.service';
import { AuthService } from '../../core/services/auth.service';
import { CartService } from '../../core/services/cart.service';
import { CupCurrencyPipe } from '../../shared/pipes/currency.pipe';
import { SafeUrlPipe } from '../../shared/pipes/safe-url.pipe';
import { ToastrService } from '../../core/services/toastr.service';
import { IProducto, EtiquetaProducto } from '../../core/interfaces';
import { SeoService } from '../../core/services/seo.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { TransPipe } from '../../core/i18n';
import { TranslationService } from '../../core/i18n';
import { ProductCardComponent } from '../../shared/components/product-card.component';

@Component({
  selector: 'app-product-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, FormsModule, CupCurrencyPipe, SafeUrlPipe, TransPipe, ProductCardComponent],
  template: `
    <div class="space-y-6">
      <!-- Breadcrumb -->
      <nav class="flex items-center text-sm text-gray-500 gap-1">
        <a routerLink="/catalog" class="hover:text-blue-600 transition-colors">{{ 'catalog.list.breadcrumbHome' | trans }}</a>
        <span class="mx-1">/</span>
        @if (categoriaSeleccionada) {
          <span class="text-gray-800 font-medium">{{ categoriaSeleccionada }}</span>
        } @else {
          <span class="text-gray-800 font-medium">{{ 'catalog.list.breadcrumbCatalog' | trans }}</span>
        }
      </nav>

      <!-- Encabezado -->
      <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 class="text-3xl font-bold text-gray-800">{{ 'catalog.list.title' | trans }}</h1>
          <p class="text-sm text-gray-500 mt-1">
            {{ 'catalog.list.showing' | trans:{shown: productosOrdenados().length, total: productService.totalProductos()} }}
          </p>
        </div>

        <!-- Búsqueda y ordenar -->
        <div class="flex flex-col sm:flex-row gap-3">
          <div class="relative">
            <input
              type="text"
              [(ngModel)]="terminoBusqueda"
              (input)="alBuscar()"
              [placeholder]="'catalog.list.searchPlaceholder' | trans"
              class="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <svg class="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>

          <select
            [(ngModel)]="ordenarPor"
            (change)="alFiltrar()"
            class="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="newest">{{ 'catalog.list.sortNewest' | trans }}</option>
            <option value="price-asc">{{ 'catalog.list.sortPriceAsc' | trans }}</option>
            <option value="price-desc">{{ 'catalog.list.sortPriceDesc' | trans }}</option>
            <option value="rating">{{ 'catalog.list.sortRating' | trans }}</option>
          </select>
        </div>
      </div>

      <!-- Filtros -->
      <div class="bg-white rounded-lg shadow-sm border border-gray-100 p-4">
        <div class="flex flex-col md:flex-row md:items-end gap-4 flex-wrap">
          <!-- Categoría -->
          <div class="flex flex-col gap-1">
            <label for="catalogo-categoria" class="text-xs font-medium text-gray-600">{{ 'catalog.list.category' | trans }}</label>
            <select
              id="catalogo-categoria"
              [(ngModel)]="categoriaSeleccionada"
              (change)="alFiltrar()"
              class="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">{{ 'catalog.list.allCategories' | trans }}</option>
              @for (cat of categorias; track cat) {
                <option [value]="cat">{{ cat }}</option>
              }
            </select>
          </div>

          <!-- Precio mínimo -->
          <div class="flex flex-col gap-1">
            <label for="catalogo-precio-min" class="text-xs font-medium text-gray-600">{{ 'catalog.list.priceMin' | trans }}</label>
            <input
              id="catalogo-precio-min"
              type="number"
              [ngModel]="precioMin"
              (ngModelChange)="onPrecioMinChange($event)"
              [placeholder]="rangoPrecios.min.toString()"
              min="0"
              class="w-28 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <!-- Precio máximo -->
          <div class="flex flex-col gap-1">
            <label for="catalogo-precio-max" class="text-xs font-medium text-gray-600">{{ 'catalog.list.priceMax' | trans }}</label>
            <input
              id="catalogo-precio-max"
              type="number"
              [ngModel]="precioMax"
              (ngModelChange)="onPrecioMaxChange($event)"
              [placeholder]="rangoPrecios.max.toString()"
              min="0"
              class="w-28 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <!-- Solo disponibles -->
          <div class="flex items-center gap-2 pb-1">
            <input
              id="catalogo-solo-disponibles"
              type="checkbox"
              [(ngModel)]="soloDisponibles"
              (change)="alFiltrarDisponibilidad()"
              class="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
            />
            <label for="catalogo-solo-disponibles" class="text-sm text-gray-700 cursor-pointer select-none">
              {{ 'catalog.list.onlyAvailable' | trans }}
            </label>
          </div>

          <!-- Limpiar filtros -->
          @if (hayFiltrosActivos()) {
            <button
              (click)="limpiarFiltros()"
              class="text-sm text-red-500 hover:text-red-700 underline pb-1 cursor-pointer bg-transparent border-none"
            >
              {{ 'catalog.list.clearFilters' | trans }}
            </button>
          }
        </div>
      </div>

      <!-- Estado de carga -->
      @if (productService.cargando()) {
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          @for (i of [1,2,3,4,5,6,7,8]; track i) {
            <div class="bg-white rounded-lg shadow-md p-4 animate-pulse">
              <div class="bg-gray-200 h-48 rounded-lg mb-4"></div>
              <div class="bg-gray-200 h-4 rounded w-3/4 mb-2"></div>
              <div class="bg-gray-200 h-4 rounded w-1/2"></div>
            </div>
          }
        </div>
      } @else {
        <!-- Grilla de productos con nuevo ProductCard -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          @for (producto of productosOrdenados(); track producto.id) {
            <app-product-card
              [producto]="producto"
              (agregarCarrito)="agregarAlCarrito(producto)"
              (toggleWishlist)="toggleWishlist(producto)"
              (abrirVista)="abrirVistaRapida(producto)"
              [enWishlist]="cartService.enWishlist(producto.id)"
            />
          } @empty {
            <p class="col-span-full text-center text-gray-400 mt-8">{{ 'catalog.list.noProducts' | trans }}</p>
          }
        </div>

        <!-- Paginación -->
        @if (productService.totalPaginas() > 1) {
          <div class="flex flex-col sm:flex-row items-center justify-between gap-4 mt-8">
            <div class="flex items-center gap-2">
              <label for="catalogo-por-pagina" class="text-sm text-gray-600">{{ 'catalog.list.productsPerPage' | trans }}</label>
              <select
                id="catalogo-por-pagina"
                [ngModel]="porPaginaSeleccionado"
                (ngModelChange)="cambiarPorPagina($event)"
                class="px-2 py-1 border border-gray-300 rounded text-sm"
              >
                <option [value]="8">8</option>
                <option [value]="12">12</option>
                <option [value]="24">24</option>
                <option [value]="48">48</option>
              </select>
            </div>

            <div class="flex items-center gap-1">
              <button
                (click)="cambiarPagina(1)"
                [disabled]="productService.paginaActual() === 1"
                class="px-3 py-2 rounded border border-gray-300 text-sm hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer bg-white"
              >
                &laquo;
              </button>
              <button
                (click)="cambiarPagina(productService.paginaActual() - 1)"
                [disabled]="productService.paginaActual() === 1"
                class="px-3 py-2 rounded border border-gray-300 text-sm hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer bg-white"
              >
                &lsaquo;
              </button>

              @for (p of paginasVisibles(); track p) {
                <button
                  (click)="cambiarPagina(p)"
                  class="px-3 py-2 rounded border text-sm cursor-pointer"
                  [ngClass]="p === productService.paginaActual()
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'border-gray-300 hover:bg-gray-50 bg-white'"
                >
                  {{ p }}
                </button>
              }

              <button
                (click)="cambiarPagina(productService.paginaActual() + 1)"
                [disabled]="productService.paginaActual() === productService.totalPaginas()"
                class="px-3 py-2 rounded border border-gray-300 text-sm hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer bg-white"
              >
                &rsaquo;
              </button>
              <button
                (click)="cambiarPagina(productService.totalPaginas())"
                [disabled]="productService.paginaActual() === productService.totalPaginas()"
                class="px-3 py-2 rounded border border-gray-300 text-sm hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer bg-white"
              >
                &raquo;
              </button>
            </div>
          </div>
        }
      }

      <!-- Modal Vista rápida -->
      @if (productoVistaRapida()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
          role="dialog" aria-modal="true" [attr.aria-label]="'catalog.detail.quickView' | trans"
          (click)="$event.target === $event.currentTarget && cerrarVistaRapida()"
          (keydown.escape)="cerrarVistaRapida()"
        >
          <div
            class="bg-white rounded-2xl shadow-2xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-auto"
          >
            <div class="flex flex-col md:flex-row">
              <!-- Imagen ampliada -->
              <div class="md:w-3/5 bg-gray-50 flex items-center justify-center p-6 rounded-t-2xl md:rounded-l-2xl md:rounded-tr-none">
                @if (imagenProducto(productoVistaRapida()!)) {
                  <img loading="lazy" [src]="imagenProducto(productoVistaRapida()!) | safeUrl" [alt]="productoVistaRapida()!.nombre" class="w-full h-72 md:h-[26rem] object-contain" />
                } @else {
                  <span class="text-7xl">📦</span>
                }
              </div>

              <!-- Detalles -->
              <div class="md:w-2/5 p-6 flex flex-col gap-3">
                <div class="flex items-start justify-between">
                  <h2 class="text-xl font-bold text-gray-800">{{ productoVistaRapida()!.nombre }}</h2>
                  <button
                    (click)="cerrarVistaRapida()"
                    class="text-gray-400 hover:text-gray-600 cursor-pointer bg-transparent border-none text-2xl leading-none"
                  >
                    &times;
                  </button>
                </div>

                @if (productoVistaRapida()!.etiqueta) {
                  <span
                    class="self-start px-2 py-1 text-xs font-bold rounded-full"
                    [ngClass]="claseEtiqueta(productoVistaRapida()!.etiqueta!)"
                  >
                    {{ textoEtiqueta(productoVistaRapida()!.etiqueta!) }}
                  </span>
                }

                <p class="text-gray-600 text-sm leading-relaxed">{{ productoVistaRapida()!.descripcion }}</p>

                <!-- Características -->
                @if (productoVistaRapida()!.categoria || especificacionesProducto(productoVistaRapida()!).length > 0) {
                  <div class="border-t border-gray-100 pt-3">
                    <h3 class="text-sm font-semibold text-gray-700 mb-2">{{ 'catalog.detail.tabSpecs' | trans }}</h3>
                    <dl class="grid grid-cols-1 gap-1 text-sm">
                      @if (productoVistaRapida()!.categoria) {
                        <div class="flex justify-between gap-2">
                          <dt class="text-gray-500">{{ 'catalog.list.category' | trans }}</dt>
                          <dd class="text-gray-800 font-medium text-right">{{ productoVistaRapida()!.categoria }}</dd>
                        </div>
                      }
                      @for (spec of especificacionesProducto(productoVistaRapida()!); track spec[0]) {
                        <div class="flex justify-between gap-2">
                          <dt class="text-gray-500">{{ spec[0] }}</dt>
                          <dd class="text-gray-800 font-medium text-right">{{ spec[1] }}</dd>
                        </div>
                      }
                    </dl>
                  </div>
                }

                <div class="flex items-center gap-3">
                  <span class="text-3xl font-bold text-blue-600">
                    {{ productoVistaRapida()!.precio | cupCurrency }}
                  </span>
                  @if (productoVistaRapida()!.calificacion) {
                    <div class="flex items-center">
                      <svg class="w-5 h-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                      <span class="ml-1 text-sm text-gray-600">{{ productoVistaRapida()!.calificacion }}</span>
                    </div>
                  }
                </div>

                <!-- Disponibilidad en modal -->
                <div>
                  @if (stockProducto(productoVistaRapida()!) <= 0) {
                    <span class="text-sm px-3 py-1 rounded bg-red-50 text-red-700 font-medium">{{ 'catalog.list.notAvailable' | trans }}</span>
                  } @else if (stockProducto(productoVistaRapida()!) <= 5) {
                    <span class="text-sm px-3 py-1 rounded bg-amber-50 text-amber-700 font-medium">
                      @if (stockProducto(productoVistaRapida()!) === 1) {
                        {{ 'catalog.list.lastUnit' | trans }}
                      } @else {
                        {{ 'catalog.list.remainingUnits' | trans:{count: stockProducto(productoVistaRapida()!)} }}
                      }
                    </span>
                  } @else {
                    <span class="text-sm px-3 py-1 rounded bg-green-50 text-green-700 font-medium">{{ 'catalog.list.inStock' | trans }}</span>
                  }
                </div>

                <div class="mt-auto flex gap-3 pt-4">
                  <button
                    (click)="agregarAlCarrito(productoVistaRapida()!)"
                    [disabled]="stockProducto(productoVistaRapida()!) <= 0"
                    class="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-3 px-4 rounded-lg transition-colors cursor-pointer border-none"
                  >
                    {{ 'catalog.list.addToCart' | trans }}
                  </button>
                  <a
                    [routerLink]="['/catalog', productoVistaRapida()!.id]"
                    (click)="cerrarVistaRapida()"
                    class="flex-1 text-center border border-blue-600 text-blue-600 hover:bg-blue-50 font-medium py-3 px-4 rounded-lg transition-colors no-underline"
                  >
                    {{ 'catalog.list.viewDetail' | trans }}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class ProductListComponent {
  readonly productService = inject(ProductService);
  readonly cartService = inject(CartService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);
  private readonly analytics = inject(AnalyticsService);

  terminoBusqueda = '';
  categoriaSeleccionada = '';
  ordenarPor = 'newest';
  precioMin: number | null = null;
  precioMax: number | null = null;
  soloDisponibles = false;
  porPaginaSeleccionado = 12;

  get categorias(): string[] {
    const cats = this.productService.categorias();
    return cats.length > 0 ? cats : ['Electrónica', 'Ropa', 'Hogar y Cocina', 'Deportes', 'Accesorios', 'Alimentos'];
  }

  get rangoPrecios() {
    return this.productService.rangoPrecios();
  }

  get productoVistaRapida() {
    return this.productService.productoVistaRapida;
  }

  constructor() {
    inject(SeoService).set({ title: 'Catálogo', description: 'Explora nuestro catálogo de productos — Electrónica, Accesorios y más.' });
    this.productService.cargarProductos();

    // Etapa "visita" del embudo de conversión (una vez por sesión)
    this.analytics.registrar('visit', { unaPorSesion: true });
    const cd = inject(ChangeDetectorRef);

    effect(() => {
      this.productService.productos();
      cd.detectChanges();
    });
    effect(() => {
      this.productService.cargando();
      cd.detectChanges();
    });
    effect(() => {
      this.productService.productoVistaRapida();
      cd.detectChanges();
    });
  }

  productosOrdenados(): Producto[] {
    const lista = [...this.productService.productosPaginados()];
    const orden = this.ordenarPor;

    if (orden === 'price-asc') {
      lista.sort((a, b) => a.precio - b.precio);
    } else if (orden === 'price-desc') {
      lista.sort((a, b) => b.precio - a.precio);
    } else if (orden === 'rating') {
      lista.sort((a, b) => (b.calificacion ?? 0) - (a.calificacion ?? 0));
    }
    return lista;
  }

  stockProducto(producto: Producto): number {
    return producto.stockDisponible ?? producto.stock;
  }

  imagenProducto(producto: Producto): string | undefined {
    return producto.imagen ?? producto.imagenes?.[0];
  }

  especificacionesProducto(producto: Producto): [string, string][] {
    return Object.entries(producto.especificaciones ?? {});
  }

  agregarAlCarrito(producto: Producto): void {
    this.cartService.agregar(producto);
    this.toastr.exito(this.t.translate('catalog.list.addedToCart', { name: producto.nombre }));
  }

  toggleWishlist(producto: Producto): void {
    this.cartService.toggleWishlist(producto);
    if (this.cartService.enWishlist(producto.id)) {
      this.toastr.exito(this.t.translate('catalog.list.addedToWishlist', { name: producto.nombre }));
    }
  }

  alBuscar(): void {
    this.productService.buscar(this.terminoBusqueda);
  }

  alFiltrar(): void {
    this.productService.filtrarCategoria(this.categoriaSeleccionada || null);
    this.productService.buscar(this.terminoBusqueda);
    this.productService.filtrarPrecio(this.precioMin, this.precioMax);
  }

  alFiltrarDisponibilidad(): void {
    this.productService.filtrarDisponibilidad(this.soloDisponibles);
  }

  onPrecioMinChange(valor: number | null): void {
    this.precioMin = valor;
    this.productService.filtrarPrecio(this.precioMin, this.precioMax);
  }

  onPrecioMaxChange(valor: number | null): void {
    this.precioMax = valor;
    this.productService.filtrarPrecio(this.precioMin, this.precioMax);
  }

  hayFiltrosActivos(): boolean {
    return !!(
      this.categoriaSeleccionada ||
      this.terminoBusqueda ||
      this.precioMin !== null ||
      this.precioMax !== null ||
      this.soloDisponibles
    );
  }

  limpiarFiltros(): void {
    this.categoriaSeleccionada = '';
    this.terminoBusqueda = '';
    this.precioMin = null;
    this.precioMax = null;
    this.soloDisponibles = false;
    this.productService.filtrarCategoria(null);
    this.productService.buscar('');
    this.productService.filtrarPrecio(null, null);
    this.productService.filtrarDisponibilidad(false);
  }

  abrirVistaRapida(producto: Producto): void {
    this.productService.abrirVistaRapida(producto);
  }

  cerrarVistaRapida(): void {
    this.productService.cerrarVistaRapida();
  }

  cambiarPagina(pagina: number): void {
    this.productService.cambiarPagina(pagina);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cambiarPorPagina(cantidad: number): void {
    this.porPaginaSeleccionado = cantidad;
    this.productService.cambiarPorPagina(cantidad);
  }

  paginasVisibles(): number[] {
    const actual = this.productService.paginaActual();
    const total = this.productService.totalPaginas();
    const paginas: number[] = [];
    let inicio = Math.max(1, actual - 2);
    const fin = Math.min(total, inicio + 4);
    inicio = Math.max(1, fin - 4);
    for (let i = inicio; i <= fin; i++) {
      paginas.push(i);
    }
    return paginas;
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
      oferta: 'bg-red-500 text-white',
      nuevo: 'bg-emerald-500 text-white',
      popular: 'bg-blue-500 text-white',
    };
    return map[etiqueta];
  }
}
