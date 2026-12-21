import { Component, ChangeDetectionStrategy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminProduct, AdminService, AdminReview } from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-reviews',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TransPipe, PaginationComponent],
  template: `
    <div class="space-y-4">
      <div class="flex items-center justify-between flex-wrap gap-3">
        <h2 class="text-xl font-bold text-gray-800">{{ 'admin.reviews.title' | trans }}</h2>
        <div class="flex items-center gap-2 flex-wrap">
          <select [(ngModel)]="productoSeleccionado" (ngModelChange)="aplicarFiltro()" class="border rounded px-3 py-1 text-sm max-w-xs">
            <option value="">{{ 'admin.reviews.searchAll' | trans }}</option>
            @for (p of productos(); track p.id) {
              <option [value]="p.id">{{ p.nombre }}</option>
            }
          </select>
          <input
            type="text"
            [(ngModel)]="busqueda"
            (ngModelChange)="aplicarFiltro()"
            [placeholder]="'admin.reviews.productPlaceholder' | trans"
            class="border rounded px-3 py-1 text-sm w-48" />
          <button (click)="cargar()" [disabled]="cargando()" class="px-3 py-1 bg-gray-200 text-gray-700 rounded text-xs hover:bg-gray-300 disabled:opacity-50">
            ↻
          </button>
        </div>
      </div>

      @if (cargando()) {
        <p class="text-gray-400 text-sm">{{ 'admin.action.searching' | trans }}</p>
      } @else if (error()) {
        <p class="text-red-500 text-sm">{{ error() }}</p>
      } @else if (resenasFiltradas().length === 0) {
        <p class="text-gray-500 text-sm">{{ 'admin.reviews.empty' | trans }}</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white rounded-lg shadow text-sm">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-2 text-left text-gray-600">ID</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.order.product' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.reviews.user' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.reviews.rating' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.reviews.comment' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.audit.date' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.order.actions' | trans }}</th>
              </tr>
            </thead>
            <tbody>
              @for (r of resenasPagina(); track r.id) {
                <tr class="border-b hover:bg-gray-50">
                  <td class="px-4 py-2 text-gray-500">{{ r.id }}</td>
                  <td class="px-4 py-2 text-gray-800">{{ r.nombreProducto || ('Producto #' + r.productId) }}</td>
                  <td class="px-4 py-2 text-gray-600">{{ r.nombreUsuario }}</td>
                  <td class="px-4 py-2 text-center text-yellow-500 font-bold">{{ r.calificacion }} ★</td>
                  <td class="px-4 py-2 text-gray-600 max-w-xs truncate" [title]="r.comentario">{{ r.comentario }}</td>
                  <td class="px-4 py-2 text-gray-500 text-xs">{{ formatDate(r.createdAt) }}</td>
                  <td class="px-4 py-2 text-center">
                    <button (click)="eliminar(r.id)" class="text-red-600 hover:underline text-xs">{{ 'admin.action.delete' | trans }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-pagination
          [pagina]="pagina()"
          [pageSize]="tamanoPagina()"
          [total]="resenasFiltradas().length"
          (pageChange)="pagina.set($event)"
          (pageSizeChange)="cambiarTamanoPagina($event)" />
      }
    </div>
  `,
})
export class AdminReviewsComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  cargando = signal(true);
  error = signal<string | null>(null);
  resenas = signal<AdminReview[]>([]);
  resenasFiltradas = signal<AdminReview[]>([]);
  productos = signal<AdminProduct[]>([]);
  pagina = signal(1);
  tamanoPagina = signal(20);

  readonly resenasPagina = computed(() => {
    const desde = (this.pagina() - 1) * this.tamanoPagina();
    return this.resenasFiltradas().slice(desde, desde + this.tamanoPagina());
  });

  productoSeleccionado = '';
  busqueda = '';

  constructor() {
    void this.cargar();
  }

  cambiarTamanoPagina(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.pagina.set(1);
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [resenas, productos] = await Promise.all([
        this.adminService.obtenerTodasResenas(),
        this.adminService.obtenerProductosMapa().then(m => [...m.values()]),
      ]);
      this.resenas.set(resenas);
      this.productos.set(productos.sort((a, b) => a.nombre.localeCompare(b.nombre)));
      this.aplicarFiltro();
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.loadError'));
    } finally {
      this.cargando.set(false);
    }
  }

  aplicarFiltro(resetPagina = true): void {
    let lista = this.resenas();

    const productId = Number(this.productoSeleccionado);
    if (productId) {
      lista = lista.filter(r => r.productId === productId);
    }

    const q = this.busqueda.trim().toLowerCase();
    if (q) {
      lista = lista.filter(r =>
        (r.nombreProducto ?? '').toLowerCase().includes(q) ||
        r.nombreUsuario.toLowerCase().includes(q) ||
        r.comentario.toLowerCase().includes(q)
      );
    }

    this.resenasFiltradas.set(lista);
    if (resetPagina) this.pagina.set(1);
    this.pagina.set(Math.min(this.pagina(), Math.max(1, Math.ceil(lista.length / this.tamanoPagina()))));
  }

  async eliminar(id: number): Promise<void> {
    if (!confirm(this.t.translate('admin.action.confirmDelete'))) return;
    try {
      await this.adminService.eliminarResena(id);
      this.resenas.update(list => list.filter(r => r.id !== id));
      this.aplicarFiltro(false);
      this.toastr.exito(this.t.translate('admin.reviews.deleted'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.reviews.deleteError'));
      this.toastr.error(e?.message || this.t.translate('admin.reviews.deleteError'));
    }
  }

  formatDate(d: string): string {
    try {
      return new Date(d).toLocaleDateString('es-CU');
    } catch {
      return d;
    }
  }
}