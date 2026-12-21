import { Component, ChangeDetectionStrategy, inject, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { ProductService } from '../../core/services/product.service';
import { SeoService } from '../../core/services/seo.service';
import { ProductCardComponent } from '../../shared/components/product-card.component';

@Component({
  selector: 'app-home',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, ProductCardComponent],
  template: `
    <!-- Hero Section -->
    <div class="relative bg-gradient-to-r from-blue-600 to-blue-800 text-white overflow-hidden">
      <div class="absolute inset-0 opacity-20 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAiIGhlaWdodD0iMjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGNpcmNsZSBjeD0iMiIgY3k9IjIiIHI9IjIiIGZpbGw9IndoaXRlIi8+PC9zdmc+')]"></div>
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 md:py-28">
        <div class="text-center">
          <h1 class="text-4xl md:text-5xl font-bold mb-6 tracking-tight leading-tight">
            Tecnología que Simplifica tu Vida
          </h1>
          <p class="text-xl md:text-2xl text-blue-100 mb-8 max-w-3xl mx-auto">
            Encuentra lo mejor en equipos informáticos y accesorios de Cuba. Calidad garantizada y envío a todo el país.
          </p>
          <div class="flex flex-col sm:flex-row gap-4 justify-center">
            <a routerLink="/catalog" class="px-8 py-4 bg-white text-blue-600 rounded-lg font-bold text-lg hover:bg-blue-50 transition-colors shadow-lg transform hover:-translate-y-0.5">
              Ver Catálogo Completo
            </a>
            <a routerLink="/catalog" fragment="ofertas" class="px-8 py-4 bg-blue-700 border-2 border-white text-white rounded-lg font-bold text-lg hover:bg-blue-800 transition-colors transform hover:-translate-y-0.5">
              Ofertas Especiales
            </a>
          </div>
        </div>
      </div>
    </div>

    <!-- Características de Confianza -->
    <div class="bg-gray-50 py-12">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div class="flex flex-col items-center text-center p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow">
            <div class="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mb-4">
              <svg class="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </div>
            <h3 class="text-lg font-bold text-gray-800 mb-2">Envío a todo Cuba</h3>
            <p class="text-sm text-gray-600">Recibe tus productos en 3-5 días hábiles a cualquier provincia.</p>
          </div>

          <div class="flex flex-col items-center text-center p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow">
            <div class="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
              <svg class="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h3 class="text-lg font-bold text-gray-800 mb-2">Pago Seguro</h3>
            <p class="text-sm text-gray-600">Transacciones protegidas con EnZona y Transfermóvil. Tus datos siempre seguros.</p>
          </div>

          <div class="flex flex-col items-center text-center p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow">
            <div class="w-16 h-16 bg-orange-100 rounded-full flex items-center justify-center mb-4">
              <svg class="w-8 h-8 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </div>
            <h3 class="text-lg font-bold text-gray-800 mb-2">Calidad Garantizada</h3>
            <p class="text-sm text-gray-600">Todos los productos verifican contra Odoo. Devoluciones fáciles en 30 días.</p>
          </div>

          <div class="flex flex-col items-center text-center p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow">
            <div class="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mb-4">
              <svg class="w-8 h-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a4.978 4.978 0 01-1.414-2.829m0 0L5.536 5.536" />
              </svg>
            </div>
            <h3 class="text-lg font-bold text-gray-800 mb-2">Atención Personalizada</h3>
            <p class="text-sm text-gray-600">¿Tienes dudas? Nuestro equipo está aquí para ayudarte en todo momento.</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Productos Destacados -->
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div class="flex items-center justify-between mb-8">
        <div>
          <h2 class="text-3xl font-bold text-gray-800 mb-2">Productos Destacados</h2>
          <p class="text-gray-600">Nuestros favoritos de la temporada, seleccionados para ti</p>
        </div>
        <a routerLink="/catalog" class="text-blue-600 font-medium hover:text-blue-700 flex items-center gap-2">
          Ver todos
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 8l4 4m0 0l-4 4m4-4H3" />
          </svg>
        </a>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        @if (!productService.cargando() && productosDestacados().length > 0) {
          @for (producto of productosDestacados(); track producto.id) {
            <div class="hover:scale-105 transition-transform duration-300">
              <a [routerLink]="['/catalog', producto.id]">
                <app-product-card [producto]="producto" />
              </a>
            </div>
          }
        } @else {
          <div class="col-span-full text-center py-12 text-gray-400">
            <p>Cargando productos destacados...</p>
          </div>
        }
      </div>
    </div>

    <!-- Banner Promocional -->
    <div class="bg-gradient-to-r from-orange-500 to-orange-600 py-16">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <h2 class="text-3xl md:text-4xl font-bold text-white mb-4">
          ¿Buscas equipo informático completo?
        </h2>
        <p class="text-xl text-orange-50 mb-8 max-w-2xl mx-auto">
          Armamos tu configuración ideal con los mejores componentes. Cotiza sin compromiso.
        </p>
        <a href="/contacto" class="px-8 py-4 bg-white text-orange-600 rounded-lg font-bold text-lg hover:bg-orange-50 transition-colors shadow-lg inline-block">
          Solicitar Cotización
        </a>
      </div>
    </div>
  `,
})
export class HomeComponent {
  readonly productService = inject(ProductService);
  readonly productosDestacados = computed(() => {
    const productos = this.productService.productos();
    return productos.slice(0, 4);
  });

  constructor() {
    inject(SeoService).set({
      title: 'E-Commerce Enterprise - Tecnología que Simplifica tu Vida',
      description: 'Encuentra lo mejor en equipos informáticos y accesorios de Cuba. Calidad garantizada y envío a todo el país.',
    });
  }
}