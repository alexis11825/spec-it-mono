import { Component, ChangeDetectionStrategy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService, AdminProduct } from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { CurrencyDisplayPipe } from '../../shared/pipes/currency.pipe';
import { ToastrService } from '../../core/services/toastr.service';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-products',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TransPipe, FormsModule, CurrencyDisplayPipe, PaginationComponent],
  template: `
    <div class="space-y-4">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <h2 class="text-xl font-bold text-gray-800">{{ 'admin.products.title' | trans }}</h2>
        <div class="flex items-center gap-2 flex-wrap">
          <input
            type="text"
            [placeholder]="'admin.products.searchPlaceholder' | trans"
            class="border rounded px-3 py-1 text-sm w-56"
            [value]="busqueda()"
            (input)="onBusqueda($any($event.target).value)" />
          <select
            class="border rounded px-2 py-1 text-xs"
            [value]="filtroCategoria()"
            (change)="onCategoria($any($event.target).value)"
            [attr.aria-label]="'admin.products.filterCategory' | trans">
            <option value="all">{{ 'admin.products.categoryAll' | trans }}</option>
            @for (c of categorias(); track c) {
              <option [value]="c">{{ c }}</option>
            }
          </select>
          <select
            class="border rounded px-2 py-1 text-xs"
            [value]="filtroVisibilidad()"
            (change)="onVisibilidad($any($event.target).value)"
            [attr.aria-label]="'admin.products.filterStatus' | trans">
            <option value="all">{{ 'admin.products.statusAll' | trans }}</option>
            <option value="active">{{ 'admin.products.statusActive' | trans }}</option>
            <option value="hidden">{{ 'admin.products.statusHidden' | trans }}</option>
          </select>
          @if (tieneFiltros()) {
            <button (click)="limpiarFiltros()" class="px-3 py-1 bg-gray-200 text-gray-700 rounded text-xs hover:bg-gray-300">
              {{ 'admin.action.clearFilters' | trans }}
            </button>
          }
          <span class="text-xs text-gray-400 italic">{{ 'admin.products.syncedFromOdoo' | trans }}</span>
        </div>
      </div>

      @if (cargando()) {
        <p class="text-gray-400 text-sm">{{ 'admin.overview.loading' | trans }}</p>
      } @else if (error()) {
        <p class="text-red-500 text-sm">{{ error() }}</p>
      } @else if (productosFiltrados().length === 0) {
        <p class="text-gray-500 text-sm">{{ 'admin.products.empty' | trans }}</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white rounded-lg shadow text-sm">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.products.image' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">ID</th>
                <th class="px-4 py-2 text-left text-gray-600">Odoo ID</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.products.name' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.products.category' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.products.price' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.products.stock' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.products.active' | trans }}</th>
              </tr>
            </thead>
            <tbody>
              @for (p of productosPagina(); track p.id) {
                <tr class="border-b hover:bg-gray-50">
                  <td class="px-4 py-2">
                    @if (p.imagen && !imagenesConError().has(p.id)) {
                      <img
                        [src]="p.imagen"
                        [alt]="p.nombre"
                        class="h-12 w-12 object-cover rounded border border-gray-200"
                        loading="lazy"
                        (error)="onImagenError(p.id)" />
                    } @else {
                      <span class="inline-flex h-12 w-12 items-center justify-center bg-gray-100 border border-gray-200 rounded text-gray-400 text-xs">—</span>
                    }
                  </td>
                  <td class="px-4 py-2 text-gray-500">{{ p.id }}</td>
                  <td class="px-4 py-2 text-gray-400 font-mono text-xs">{{ p.odooId ?? '—' }}</td>
                  <td class="px-4 py-2 font-medium text-gray-800">{{ p.nombre }}</td>
                  <td class="px-4 py-2 text-gray-600">{{ p.categoria || '—' }}</td>
                  <td class="px-4 py-2 text-right text-gray-800">{{ p.precio | currencyDisplay }}</td>
                  <td class="px-4 py-2 text-right">
                    <span [class]="p.stockDisponible !== undefined ? (p.stockDisponible > 0 ? 'text-green-600 font-semibold' : 'text-red-500 font-semibold') : 'text-gray-800'">
                      {{ p.stockDisponible ?? p.stock }}
                    </span>
                  </td>
                  <td class="px-4 py-2 text-center">
                    <button
                      (click)="toggleActivo(p)"
                      [disabled]="guardandoId() === p.id"
                      [class]="p.activo ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-red-100 text-red-700 hover:bg-red-200'"
                      class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full disabled:opacity-50"
                      [title]="(p.activo ? 'admin.products.hideTitle' : 'admin.products.showTitle') | trans">
                      {{ guardandoId() === p.id ? '...' : ((p.activo ? 'admin.common.visible' : 'admin.common.hidden') | trans) }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-pagination
          [pagina]="pagina()"
          [pageSize]="tamanoPagina()"
          [total]="productosFiltrados().length"
          (pageChange)="pagina.set($event)"
          (pageSizeChange)="cambiarTamanoPagina($event)" />
      }
    </div>
  `,
})
export class AdminProductsComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  cargando = signal(true);
  error = signal<string | null>(null);
  productos = signal<AdminProduct[]>([]);
  busqueda = signal('');
  filtroCategoria = signal('all');
  filtroVisibilidad = signal<'all' | 'active' | 'hidden'>('all');
  pagina = signal(1);
  tamanoPagina = signal(20);
  guardandoId = signal<number | null>(null);
  imagenesConError = signal<Set<number>>(new Set());

  readonly categorias = computed(() =>
    [...new Set(this.productos().map(p => p.categoria).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b)),
  );

  readonly productosFiltrados = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    const categoria = this.filtroCategoria();
    const visibilidad = this.filtroVisibilidad();

    return this.productos().filter(p => {
      if (q) {
        const coincide = p.nombre.toLowerCase().includes(q) || (p.codigo && p.codigo.toLowerCase().includes(q));
        if (!coincide) return false;
      }
      if (categoria !== 'all' && p.categoria !== categoria) return false;
      if (visibilidad === 'active' && !p.activo) return false;
      if (visibilidad === 'hidden' && p.activo) return false;
      return true;
    });
  });

  readonly productosPagina = computed(() => {
    const desde = (this.pagina() - 1) * this.tamanoPagina();
    return this.productosFiltrados().slice(desde, desde + this.tamanoPagina());
  });

  constructor() {
    void this.cargarProductos();
  }

  onBusqueda(valor: string): void {
    this.busqueda.set(valor);
    this.pagina.set(1);
  }

  onCategoria(valor: string): void {
    this.filtroCategoria.set(valor);
    this.pagina.set(1);
  }

  onVisibilidad(valor: string): void {
    this.filtroVisibilidad.set(valor as 'all' | 'active' | 'hidden');
    this.pagina.set(1);
  }

  tieneFiltros(): boolean {
    return this.busqueda().trim() !== ''
      || this.filtroCategoria() !== 'all'
      || this.filtroVisibilidad() !== 'all';
  }

  limpiarFiltros(): void {
    this.busqueda.set('');
    this.filtroCategoria.set('all');
    this.filtroVisibilidad.set('all');
    this.pagina.set(1);
  }

  cambiarTamanoPagina(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.pagina.set(1);
  }

  async cargarProductos(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const data = await this.adminService.obtenerProductos();
      this.productos.set(data);
      this.pagina.set(1);
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.loadError'));
    } finally {
      this.cargando.set(false);
    }
  }

  onImagenError(id: number): void {
    this.imagenesConError.update(set => new Set(set).add(id));
  }

  async toggleActivo(p: AdminProduct): Promise<void> {
    this.guardandoId.set(p.id);
    this.error.set(null);
    const nuevoEstado = !p.activo;
    try {
      await this.adminService.cambiarActivoProducto(p.id, nuevoEstado);
      this.productos.update(list => list.map(x => x.id === p.id ? { ...x, activo: nuevoEstado } : x));
      this.toastr.exito(this.t.translate(nuevoEstado ? 'admin.products.shownInCatalog' : 'admin.products.hiddenFromCatalog'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.products.toggleError'));
      this.toastr.error(e?.message || this.t.translate('admin.products.toggleError'));
    } finally {
      this.guardandoId.set(null);
    }
  }
}