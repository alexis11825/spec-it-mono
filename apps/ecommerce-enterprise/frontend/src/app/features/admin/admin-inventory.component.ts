import { Component, ChangeDetectionStrategy, computed, inject, signal } from '@angular/core';
import { AdminProduct, AdminService, AdminInventoryItem } from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-inventory',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TransPipe, PaginationComponent],
  template: `
    <div class="space-y-4">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <h2 class="text-xl font-bold text-gray-800">{{ 'admin.inventory.title' | trans }}</h2>
        <div class="flex gap-2 items-center flex-wrap">
          <input
            type="text"
            [placeholder]="'admin.products.searchPlaceholder' | trans"
            class="border rounded px-3 py-1 text-sm w-48"
            [value]="busqueda()"
            (input)="onBusqueda($any($event.target).value)" />
          <select
            class="border rounded px-2 py-1 text-xs"
            [value]="filtroStock()"
            (change)="onFiltroStock($any($event.target).value)"
            [attr.aria-label]="'admin.inventory.filterStock' | trans">
            <option value="all">{{ 'admin.inventory.filterAll' | trans }}</option>
            <option value="available">{{ 'admin.inventory.filterAvailable' | trans }}</option>
            <option value="low">{{ 'admin.inventory.filterLow' | trans }}</option>
            <option value="out">{{ 'admin.inventory.filterOut' | trans }}</option>
          </select>
          <button (click)="sincronizar()" [disabled]="sincronizando()"
            class="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 disabled:opacity-50">
            {{ (sincronizando() ? 'admin.action.syncing' : 'admin.inventory.sync') | trans }}
          </button>
          <button (click)="reintentar()" [disabled]="sincronizando()"
            class="px-4 py-2 bg-yellow-600 text-white rounded-lg text-sm hover:bg-yellow-700 disabled:opacity-50">
            {{ 'admin.inventory.retry' | trans }}
          </button>
        </div>
      </div>
      @if (cargando()) {
        <p class="text-gray-400 text-sm">{{ 'admin.overview.loading' | trans }}</p>
      } @else if (error()) {
        <p class="text-red-500 text-sm">{{ error() }}</p>
      } @else if (itemsFiltrados().length === 0) {
        <p class="text-gray-500 text-sm">{{ 'admin.inventory.empty' | trans }}</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white rounded-lg shadow text-sm">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-2 text-left text-gray-600">ID</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.inventory.product' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.inventory.available' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.inventory.reserved' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.inventory.sellable' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.inventory.minimum' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.inventory.lastSync' | trans }}</th>
              </tr>
            </thead>
            <tbody>
              @for (i of itemsPagina(); track i.id) {
                <tr class="border-b hover:bg-gray-50">
                  <td class="px-4 py-2 text-gray-500">{{ i.id }}</td>
                  <td class="px-4 py-2 text-gray-800">
                    {{ nombreProducto(i.productId) }}
                    <span class="text-gray-400 text-xs">#{{ i.productId }}</span>
                  </td>
                  <td class="px-4 py-2 text-right">
                    <span [class]="i.stockDisponible > 0 ? 'text-green-600 font-semibold' : 'text-red-500 font-semibold'">{{ i.stockDisponible }}</span>
                  </td>
                  <td class="px-4 py-2 text-right text-orange-600">{{ i.stockReservado }}</td>
                  <td class="px-4 py-2 text-right">
                    <span [class]="i.stockDisponible - i.stockReservado > 0 ? 'text-green-600 font-semibold' : 'text-red-500 font-semibold'">
                      {{ i.stockDisponible - i.stockReservado }}
                    </span>
                  </td>
                  <td class="px-4 py-2 text-right text-gray-600">{{ i.stockMinimo }}</td>
                  <td class="px-4 py-2 text-gray-500 text-xs">{{ i.odooSyncedAt ? formatDate(i.odooSyncedAt) : '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-pagination
          [pagina]="pagina()"
          [pageSize]="tamanoPagina()"
          [total]="itemsFiltrados().length"
          (pageChange)="pagina.set($event)"
          (pageSizeChange)="cambiarTamanoPagina($event)" />
      }
    </div>
  `,
})
export class AdminInventoryComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  cargando = signal(true);
  error = signal<string | null>(null);
  items = signal<AdminInventoryItem[]>([]);
  productos = signal<Map<number, AdminProduct>>(new Map());
  busqueda = signal('');
  filtroStock = signal<'all' | 'available' | 'low' | 'out'>('all');
  pagina = signal(1);
  tamanoPagina = signal(20);
  sincronizando = signal(false);

  readonly itemsFiltrados = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    const filtro = this.filtroStock();

    return this.items().filter(i => {
      if (q) {
        const nombre = this.nombreProducto(i.productId).toLowerCase();
        if (!nombre.includes(q) && !String(i.productId).includes(q)) return false;
      }
      const disponible = i.stockDisponible;
      const minimo = i.stockMinimo ?? 0;
      if (filtro === 'available' && disponible <= 0) return false;
      if (filtro === 'out' && disponible > 0) return false;
      if (filtro === 'low' && !(disponible > 0 && disponible < minimo)) return false;
      return true;
    });
  });

  readonly itemsPagina = computed(() => {
    const desde = (this.pagina() - 1) * this.tamanoPagina();
    return this.itemsFiltrados().slice(desde, desde + this.tamanoPagina());
  });

  constructor() { void this.cargar(); }

  onBusqueda(valor: string): void {
    this.busqueda.set(valor);
    this.pagina.set(1);
  }

  onFiltroStock(valor: string): void {
    this.filtroStock.set(valor as 'all' | 'available' | 'low' | 'out');
    this.pagina.set(1);
  }

  cambiarTamanoPagina(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.pagina.set(1);
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [items, productos] = await Promise.all([
        this.adminService.obtenerInventario(),
        this.adminService.obtenerProductosMapa().catch(() => new Map<number, AdminProduct>()),
      ]);
      this.items.set(items);
      this.productos.set(productos);
      this.pagina.set(1);
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.loadError'));
    } finally {
      this.cargando.set(false);
    }
  }

  nombreProducto(productId: number): string {
    return this.productos().get(productId)?.nombre ?? `Producto #${productId}`;
  }

  async sincronizar(): Promise<void> {
    this.sincronizando.set(true);
    this.error.set(null);
    try {
      await this.adminService.sincronizarInventario();
      await this.cargar();
      this.toastr.exito(this.t.translate('admin.inventory.synced'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.inventory.syncError'));
      this.toastr.error(e?.message || this.t.translate('admin.inventory.syncError'));
    } finally {
      this.sincronizando.set(false);
    }
  }

  async reintentar(): Promise<void> {
    this.sincronizando.set(true);
    this.error.set(null);
    try {
      await this.adminService.reintentarSyncOdoo();
      await this.cargar();
      this.toastr.exito(this.t.translate('admin.inventory.retried'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.inventory.syncError'));
      this.toastr.error(e?.message || this.t.translate('admin.inventory.syncError'));
    } finally {
      this.sincronizando.set(false);
    }
  }

  formatDate(d: string): string {
    try {
      return new Date(d).toLocaleString('es-CU');
    } catch {
      return d;
    }
  }
}