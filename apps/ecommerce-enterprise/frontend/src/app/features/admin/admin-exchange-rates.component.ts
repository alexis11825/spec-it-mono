import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService, ExchangeRateItem } from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';

@Component({
  selector: 'app-admin-exchange-rates',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TransPipe],
  template: `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-bold text-gray-800">{{ 'admin.rates.title' | trans }}</h2>
        <button (click)="abrirCrear()" class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">{{ 'admin.rates.new' | trans }}</button>
      </div>
      @if (cargando()) {
        <p class="text-gray-400 text-sm">{{ 'admin.overview.loading' | trans }}</p>
      } @else if (error()) {
        <p class="text-red-500 text-sm">{{ error() }}</p>
      } @else if (tasas().length === 0) {
        <p class="text-gray-500 text-sm">{{ 'admin.rates.empty' | trans }}</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white rounded-lg shadow text-sm">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-2 text-left text-gray-600">ID</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.rates.from' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.rates.to' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.rates.rate' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.rates.updatedAt' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.order.actions' | trans }}</th>
              </tr>
            </thead>
            <tbody>
              @for (t of tasas(); track t.id) {
                <tr class="border-b hover:bg-gray-50">
                  <td class="px-4 py-2 text-gray-500">{{ t.id }}</td>
                  <td class="px-4 py-2 font-medium text-gray-800">{{ t.fromCurrency }}</td>
                  <td class="px-4 py-2 font-medium text-gray-800">{{ t.toCurrency }}</td>
                  <td class="px-4 py-2 text-right text-green-700 font-bold">{{ t.rate }}</td>
                  <td class="px-4 py-2 text-gray-500 text-xs">{{ formatDate(t.updatedAt || t.createdAt) }}</td>
                  <td class="px-4 py-2 text-center whitespace-nowrap">
                    <button (click)="editar(t)" class="text-blue-600 hover:underline text-xs">{{ 'admin.action.edit' | trans }}</button>
                    <button (click)="eliminar(t)" class="text-red-600 hover:underline text-xs ml-2">{{ 'admin.action.delete' | trans }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (mostrarFormulario()) {
        <div
          class="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
          (click)="$event.target === $event.currentTarget && cerrarFormulario()"
          (keydown.escape)="cerrarFormulario()"
          tabindex="0"
          role="dialog"
          aria-modal="true">
          <div class="bg-white rounded-lg shadow-xl p-6 w-full max-w-md space-y-4">
            <h3 class="text-lg font-bold text-gray-800">{{ (modoEdicion() ? 'admin.rates.editTitle' : 'admin.rates.createTitle') | trans }}</h3>
            <div class="grid grid-cols-3 gap-3">
              <div>
                <label for="tasa-from" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.rates.from' | trans }}</label>
                <select id="tasa-from" [(ngModel)]="formFrom" [disabled]="modoEdicion()" class="w-full border rounded px-3 py-2 text-sm disabled:bg-gray-100">
                  @for (c of monedas; track c) { <option [value]="c">{{ c }}</option> }
                </select>
              </div>
              <div>
                <label for="tasa-to" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.rates.to' | trans }}</label>
                <select id="tasa-to" [(ngModel)]="formTo" [disabled]="modoEdicion()" class="w-full border rounded px-3 py-2 text-sm disabled:bg-gray-100">
                  @for (c of monedas; track c) { <option [value]="c">{{ c }}</option> }
                </select>
              </div>
              <div>
                <label for="tasa-rate" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.rates.rate' | trans }}</label>
                <input id="tasa-rate" [(ngModel)]="formRate" type="number" step="0.00000001" class="w-full border rounded px-3 py-2 text-sm" placeholder="1.00" />
              </div>
            </div>
            <p class="text-xs text-gray-400">{{ 'admin.rates.hint' | trans }}</p>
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
export class AdminExchangeRatesComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  cargando = signal(true);
  error = signal<string | null>(null);
  tasas = signal<ExchangeRateItem[]>([]);
  mostrarFormulario = signal(false);
  formularioError = signal<string | null>(null);
  modoEdicion = signal(false);
  guardando = signal(false);

  readonly monedas = ['CUP', 'MLC', 'USD'];
  formFrom = 'CUP';
  formTo = 'MLC';
  formRate = 1;

  private editId = signal<number | null>(null);

  constructor() { void this.cargar(); }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try { this.tasas.set(await this.adminService.obtenerTasas()); }
    catch (e: any) { this.error.set(e?.message || this.t.translate('admin.action.loadError')); }
    finally { this.cargando.set(false); }
  }

  abrirCrear(): void {
    this.modoEdicion.set(false);
    this.editId.set(null);
    this.formFrom = 'CUP';
    this.formTo = 'MLC';
    this.formRate = 1;
    this.formularioError.set(null);
    this.mostrarFormulario.set(true);
  }

  editar(tasa: ExchangeRateItem): void {
    this.modoEdicion.set(true);
    this.editId.set(tasa.id);
    this.formFrom = tasa.fromCurrency;
    this.formTo = tasa.toCurrency;
    this.formRate = tasa.rate;
    this.formularioError.set(null);
    this.mostrarFormulario.set(true);
  }

  cerrarFormulario(): void {
    this.mostrarFormulario.set(false);
    this.formularioError.set(null);
    this.editId.set(null);
  }

  async guardar(): Promise<void> {
    this.formularioError.set(null);
    if (this.formFrom === this.formTo) {
      this.formularioError.set(this.t.translate('admin.rates.sameCurrency'));
      return;
    }
    if (!(Number(this.formRate) > 0)) {
      this.formularioError.set(this.t.translate('admin.rates.invalidRate'));
      return;
    }
    this.guardando.set(true);
    try {
      const editando = this.modoEdicion() && this.editId() !== null;
      await this.adminService.crearTasa({
        fromCurrency: this.formFrom,
        toCurrency: this.formTo,
        rate: Number(this.formRate),
      });
      this.mostrarFormulario.set(false);
      await this.cargar();
      this.toastr.exito(this.t.translate(editando ? 'admin.rates.updated' : 'admin.rates.created'));
    } catch (e: any) {
      this.formularioError.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminar(tasa: ExchangeRateItem): Promise<void> {
    if (!confirm(this.t.translate('admin.rates.deleteConfirm'))) return;
    try {
      await this.adminService.eliminarTasa(tasa.id);
      await this.cargar();
      this.toastr.exito(this.t.translate('admin.rates.deleted'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.deleteError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.deleteError'));
    }
  }

  formatDate(d?: string): string {
    if (!d) return '—';
    try {
      return new Date(d).toLocaleDateString('es-CU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return d;
    }
  }
}