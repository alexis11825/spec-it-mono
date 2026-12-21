import { Component, ChangeDetectionStrategy, inject, effect, signal, computed } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { OrderService } from '../../core/services/order.service';
import { CartService } from '../../core/services/cart.service';
import { CupCurrencyPipe } from '../../shared/pipes/currency.pipe';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { colorBadge, estadoEnEspanol, indiceTimeline, TIMELINE_STEPS } from '../../shared/utils/order-status.util';
import { itemsOrdenACarrito } from '../../shared/utils/reorder.util';
import { IOrden, FiltroOrden, EstadoOrden } from '../../core/interfaces';
import { ToastrService } from '../../core/services/toastr.service';
import { SeoService } from '../../core/services/seo.service';
import { TransPipe, TranslationService } from '../../core/i18n';

@Component({
  selector: 'app-orders',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, CupCurrencyPipe, BadgeComponent, FormsModule, TransPipe],
  template: `
    <div class="py-8">
      <div class="flex items-center justify-between mb-8">
        <h1 class="text-3xl font-bold">{{ 'orders.title' | trans }}</h1>
        <a routerLink="/catalog" class="bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium py-2 px-4 rounded-lg no-underline">
          {{ 'orders.continueShopping' | trans }}
        </a>
      </div>

      <!-- Filtros -->
      <div class="bg-white rounded-lg shadow-md p-4 mb-6">
        <div class="flex flex-col md:flex-row gap-4">
          <!-- Tabs de estado -->
          <div class="flex flex-wrap gap-2">
            @for (tab of tabsFiltro; track tab.value) {
              <button (click)="filtroActivo.set(tab.value)"
                [class]="filtroActivo() === tab.value
                  ? 'bg-blue-600 text-white px-4 py-2 rounded-lg cursor-pointer border-none text-sm font-medium'
                  : 'bg-gray-100 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-200 cursor-pointer border-none text-sm font-medium'">
                {{ tab.label }}
                @if (tab.value !== 'todas' && contarPorEstado(tab.value) > 0) {
                  <span [class]="filtroActivo() === tab.value
                    ? 'ml-1 bg-white/30 text-white text-xs px-1.5 py-0.5 rounded-full'
                    : 'ml-1 bg-gray-300 text-gray-600 text-xs px-1.5 py-0.5 rounded-full'">
                    {{ contarPorEstado(tab.value) }}
                  </span>
                }
              </button>
            }
          </div>

          <!-- Búsqueda -->
          <div class="flex-1 min-w-0">
            <input type="text" [ngModel]="busqueda()" (ngModelChange)="busqueda.set($event)"
              [placeholder]="'orders.searchPlaceholder' | trans"
              class="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
          </div>
        </div>
      </div>

      @if (orderService.cargando()) {
        <div class="text-center py-12">
          <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p class="mt-4 text-gray-500">{{ 'orders.loading' | trans }}</p>
        </div>
      } @else if (ordenesFiltradas().length === 0) {
        <div class="bg-white rounded-lg shadow-md p-12 text-center">
          <p class="text-gray-500 text-lg mb-4">
            {{ busqueda() ? ('orders.noSearchResults' | trans) : ('orders.noOrders' | trans) }}
          </p>
          @if (!busqueda()) {
            <a routerLink="/catalog" class="text-blue-600 hover:underline no-underline">{{ 'orders.exploreProducts' | trans }}</a>
          }
        </div>
      } @else {
        <!-- Vista escritorio: tabla -->
        <div class="hidden md:block bg-white rounded-lg shadow-md overflow-hidden">
          <table class="w-full">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{{ 'orders.orderNumber' | trans:{id: ''} }}</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{{ 'orders.date' | trans }}</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{{ 'orders.status' | trans }}</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{{ 'orders.progress' | trans }}</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{{ 'orders.items' | trans }}</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{{ 'orders.total' | trans }}</th>
                <th class="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">{{ 'orders.actions' | trans }}</th>
              </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200">
              @for (orden of ordenesFiltradas(); track orden.id) {
                <tr class="hover:bg-gray-50">
                  <td class="px-6 py-4 whitespace-nowrap">
                    <span class="font-medium">{{ 'orders.orderNumber' | trans:{id: orden.id} }}</span>
                  </td>
                  <td class="px-6 py-4 whitespace-nowrap">
                    <span class="text-sm text-gray-600">{{ orden.createdAt | date:'dd/MM/yyyy' }}</span>
                  </td>
                  <td class="px-6 py-4 whitespace-nowrap">
                    <app-badge [texto]="estadoEnEspanol(orden.status, t)" [color]="colorBadge(orden.status)" />
                  </td>
                  <td class="px-6 py-4 whitespace-nowrap">
                    <div class="flex items-center gap-1">
                      @for (step of timelineSteps; track step.key) {
                        <div [class]="esStepActivoOCompletado(orden.status, step.key)
                          ? 'h-2 flex-1 rounded bg-blue-500'
                          : 'h-2 flex-1 rounded bg-gray-200'"></div>
                      }
                    </div>
                  </td>
                  <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {{ orden.items.length }}
                  </td>
                  <td class="px-6 py-4 whitespace-nowrap text-sm font-semibold">
                    {{ orden.total | cupCurrency:(orden.currency || 'CUP') }}
                  </td>
                  <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                    <button (click)="verDetalle(orden.id)" class="text-blue-600 hover:text-blue-900 hover:underline cursor-pointer bg-transparent border-none p-0 m-0 font-medium text-sm">
                      {{ 'orders.viewDetails' | trans }}
                    </button>
                    <button (click)="reordenar(orden)" class="text-green-600 hover:text-green-800 hover:underline cursor-pointer bg-transparent border-none p-0 m-0 font-medium text-sm">
                      {{ 'orders.reorder' | trans }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <!-- Vista móvil: cards -->
        <div class="md:hidden space-y-4">
          @for (orden of ordenesFiltradas(); track orden.id) {
            <div class="bg-white rounded-lg shadow-md p-4">
              <div class="flex justify-between items-start mb-3">
                <div>
                  <p class="font-medium">{{ 'orders.orderNumber' | trans:{id: orden.id} }}</p>
                  <p class="text-sm text-gray-500">{{ orden.createdAt | date:'dd/MM/yyyy' }}</p>
                </div>
                <app-badge [texto]="estadoEnEspanol(orden.status, t)" [color]="colorBadge(orden.status)" />
              </div>

              <!-- Mini timeline -->
              <div class="flex items-center gap-1 mb-3">
                @for (step of timelineSteps; track step.key) {
                  <div [class]="esStepActivoOCompletado(orden.status, step.key)
                    ? 'h-1.5 flex-1 rounded bg-blue-500'
                    : 'h-1.5 flex-1 rounded bg-gray-200'"></div>
                }
              </div>

              <div class="flex justify-between items-center">
                <div>
                  <p class="text-sm text-gray-600">{{ 'orders.itemsCount' | trans:{count: orden.items.length, suffix: orden.items.length !== 1 ? 's' : ''} }}</p>
                  <p class="font-semibold">{{ orden.total | cupCurrency:(orden.currency || 'CUP') }}</p>
                </div>
                <div class="flex gap-2">
                  <button (click)="verDetalle(orden.id)" class="text-blue-600 hover:text-blue-800 cursor-pointer bg-transparent border-none p-0 m-0 font-medium text-sm">
                    {{ 'orders.details' | trans }}
                  </button>
                  <button (click)="reordenar(orden)" class="text-green-600 hover:text-green-800 cursor-pointer bg-transparent border-none p-0 m-0 font-medium text-sm">
                    {{ 'orders.reorder' | trans }}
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
export class OrdersComponent {
  readonly orderService = inject(OrderService);
  private readonly cartService = inject(CartService);
  private readonly router = inject(Router);
  private readonly toastr = inject(ToastrService);
  private readonly seoService = inject(SeoService);
  readonly t = inject(TranslationService);
  readonly estadoEnEspanol = estadoEnEspanol;
  readonly colorBadge = colorBadge;
  readonly timelineSteps = TIMELINE_STEPS;

  readonly filtroActivo = signal<FiltroOrden>('todas');
  readonly busqueda = signal('');

  readonly tabsFiltro: { value: FiltroOrden; label: string }[] = [
    { value: 'todas', label: this.t.translate('orders.filterAll') },
    { value: 'draft', label: this.t.translate('orders.filterDraft') },
    { value: 'confirmed', label: this.t.translate('orders.filterConfirmed') },
    { value: 'paid', label: this.t.translate('orders.filterPaid') },
    { value: 'shipped', label: this.t.translate('orders.filterShipped') },
    { value: 'delivered', label: this.t.translate('orders.filterDelivered') },
    { value: 'cancelled', label: this.t.translate('orders.filterCancelled') },
  ];

  readonly ordenesFiltradas = computed(() => {
    let lista = this.orderService.ordenes();
    const filtro = this.filtroActivo();
    const busca = this.busqueda().trim().toLowerCase();

    if (filtro !== 'todas') {
      lista = lista.filter(o => o.status === filtro);
    }
    if (busca) {
      lista = lista.filter(o =>
        String(o.id).toLowerCase().includes(busca) ||
        String(o.id).includes(busca)
      );
    }
    return lista;
  });

  constructor() {
    this.seoService.set({ title: 'Mis Órdenes', description: 'Consulta el estado de tus pedidos y órdenes.' });
    effect(() => {
      this.orderService.cargarOrdenes();
    });
  }

  contarPorEstado(estado: EstadoOrden): number {
    return this.orderService.ordenes().filter(o => o.status === estado).length;
  }

  esStepActivoOCompletado(estado: EstadoOrden, stepKey: string): boolean {
    const idx = indiceTimeline(estado);
    if (idx === -1) return false;
    const stepIdx = TIMELINE_STEPS.findIndex(s => s.key === stepKey);
    return stepIdx <= idx;
  }

  verDetalle(id: number): void {
    this.router.navigate(['/orders', id]);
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
}
