import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService, AdminPickupLocation } from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';

@Component({
  selector: 'app-admin-pickup-locations',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TransPipe],
  template: `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-bold text-gray-800">{{ 'admin.pickup.title' | trans }}</h2>
        <button (click)="abrirCrear()" class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">{{ 'admin.pickup.new' | trans }}</button>
      </div>
      @if (cargando()) {
        <p class="text-gray-400 text-sm">{{ 'admin.overview.loading' | trans }}</p>
      } @else if (error()) {
        <p class="text-red-500 text-sm">{{ error() }}</p>
      } @else if (puntos().length === 0) {
        <p class="text-gray-500 text-sm">{{ 'admin.pickup.empty' | trans }}</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white rounded-lg shadow text-sm">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-2 text-left text-gray-600">ID</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.pickup.name' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.pickup.address' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.pickup.municipality' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.pickup.province' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.pickup.schedule' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.pickup.phone' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.common.active' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.pickup.actions' | trans }}</th>
              </tr>
            </thead>
            <tbody>
              @for (p of puntos(); track p.id) {
                <tr class="border-b hover:bg-gray-50">
                  <td class="px-4 py-2 text-gray-500">{{ p.id }}</td>
                  <td class="px-4 py-2 font-medium text-gray-800">{{ p.nombre }}</td>
                  <td class="px-4 py-2 text-gray-600">{{ p.direccion }}</td>
                  <td class="px-4 py-2 text-gray-600">{{ p.municipio }}</td>
                  <td class="px-4 py-2 text-gray-600">{{ p.provincia }}</td>
                  <td class="px-4 py-2 text-gray-600">{{ p.horario || '—' }}</td>
                  <td class="px-4 py-2 text-gray-600">{{ p.telefono || '—' }}</td>
                  <td class="px-4 py-2 text-center">
                    <span
                      class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full"
                      [class]="p.activo ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'">
                      {{ (p.activo ? 'admin.common.yes' : 'admin.common.no') | trans }}
                    </span>
                  </td>
                  <td class="px-4 py-2 text-center whitespace-nowrap">
                    <button (click)="editar(p)" class="text-blue-600 hover:underline text-xs">{{ 'admin.action.edit' | trans }}</button>
                    <button (click)="toggleActivo(p)" class="text-xs hover:underline ml-2" [class]="p.activo ? 'text-orange-600' : 'text-green-600'">
                      {{ (p.activo ? 'admin.pickup.deactivate' : 'admin.pickup.activate') | trans }}
                    </button>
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
          <div class="bg-white rounded-lg shadow-xl p-6 w-full max-w-lg space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 class="text-lg font-bold text-gray-800">{{ (modoEdicion() ? 'admin.pickup.editTitle' : 'admin.pickup.createTitle') | trans }}</h3>
            <div class="grid grid-cols-2 gap-4">
              <div class="col-span-2">
                <label for="pickup-nombre" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.pickup.name' | trans }}</label>
                <input id="pickup-nombre" [(ngModel)]="formNombre" class="w-full border rounded px-3 py-2 text-sm" placeholder="Tienda Central" />
              </div>
              <div class="col-span-2">
                <label for="pickup-direccion" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.pickup.address' | trans }}</label>
                <input id="pickup-direccion" [(ngModel)]="formDireccion" class="w-full border rounded px-3 py-2 text-sm" placeholder="Calle 23 e/ 1ra y 3ra" />
              </div>
              <div>
                <label for="pickup-municipio" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.pickup.municipality' | trans }}</label>
                <input id="pickup-municipio" [(ngModel)]="formMunicipio" class="w-full border rounded px-3 py-2 text-sm" placeholder="Plaza" />
              </div>
              <div>
                <label for="pickup-provincia" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.pickup.province' | trans }}</label>
                <input id="pickup-provincia" [(ngModel)]="formProvincia" class="w-full border rounded px-3 py-2 text-sm" placeholder="La Habana" />
              </div>
              <div>
                <label for="pickup-horario" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.pickup.schedule' | trans }}</label>
                <input id="pickup-horario" [(ngModel)]="formHorario" class="w-full border rounded px-3 py-2 text-sm" placeholder="L-V 9:00-17:00" />
              </div>
              <div>
                <label for="pickup-telefono" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.pickup.phone' | trans }}</label>
                <input id="pickup-telefono" [(ngModel)]="formTelefono" class="w-full border rounded px-3 py-2 text-sm" placeholder="+53 7 123 4567" />
              </div>
              <div class="col-span-2 flex items-center">
                <label class="flex items-center gap-2 text-sm text-gray-700">
                  <input [(ngModel)]="formActivo" type="checkbox" class="rounded" /> {{ 'admin.common.active' | trans }}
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
export class AdminPickupLocationsComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  cargando = signal(true);
  error = signal<string | null>(null);
  puntos = signal<AdminPickupLocation[]>([]);
  mostrarFormulario = signal(false);
  formularioError = signal<string | null>(null);
  modoEdicion = signal(false);
  guardando = signal(false);

  formNombre = '';
  formDireccion = '';
  formMunicipio = '';
  formProvincia = '';
  formHorario = '';
  formTelefono = '';
  formActivo = false;

  private editId = signal<number | null>(null);

  constructor() { void this.cargar(); }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.puntos.set(await this.adminService.obtenerPuntosRecogidaTodos());
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.loadError'));
    } finally {
      this.cargando.set(false);
    }
  }

  abrirCrear(): void {
    this.modoEdicion.set(false);
    this.editId.set(null);
    this.formNombre = '';
    this.formDireccion = '';
    this.formMunicipio = '';
    this.formProvincia = '';
    this.formHorario = '';
    this.formTelefono = '';
    this.formActivo = true;
    this.formularioError.set(null);
    this.mostrarFormulario.set(true);
  }

  editar(p: AdminPickupLocation): void {
    this.modoEdicion.set(true);
    this.editId.set(p.id);
    this.formNombre = p.nombre;
    this.formDireccion = p.direccion;
    this.formMunicipio = p.municipio;
    this.formProvincia = p.provincia;
    this.formHorario = p.horario || '';
    this.formTelefono = p.telefono || '';
    this.formActivo = p.activo;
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
    if (!this.formNombre || !this.formDireccion || !this.formProvincia) {
      this.formularioError.set(this.t.translate('admin.pickup.requiredFields'));
      return;
    }

    const payload = {
      nombre: this.formNombre,
      direccion: this.formDireccion,
      municipio: this.formMunicipio,
      provincia: this.formProvincia,
      horario: this.formHorario || undefined,
      telefono: this.formTelefono || undefined,
      activo: this.formActivo,
    };

    this.guardando.set(true);
    try {
      const id = this.editId();
      const editando = id !== null && this.modoEdicion();
      if (editando) {
        await this.adminService.actualizarPuntoRecogida(id, payload);
      } else {
        await this.adminService.crearPuntoRecogida(payload);
      }
      this.mostrarFormulario.set(false);
      this.modoEdicion.set(false);
      this.editId.set(null);
      await this.cargar();
      this.toastr.exito(this.t.translate(editando ? 'admin.pickup.updated' : 'admin.pickup.created'));
    } catch (e: any) {
      this.formularioError.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    } finally {
      this.guardando.set(false);
    }
  }

  async toggleActivo(p: AdminPickupLocation): Promise<void> {
    try {
      await this.adminService.actualizarPuntoRecogida(p.id, { activo: !p.activo });
      await this.cargar();
      this.toastr.exito(this.t.translate(p.activo ? 'admin.pickup.deactivated' : 'admin.pickup.activated'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    }
  }
}