import { Component, ChangeDetectionStrategy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService, AdminCoupon } from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-coupons',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TransPipe, PaginationComponent],
  template: `
    <div class="space-y-4">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <h2 class="text-xl font-bold text-gray-800">{{ 'admin.coupons.title' | trans }}</h2>
        <div class="flex items-center gap-2 flex-wrap">
          <input
            type="text"
            [placeholder]="'admin.coupons.searchPlaceholder' | trans"
            class="border rounded px-3 py-1 text-sm w-52"
            [value]="busqueda()"
            (input)="onBusqueda($any($event.target).value)" />
          <select
            class="border rounded px-2 py-1 text-xs"
            [value]="filtroEstado()"
            (change)="onFiltroEstado($any($event.target).value)"
            [attr.aria-label]="'admin.coupons.filterStatus' | trans">
            <option value="all">{{ 'admin.coupons.statusAll' | trans }}</option>
            <option value="active">{{ 'admin.coupons.statusActive' | trans }}</option>
            <option value="inactive">{{ 'admin.coupons.statusInactive' | trans }}</option>
          </select>
          <button (click)="abrirCrear()" class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">{{ 'admin.coupons.new' | trans }}</button>
        </div>
      </div>
      @if (cargando()) {
        <p class="text-gray-400 text-sm">{{ 'admin.overview.loading' | trans }}</p>
      } @else if (error()) {
        <p class="text-red-500 text-sm">{{ error() }}</p>
      } @else if (cupones().length === 0) {
        <p class="text-gray-500 text-sm">{{ 'admin.coupons.empty' | trans }}</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white rounded-lg shadow text-sm">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-2 text-left text-gray-600">ID</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.coupons.code' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.coupons.discount' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.coupons.description' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.coupons.usage' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.coupons.validUntil' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.coupons.freeShipping' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.coupons.minOrder' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.order.statusLabel' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.order.actions' | trans }}</th>
              </tr>
            </thead>
            <tbody>
              @for (c of cuponesPagina(); track c.id) {
                <tr class="border-b hover:bg-gray-50">
                  <td class="px-4 py-2 text-gray-500">{{ c.id }}</td>
                  <td class="px-4 py-2 font-mono font-medium text-gray-800">{{ c.code }}</td>
                  <td class="px-4 py-2 text-right text-green-700 font-semibold">{{ c.discountPercent }}%</td>
                  <td class="px-4 py-2 text-gray-600">{{ c.description || '—' }}</td>
                  <td class="px-4 py-2 text-center text-gray-700">{{ c.usedCount ?? 0 }} / {{ c.usageLimit ?? ('admin.coupons.unlimited' | trans) }}</td>
                  <td class="px-4 py-2 text-center text-gray-600">{{ c.validUntil || '—' }}</td>
                  <td class="px-4 py-2 text-center">{{ c.freeShipping ? '✓' : '—' }}</td>
                  <td class="px-4 py-2 text-right text-gray-600">{{ c.minOrderAmount ?? '—' }}</td>
                  <td class="px-4 py-2 text-center">
                    <span
                      class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full"
                      [class]="c.activo !== false ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'">
                      {{ (c.activo !== false ? 'admin.common.active' : 'admin.common.inactive') | trans }}
                    </span>
                  </td>
                  <td class="px-4 py-2 text-center whitespace-nowrap">
                    <button (click)="editar(c)" class="text-blue-600 hover:underline text-xs">{{ 'admin.action.edit' | trans }}</button>
                    <button (click)="eliminar(c.id)" class="text-red-600 hover:underline text-xs ml-2">{{ 'admin.action.delete' | trans }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-pagination
          [pagina]="pagina()"
          [pageSize]="tamanoPagina()"
          [total]="cuponesFiltrados().length"
          (pageChange)="pagina.set($event)"
          (pageSizeChange)="cambiarTamanoPagina($event)" />
      }

      @if (mostrarFormulario()) {
        <div
          class="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
          (click)="$event.target === $event.currentTarget && cerrarFormulario()"
          (keydown.escape)="cerrarFormulario()"
          tabindex="0"
          role="dialog"
          aria-modal="true">
          <div class="bg-white rounded-lg shadow-xl p-6 w-full max-w-lg space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 class="text-lg font-bold text-gray-800">{{ (modoEdicion() ? 'admin.coupons.editTitle' : 'admin.coupons.createTitle') | trans }}</h3>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label for="cupon-code" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.coupons.code' | trans }}</label>
                <input id="cupon-code" [(ngModel)]="formCode" class="w-full border rounded px-3 py-2 text-sm" placeholder="SUMMER2026" />
              </div>
              <div>
                <label for="cupon-discount" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.coupons.discount' | trans }}</label>
                <input id="cupon-discount" [(ngModel)]="formDiscount" type="number" min="1" max="100" class="w-full border rounded px-3 py-2 text-sm" placeholder="10" />
              </div>
              <div class="col-span-2">
                <label for="cupon-description" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.coupons.description' | trans }}</label>
                <input id="cupon-description" [(ngModel)]="formDescription" class="w-full border rounded px-3 py-2 text-sm" />
              </div>
              <div>
                <label for="cupon-min-order" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.coupons.minOrder' | trans }}</label>
                <input id="cupon-min-order" [(ngModel)]="formMinOrder" type="number" min="0" class="w-full border rounded px-3 py-2 text-sm" placeholder="0" />
              </div>
              <div>
                <label for="cupon-usage-limit" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.coupons.usageLimit' | trans }}</label>
                <input id="cupon-usage-limit" [(ngModel)]="formUsageLimit" type="number" min="0" class="w-full border rounded px-3 py-2 text-sm" [placeholder]="'admin.coupons.unlimited' | trans" />
              </div>
              <div>
                <label for="cupon-per-user-limit" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.coupons.perUserLimit' | trans }}</label>
                <input id="cupon-per-user-limit" [(ngModel)]="formPerUserLimit" type="number" min="1" class="w-full border rounded px-3 py-2 text-sm" placeholder="1" />
              </div>
              <div>
                <label for="cupon-valid-until" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.coupons.validUntil' | trans }}</label>
                <input id="cupon-valid-until" [(ngModel)]="formValidUntil" type="date" class="w-full border rounded px-3 py-2 text-sm" />
              </div>
              <div class="col-span-2 flex items-center">
                <label class="flex items-center gap-2 text-sm text-gray-700">
                  <input [(ngModel)]="formFreeShipping" type="checkbox" class="rounded" /> {{ 'admin.coupons.freeShipping' | trans }}
                </label>
              </div>
            </div>
            @if (formularioError()) {
              <p class="text-red-500 text-sm">{{ formularioError() }}</p>
            }
            <div class="flex justify-end gap-3 pt-2">
              <button (click)="cerrarFormulario()" class="px-4 py-2 text-sm text-gray-600 border rounded hover:bg-gray-50">{{ 'admin.action.cancel' | trans }}</button>
              <button (click)="guardar()" [disabled]="guardando()" class="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">
                {{ (guardando() ? 'admin.action.saving' : 'admin.action.save') | trans }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminCouponsComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  cargando = signal(true);
  error = signal<string | null>(null);
  cupones = signal<AdminCoupon[]>([]);
  busqueda = signal('');
  filtroEstado = signal<'all' | 'active' | 'inactive'>('all');
  pagina = signal(1);
  tamanoPagina = signal(20);

  readonly cuponesFiltrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const estado = this.filtroEstado();
    return this.cupones().filter(c => {
      if (q) {
        const coincide = c.code.toLowerCase().includes(q)
          || (c.description ?? '').toLowerCase().includes(q);
        if (!coincide) return false;
      }
      if (estado === 'active' && c.activo === false) return false;
      if (estado === 'inactive' && c.activo !== false) return false;
      return true;
    });
  });

  readonly cuponesPagina = computed(() => {
    const desde = (this.pagina() - 1) * this.tamanoPagina();
    return this.cuponesFiltrados().slice(desde, desde + this.tamanoPagina());
  });

  mostrarFormulario = signal(false);
  formularioError = signal<string | null>(null);
  modoEdicion = signal(false);
  guardando = signal(false);

  private editId = signal<number | null>(null);

  formCode = '';
  formDiscount = 10;
  formDescription = '';
  formMinOrder = 0;
  formUsageLimit = 0;
  formPerUserLimit = 1;
  formValidUntil = '';
  formFreeShipping = false;

  constructor() { void this.cargarCupones(); }

  onBusqueda(valor: string): void {
    this.busqueda.set(valor);
    this.pagina.set(1);
  }

  onFiltroEstado(valor: string): void {
    this.filtroEstado.set(valor as 'all' | 'active' | 'inactive');
    this.pagina.set(1);
  }

  cambiarTamanoPagina(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.pagina.set(1);
  }

  async cargarCupones(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.cupones.set(await this.adminService.obtenerCupones());
      this.pagina.set(1);
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.loadError'));
    } finally {
      this.cargando.set(false);
    }
  }

  abrirCrear(): void {
    this.modoEdicion.set(false);
    this.editId.set(null);
    this.resetForm();
    this.formularioError.set(null);
    this.mostrarFormulario.set(true);
  }

  editar(c: AdminCoupon): void {
    this.modoEdicion.set(true);
    this.editId.set(c.id);
    this.formCode = c.code;
    this.formDiscount = c.discountPercent;
    this.formDescription = c.description || '';
    this.formMinOrder = c.minOrderAmount || 0;
    this.formUsageLimit = c.usageLimit || 0;
    this.formPerUserLimit = c.perUserLimit || 1;
    this.formValidUntil = c.validUntil ? String(c.validUntil).slice(0, 10) : '';
    this.formFreeShipping = c.freeShipping ?? false;
    this.formularioError.set(null);
    this.mostrarFormulario.set(true);
  }

  cerrarFormulario(): void {
    this.mostrarFormulario.set(false);
    this.modoEdicion.set(false);
    this.editId.set(null);
    this.formularioError.set(null);
    this.resetForm();
  }

  private resetForm(): void {
    this.formCode = '';
    this.formDiscount = 10;
    this.formDescription = '';
    this.formMinOrder = 0;
    this.formUsageLimit = 0;
    this.formPerUserLimit = 1;
    this.formValidUntil = '';
    this.formFreeShipping = false;
  }

  async guardar(): Promise<void> {
    this.formularioError.set(null);

    if (!this.formCode.trim()) {
      this.formularioError.set(this.t.translate('admin.coupons.requiredCode'));
      return;
    }
    if (!(this.formDiscount > 0) || this.formDiscount > 100) {
      this.formularioError.set(this.t.translate('admin.coupons.invalidDiscount'));
      return;
    }

    const payload: Partial<AdminCoupon> = {
      code: this.formCode.trim().toUpperCase(),
      discountPercent: this.formDiscount,
      description: this.formDescription || undefined,
      minOrderAmount: this.formMinOrder > 0 ? this.formMinOrder : undefined,
      usageLimit: this.formUsageLimit > 0 ? this.formUsageLimit : undefined,
      perUserLimit: this.formPerUserLimit > 0 ? this.formPerUserLimit : undefined,
      validUntil: this.formValidUntil || undefined,
      freeShipping: this.formFreeShipping,
    };

    this.guardando.set(true);
    try {
      const editando = this.modoEdicion() && this.editId() !== null;
      if (editando) {
        await this.adminService.actualizarCupon(this.editId()!, payload);
      } else {
        await this.adminService.crearCupon({ ...payload, activo: true });
      }
      this.mostrarFormulario.set(false);
      this.modoEdicion.set(false);
      this.editId.set(null);
      await this.cargarCupones();
      this.toastr.exito(this.t.translate(editando ? 'admin.coupons.updated' : 'admin.coupons.created'));
    } catch (e: any) {
      this.formularioError.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminar(id: number): Promise<void> {
    if (!confirm(this.t.translate('admin.action.confirmDelete'))) return;
    try {
      await this.adminService.eliminarCupon(id);
      await this.cargarCupones();
      this.toastr.exito(this.t.translate('admin.coupons.deleted'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.deleteError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.deleteError'));
    }
  }
}