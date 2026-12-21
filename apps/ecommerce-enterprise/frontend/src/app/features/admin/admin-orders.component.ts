import { Component, ChangeDetectionStrategy, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminOrder, AdminOrderFiltros, AdminService, AdminUser } from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { CurrencyDisplayPipe } from '../../shared/pipes/currency.pipe';
import { ToastrService } from '../../core/services/toastr.service';
import {
  ORDER_STATUS_COLORS,
  ORDER_STATUS_KEYS,
  puedeReactivar as puedeReactivarEstado,
  transicionesPermitidas,
} from './order-status.util';

@Component({
  selector: 'app-admin-orders',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TransPipe, FormsModule, RouterLink, CurrencyDisplayPipe, PaginationComponent],
  template: `
    <div class="space-y-4">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <h2 class="text-xl font-bold text-gray-800">{{ 'admin.orders.title' | trans }}</h2>
        <div class="flex gap-2 flex-wrap">
          <input
            type="text"
            [placeholder]="'admin.orders.searchPlaceholder' | trans"
            class="border rounded px-3 py-1 text-sm w-44"
            [value]="filtroBusqueda()"
            (input)="onBusqueda($any($event.target).value)" />
          <select
            class="border rounded px-2 py-1 text-xs"
            [value]="filtroEstado()"
            (change)="onEstadoFiltro($any($event.target).value)">
            <option value="all">{{ 'admin.orders.allStatuses' | trans }}</option>
            @for (e of estadosFiltro; track e) {
              <option [value]="e">{{ statusKey(e) | trans }}</option>
            }
          </select>
          <input
            type="date"
            class="border rounded px-2 py-1 text-xs"
            [value]="filtroDesde()"
            (change)="onFechaDesde($any($event.target).value)"
            [attr.aria-label]="'admin.orders.fromDate' | trans" />
          <input
            type="date"
            class="border rounded px-2 py-1 text-xs"
            [value]="filtroHasta()"
            (change)="onFechaHasta($any($event.target).value)"
            [attr.aria-label]="'admin.orders.toDate' | trans" />
          @if (tieneFiltros()) {
            <button (click)="limpiarFiltros()" class="px-3 py-1 bg-gray-200 text-gray-700 rounded text-xs hover:bg-gray-300">
              {{ 'admin.action.clearFilters' | trans }}
            </button>
          }
        </div>
      </div>

      @if (cargando()) {
        <div class="flex items-center justify-center py-8">
          <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span class="ml-3 text-gray-500 text-sm">{{ 'admin.overview.loading' | trans }}</span>
        </div>
      } @else if (error()) {
        <p class="text-red-500 text-sm">{{ error() }}</p>
      } @else if (ordenes().length === 0) {
        <p class="text-gray-500 text-sm">{{ 'admin.orders.empty' | trans }}</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white rounded-lg shadow text-sm">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-3 py-2 text-left text-gray-600">ID</th>
                <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.order.customer' | trans }}</th>
                <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.order.statusLabel' | trans }}</th>
                <th class="px-3 py-2 text-right text-gray-600">{{ 'admin.order.total' | trans }}</th>
                <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.order.paymentMethod' | trans }}</th>
                <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.order.items' | trans }}</th>
                <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.audit.date' | trans }}</th>
                <th class="px-3 py-2 text-center text-gray-600">{{ 'admin.order.actions' | trans }}</th>
              </tr>
            </thead>
            <tbody>
              @for (o of ordenes(); track o.id) {
                <tr class="border-b hover:bg-gray-50">
                  <td class="px-3 py-2 text-gray-500">#{{ o.id }}</td>
                  <td class="px-3 py-2 text-gray-700">
                    {{ nombreCliente(o.userId) }}
                    <span class="text-gray-400 text-xs">#{{ o.userId }}</span>
                  </td>
                  <td class="px-3 py-2">
                    <span class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full {{ statusColor(o.status) }}">{{ statusKey(o.status) | trans }}</span>
                  </td>
                  <td class="px-3 py-2 text-right font-medium text-gray-800">{{ o.total | currencyDisplay }}</td>
                  <td class="px-3 py-2 text-gray-600">{{ o.metodoPago || '—' }}</td>
                  <td class="px-3 py-2 text-gray-600">{{ o.items?.length ?? 0 }}</td>
                  <td class="px-3 py-2 text-gray-500 whitespace-nowrap">{{ formatDate(o.createdAt) }}</td>
                  <td class="px-3 py-2 text-center">
                    <div class="flex flex-col items-center gap-1">
                      <a [routerLink]="['/admin/orders', o.id]" class="text-blue-600 hover:underline text-xs whitespace-nowrap">{{ 'admin.orders.viewDetail' | trans }}</a>
                      @if (transicionesDe(o.status).length > 0) {
                        <select
                          [value]="o.status"
                          (change)="onEstadoSeleccionado(o, $any($event.target).value)"
                          [disabled]="guardandoId() === o.id"
                          class="text-xs border rounded px-2 py-1 disabled:opacity-50 max-w-[130px]">
                          <option [value]="o.status">{{ statusKey(o.status) | trans }}</option>
                          @for (e of transicionesDe(o.status); track e) {
                            <option [value]="e">{{ statusKey(e) | trans }}</option>
                          }
                        </select>
                      }
                      @if (puedeReactivar(o.status)) {
                        <button
                          (click)="abrirConfirmacionReactivacion(o)"
                          [disabled]="reactivando()"
                          class="px-2 py-1 text-xs bg-emerald-600 text-white rounded hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap">
                          {{ 'admin.order.reactivate' | trans }}
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-pagination
          [pagina]="pagina()"
          [pageSize]="tamanoPagina()"
          [total]="total()"
          (pageChange)="cambiarPagina($event)"
          (pageSizeChange)="cambiarTamanoPagina($event)" />
      }

      @if (confirmarReactivacion()) {
        <div
          class="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
          role="dialog"
          aria-modal="true"
          tabindex="0"
          (click)="$event.target === $event.currentTarget && cerrarConfirmacionReactivacion()"
          (keydown.escape)="cerrarConfirmacionReactivacion()">
          <div class="bg-white rounded-lg shadow-xl p-5 w-full max-w-md">
            <h3 class="text-lg font-bold text-gray-800">{{ 'admin.order.reactivateConfirmTitle' | trans: { id: confirmarReactivacion()!.id } }}</h3>
            @if (!mostrarOverride()) {
              <p class="text-sm text-gray-600 mt-2">{{ 'admin.order.reactivateConfirmMessage' | trans }}</p>
            } @else {
              <p class="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2 mt-2">{{ 'admin.order.overrideWarning' | trans }}</p>
              <p class="text-xs text-gray-600 mt-2">{{ overrideError() }}</p>
              <label for="orders-override-motivo" class="block text-xs font-medium text-gray-600 mt-3">{{ 'admin.order.overrideReason' | trans }}</label>
              <textarea
                id="orders-override-motivo"
                [value]="motivoOverride()"
                (input)="motivoOverride.set($any($event.target).value)"
                rows="3"
                class="mt-1 w-full border rounded px-2 py-1 text-sm"
                [placeholder]="'admin.order.overrideReasonPlaceholder' | trans"></textarea>
            }
            <div class="flex justify-end gap-2 mt-4">
              <button
                (click)="cerrarConfirmacionReactivacion()"
                class="px-4 py-2 text-sm text-gray-600 border rounded hover:bg-gray-50">
                {{ 'admin.order.keepOrder' | trans }}
              </button>
              @if (!mostrarOverride()) {
                <button
                  (click)="confirmarReactivacionOrden()"
                  [disabled]="reactivando()"
                  class="px-4 py-2 text-sm bg-emerald-600 text-white rounded hover:bg-emerald-700 disabled:opacity-50">
                  {{ (reactivando() ? 'admin.order.reactivating' : 'admin.order.reactivate') | trans }}
                </button>
              } @else {
                <button
                  (click)="confirmarOverrideReactivacion()"
                  [disabled]="reactivando()"
                  class="px-4 py-2 text-sm bg-amber-600 text-white rounded hover:bg-amber-700 disabled:opacity-50">
                  {{ (reactivando() ? 'admin.order.reactivating' : 'admin.order.overrideConfirm') | trans }}
                </button>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminOrdersComponent implements OnDestroy {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  cargando = signal(true);
  error = signal<string | null>(null);
  ordenes = signal<AdminOrder[]>([]);
  /** Total que devuelve el servidor con los filtros aplicados. */
  total = signal(0);
  usuarios = signal<Map<number, AdminUser>>(new Map());
  filtroBusqueda = signal<string>('');
  filtroEstado = signal<string>('all');
  filtroDesde = signal<string>('');
  filtroHasta = signal<string>('');
  guardandoId = signal<number | null>(null);
  confirmarReactivacion = signal<AdminOrder | null>(null);
  reactivando = signal(false);
  mostrarOverride = signal(false);
  pagina = signal<number>(1);
  tamanoPagina = signal<number>(20);

  /** Descarta respuestas que llegan tarde si ya hay una carga más nueva. */
  private cargaId = 0;
  private buscarTimer?: ReturnType<typeof setTimeout>;

  cambiarTamanoPagina(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.pagina.set(1);
    void this.cargarOrdenes();
  }

  cambiarPagina(pagina: number): void {
    this.pagina.set(pagina);
    void this.cargarOrdenes();
  }

  ngOnDestroy(): void {
    if (this.buscarTimer) clearTimeout(this.buscarTimer);
  }

  overrideError = signal('');
  motivoOverride = signal('');

  readonly estadosFiltro = ['draft', 'pending', 'confirmed', 'pending_verification', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];

  constructor() { void this.cargarOrdenes(); }

  /** filtros que entiende `GET /orders`; el servidor hace el filtrado real. */
  private filtrosServidor(): AdminOrderFiltros {
    const estado = this.filtroEstado();
    return {
      page: this.pagina(),
      limit: this.tamanoPagina(),
      status: estado !== 'all' ? estado : undefined,
      from: this.filtroDesde() || undefined,
      to: this.filtroHasta() || undefined,
      q: this.filtroBusqueda().trim() || undefined,
    };
  }

  async cargarOrdenes(): Promise<void> {
    const carga = ++this.cargaId;
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [pagina, usuarios] = await Promise.all([
        this.adminService.obtenerOrdenes(this.filtrosServidor()),
        this.adminService.obtenerUsuariosMapa().catch(() => new Map<number, AdminUser>()),
      ]);
      if (carga !== this.cargaId) return;
      // Un cambio de estado puede vaciar la última página: retrocede una.
      const ultimaPagina = Math.max(1, Math.ceil(pagina.total / this.tamanoPagina()));
      if (pagina.data.length === 0 && pagina.total > 0 && this.pagina() > ultimaPagina) {
        this.pagina.set(ultimaPagina);
        void this.cargarOrdenes();
        return;
      }
      this.ordenes.set(pagina.data);
      this.total.set(pagina.total);
      this.usuarios.set(usuarios);
    } catch (e: any) {
      if (carga !== this.cargaId) return;
      this.error.set(e?.message || this.t.translate('admin.action.loadError'));
    } finally {
      if (carga === this.cargaId) this.cargando.set(false);
    }
  }

  nombreCliente(userId: number): string {
    return AdminService.nombreUsuario(this.usuarios().get(userId), userId);
  }

  /** Cancelar y reembolsar se gestionan desde el detalle de la orden, no aquí. */
  transicionesDe(status: string): string[] {
    return transicionesPermitidas(status).filter(e => e !== 'cancelled' && e !== 'refunded');
  }

  /** Orden atascada cuyo pago se puede reactivar/confirmar desde el panel. */
  puedeReactivar(status: string): boolean {
    return puedeReactivarEstado(status);
  }

  onEstadoSeleccionado(o: AdminOrder, nuevoEstado: string): void {
    if (nuevoEstado === o.status) return;
    if (!transicionesPermitidas(o.status).includes(nuevoEstado)) {
      this.toastr.error(this.t.translate('admin.order.transitionInvalid'));
      return;
    }
    void this.cambiarEstado(o.id, nuevoEstado);
  }

  async cambiarEstado(id: number, status: string): Promise<void> {
    this.guardandoId.set(id);
    this.error.set(null);
    try {
      await this.adminService.actualizarEstadoOrden(id, status);
      this.toastr.exito(this.t.translate('admin.order.statusUpdated', {
        id,
        status: this.t.translate(this.statusKey(status)),
      }));
      await this.cargarOrdenes();
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.order.statusError'));
      this.toastr.error(e?.message || this.t.translate('admin.order.statusError'));
    } finally {
      this.guardandoId.set(null);
    }
  }

  abrirConfirmacionReactivacion(o: AdminOrder): void {
    this.mostrarOverride.set(false);
    this.overrideError.set('');
    this.motivoOverride.set('');
    this.confirmarReactivacion.set(o);
  }

  cerrarConfirmacionReactivacion(): void {
    if (this.reactivando()) return;
    this.confirmarReactivacion.set(null);
    this.mostrarOverride.set(false);
    this.overrideError.set('');
  }

  /**
   * Reactiva una orden atascada. El backend verifica el pago en EnZona:
   * si está pagado cambia estados, completa el pago y re-deduce stock.
   * Si EnZona no confirma, se ofrece el override manual auditado.
   */
  async confirmarReactivacionOrden(): Promise<void> {
    const orden = this.confirmarReactivacion();
    if (!orden || this.reactivando()) return;
    this.reactivando.set(true);
    try {
      const resultado = await this.adminService.reactivarOrden(orden.id);
      this.toastr.exito(this.t.translate('admin.order.reactivateSuccess', {
        id: orden.id,
        status: this.t.translate(this.statusKey(resultado.status)),
      }));
      this.confirmarReactivacion.set(null);
      this.mostrarOverride.set(false);
      await this.cargarOrdenes();
    } catch (e: any) {
      if (e?.status === 409) {
        // EnZona no confirmó automáticamente: pedir el override explícito.
        this.overrideError.set(e?.error?.message || e?.message || '');
        this.mostrarOverride.set(true);
      } else {
        this.toastr.error(e?.error?.message || e?.message || this.t.translate('admin.order.reactivateError'));
      }
    } finally {
      this.reactivando.set(false);
    }
  }

  /**
   * Override manual: el admin confirma que soporte de EnZona validó el pago
   * aunque la API no lo refleje. Queda auditado en el pago y el historial.
   */
  async confirmarOverrideReactivacion(): Promise<void> {
    const orden = this.confirmarReactivacion();
    if (!orden || this.reactivando()) return;
    this.reactivando.set(true);
    try {
      const resultado = await this.adminService.reactivarOrden(orden.id, {
        force: true,
        reason: this.motivoOverride().trim() || undefined,
      });
      this.toastr.exito(this.t.translate('admin.order.reactivateSuccessOverride', {
        id: orden.id,
        status: this.t.translate(this.statusKey(resultado.status)),
      }));
      this.confirmarReactivacion.set(null);
      this.mostrarOverride.set(false);
      await this.cargarOrdenes();
    } catch (e: any) {
      this.toastr.error(e?.error?.message || e?.message || this.t.translate('admin.order.reactivateError'));
    } finally {
      this.reactivando.set(false);
    }
  }

  onBusqueda(valor: string): void {
    this.filtroBusqueda.set(valor);
    this.pagina.set(1);
    if (this.buscarTimer) clearTimeout(this.buscarTimer);
    // 400 ms: no se dispara una petición por tecla (el gateway limita a 3/s).
    this.buscarTimer = setTimeout(() => void this.cargarOrdenes(), 400);
  }

  onEstadoFiltro(valor: string): void {
    this.filtroEstado.set(valor);
    this.pagina.set(1);
    void this.cargarOrdenes();
  }

  onFechaDesde(valor: string): void {
    this.filtroDesde.set(valor);
    this.pagina.set(1);
    void this.cargarOrdenes();
  }

  onFechaHasta(valor: string): void {
    this.filtroHasta.set(valor);
    this.pagina.set(1);
    void this.cargarOrdenes();
  }

  tieneFiltros(): boolean {
    return this.filtroBusqueda().trim() !== ''
      || this.filtroEstado() !== 'all'
      || this.filtroDesde() !== ''
      || this.filtroHasta() !== '';
  }

  limpiarFiltros(): void {
    this.filtroBusqueda.set('');
    this.filtroEstado.set('all');
    this.filtroDesde.set('');
    this.filtroHasta.set('');
    this.pagina.set(1);
    if (this.buscarTimer) clearTimeout(this.buscarTimer);
    void this.cargarOrdenes();
  }

  statusColor(s: string): string {
    return ORDER_STATUS_COLORS[s] || 'bg-gray-100 text-gray-700';
  }

  statusKey(s: string): string {
    return ORDER_STATUS_KEYS[s] || s;
  }

  formatDate(d: string): string {
    try {
      return new Date(d).toLocaleDateString('es-CU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return d;
    }
  }
}