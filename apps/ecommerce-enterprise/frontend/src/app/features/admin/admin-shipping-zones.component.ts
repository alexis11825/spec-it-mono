import { Component, ChangeDetectionStrategy, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService, AdminShippingZone, AdminShippingLocalidad } from './admin.service';
import { PROVINCIAS_CUBA } from '../../core/interfaces';
import { TransPipe, TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-shipping-zones',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TransPipe, DecimalPipe, PaginationComponent],
  template: `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-bold text-gray-800">{{ 'admin.shipping.title' | trans }}</h2>
        <div class="flex gap-2">
          <button (click)="cambiarPestana('zonas')"
            class="px-4 py-2 rounded-lg text-sm cursor-pointer border-none"
            [class]="pestana() === 'zonas' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'">
            {{ 'admin.shipping.tabZones' | trans }}
          </button>
          <button (click)="cambiarPestana('localidades')"
            class="px-4 py-2 rounded-lg text-sm cursor-pointer border-none"
            [class]="pestana() === 'localidades' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'">
            {{ 'admin.shipping.tabLocalities' | trans }}
          </button>
        </div>
      </div>

      @if (pestana() === 'zonas') {
      <div class="flex items-center justify-between gap-4 flex-wrap">
        <p class="text-xs text-gray-500">{{ 'admin.shipping.help' | trans }}</p>
        <div class="flex items-center gap-2">
          <input
            type="text"
            [placeholder]="'admin.shipping.searchPlaceholder' | trans"
            class="border rounded px-3 py-1 text-sm w-48"
            [value]="busquedaZonas()"
            (input)="onBusquedaZonas($any($event.target).value)" />
          <button (click)="abrirCrear()" class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">{{ 'admin.shipping.new' | trans }}</button>
        </div>
      </div>

      @if (cargando()) {
        <p class="text-gray-400 text-sm">{{ 'admin.overview.loading' | trans }}</p>
      } @else if (error()) {
        <p class="text-red-500 text-sm">{{ error() }}</p>
      } @else if (zonas().length === 0) {
        <p class="text-gray-500 text-sm">{{ 'admin.shipping.empty' | trans }}</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white rounded-lg shadow text-sm">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.shipping.zone' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.shipping.provinces' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.shipping.flatRate' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.shipping.freeFrom' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.shipping.perKg' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.shipping.methods' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.common.active' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.pickup.actions' | trans }}</th>
              </tr>
            </thead>
            <tbody>
              @for (z of zonasPagina(); track z.id) {
                <tr class="border-b hover:bg-gray-50">
                  <td class="px-4 py-2 font-medium text-gray-800">{{ z.nombre }}</td>
                  <td class="px-4 py-2 text-gray-600">{{ z.provincias.join(', ') }}</td>
                  <td class="px-4 py-2 text-right text-gray-600">{{ z.tarifaFija | number:'1.2-2' }}</td>
                  <td class="px-4 py-2 text-right text-gray-600">{{ z.envioGratisDesde === null ? '—' : (z.envioGratisDesde | number:'1.2-2') }}</td>
                  <td class="px-4 py-2 text-right text-gray-600">{{ z.tarifaPorKg === null ? '—' : (z.tarifaPorKg | number:'1.2-2') }}</td>
                  <td class="px-4 py-2 text-gray-600">{{ z.metodosEnvio.join(', ') || '—' }}</td>
                  <td class="px-4 py-2 text-center">
                    <span
                      class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full"
                      [class]="z.activo ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'">
                      {{ (z.activo ? 'admin.common.yes' : 'admin.common.no') | trans }}
                    </span>
                  </td>
                  <td class="px-4 py-2 text-center whitespace-nowrap">
                    <button (click)="editar(z)" class="text-blue-600 hover:underline text-xs">{{ 'admin.action.edit' | trans }}</button>
                    <button (click)="toggleActivo(z)" class="text-xs hover:underline ml-2" [class]="z.activo ? 'text-orange-600' : 'text-green-600'">
                      {{ (z.activo ? 'admin.pickup.deactivate' : 'admin.pickup.activate') | trans }}
                    </button>
                    <button (click)="eliminar(z)" class="text-red-600 hover:underline text-xs ml-2">{{ 'admin.action.delete' | trans }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-pagination
          [pagina]="paginaZonas()"
          [pageSize]="tamanoPagina()"
          [total]="zonasFiltradas().length"
          (pageChange)="paginaZonas.set($event)"
          (pageSizeChange)="cambiarTamanoPagina($event)" />
      }
      } @else {
      <!-- Localidades (pueblos con tarifa propia) -->
      <div class="flex items-center justify-between gap-4 flex-wrap">
        <p class="text-xs text-gray-500">{{ 'admin.localities.help' | trans }}</p>
        <div class="flex items-center gap-2">
          <input
            type="text"
            [placeholder]="'admin.localities.searchPlaceholder' | trans"
            class="border rounded px-3 py-1 text-sm w-48"
            [value]="busquedaLocalidades()"
            (input)="onBusquedaLocalidades($any($event.target).value)" />
          <button (click)="abrirCrearLocalidad()" class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">{{ 'admin.localities.new' | trans }}</button>
        </div>
      </div>

      @if (localidadesCargando()) {
        <p class="text-gray-400 text-sm">{{ 'admin.overview.loading' | trans }}</p>
      } @else if (localidadesError()) {
        <p class="text-red-500 text-sm">{{ localidadesError() }}</p>
      } @else if (localidades().length === 0) {
        <p class="text-gray-500 text-sm">{{ 'admin.localities.empty' | trans }}</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white rounded-lg shadow text-sm">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.localities.province' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.localities.municipality' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.localities.town' | trans }}</th>
                <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.localities.flatRate' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.common.active' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.pickup.actions' | trans }}</th>
              </tr>
            </thead>
            <tbody>
              @for (l of localidadesPagina(); track l.id) {
                <tr class="border-b hover:bg-gray-50">
                  <td class="px-4 py-2 text-gray-600">{{ l.provincia }}</td>
                  <td class="px-4 py-2 text-gray-600">{{ l.municipio }}</td>
                  <td class="px-4 py-2 font-medium text-gray-800">{{ l.nombre }}</td>
                  <td class="px-4 py-2 text-right text-gray-600">{{ l.tarifaFija | number:'1.2-2' }}</td>
                  <td class="px-4 py-2 text-center">
                    <span
                      class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full"
                      [class]="l.activo ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'">
                      {{ (l.activo ? 'admin.common.yes' : 'admin.common.no') | trans }}
                    </span>
                  </td>
                  <td class="px-4 py-2 text-center whitespace-nowrap">
                    <button (click)="editarLocalidad(l)" class="text-blue-600 hover:underline text-xs">{{ 'admin.action.edit' | trans }}</button>
                    <button (click)="toggleActivoLocalidad(l)" class="text-xs hover:underline ml-2" [class]="l.activo ? 'text-orange-600' : 'text-green-600'">
                      {{ (l.activo ? 'admin.pickup.deactivate' : 'admin.pickup.activate') | trans }}
                    </button>
                    <button (click)="eliminarLocalidad(l)" class="text-red-600 hover:underline text-xs ml-2">{{ 'admin.action.delete' | trans }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-pagination
          [pagina]="paginaLocalidades()"
          [pageSize]="tamanoPagina()"
          [total]="localidadesFiltradas().length"
          (pageChange)="paginaLocalidades.set($event)"
          (pageSizeChange)="cambiarTamanoPagina($event)" />
      }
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
            <h3 class="text-lg font-bold text-gray-800">{{ (modoEdicion() ? 'admin.shipping.editTitle' : 'admin.shipping.createTitle') | trans }}</h3>
            <div class="grid grid-cols-2 gap-4">
              <div class="col-span-2">
                <label for="zona-nombre" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.shipping.zone' | trans }}</label>
                <input id="zona-nombre" [(ngModel)]="formNombre" class="w-full border rounded px-3 py-2 text-sm" placeholder="Habana" />
              </div>
              <div class="col-span-2">
                <label for="zona-provincias" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.shipping.provinces' | trans }}</label>
                <input id="zona-provincias" [(ngModel)]="formProvincias" class="w-full border rounded px-3 py-2 text-sm" placeholder="La Habana, Artemisa, Mayabeque" />
                <p class="text-xs text-gray-500 mt-1">{{ 'admin.shipping.provincesHint' | trans }}</p>
              </div>
              <div>
                <label for="zona-tarifa-fija" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.shipping.flatRate' | trans }}</label>
                <input id="zona-tarifa-fija" type="number" min="0" step="0.01" [(ngModel)]="formTarifaFija" class="w-full border rounded px-3 py-2 text-sm" />
              </div>
              <div>
                <label for="zona-gratis-desde" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.shipping.freeFrom' | trans }}</label>
                <input id="zona-gratis-desde" type="number" min="0" step="0.01" [(ngModel)]="formGratisDesde" class="w-full border rounded px-3 py-2 text-sm" placeholder="—" />
              </div>
              <div>
                <label for="zona-tarifa-kg" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.shipping.perKg' | trans }}</label>
                <input id="zona-tarifa-kg" type="number" min="0" step="0.01" [(ngModel)]="formTarifaKg" class="w-full border rounded px-3 py-2 text-sm" placeholder="—" />
              </div>
              <div>
                <label for="zona-metodos" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.shipping.methods' | trans }}</label>
                <input id="zona-metodos" [(ngModel)]="formMetodos" class="w-full border rounded px-3 py-2 text-sm" placeholder="mensajeria, punto" />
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

      @if (mostrarFormLocalidad()) {
        <div
          class="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
          (click)="$event.target === $event.currentTarget && cerrarFormLocalidad()"
          (keydown.escape)="cerrarFormLocalidad()"
          tabindex="0"
          role="dialog"
          aria-modal="true">
          <div class="bg-white rounded-lg shadow-xl p-6 w-full max-w-lg space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 class="text-lg font-bold text-gray-800">{{ (modoEdicionLocalidad() ? 'admin.localities.editTitle' : 'admin.localities.createTitle') | trans }}</h3>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label for="localidadProvincia" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.localities.province' | trans }}</label>
                <select id="localidadProvincia" [(ngModel)]="formLocalidadProvincia" class="w-full border rounded px-3 py-2 text-sm">
                  <option value="">{{ 'checkout.select' | trans }}</option>
                  @for (prov of provinciasCuba; track prov) {
                    <option [value]="prov">{{ prov }}</option>
                  }
                </select>
              </div>
              <div>
                <label for="localidadMunicipio" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.localities.municipality' | trans }}</label>
                <input id="localidadMunicipio" [(ngModel)]="formLocalidadMunicipio" class="w-full border rounded px-3 py-2 text-sm" placeholder="Isla de la Juventud" />
              </div>
              <div class="col-span-2">
                <label for="localidadNombre" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.localities.town' | trans }}</label>
                <input id="localidadNombre" [(ngModel)]="formLocalidadNombre" class="w-full border rounded px-3 py-2 text-sm" placeholder="Nueva Gerona" />
              </div>
              <div>
                <label for="localidadTarifa" class="block text-sm font-medium text-gray-700 mb-1">{{ 'admin.localities.flatRate' | trans }}</label>
                <input id="localidadTarifa" type="number" min="0" step="0.01" [(ngModel)]="formLocalidadTarifa" class="w-full border rounded px-3 py-2 text-sm" />
                <p class="text-xs text-gray-500 mt-1">{{ 'admin.localities.rateHint' | trans }}</p>
              </div>
              <div class="col-span-2 flex items-center">
                <label class="flex items-center gap-2 text-sm text-gray-700">
                  <input [(ngModel)]="formLocalidadActivo" type="checkbox" class="rounded" /> {{ 'admin.common.active' | trans }}
                </label>
              </div>
            </div>
            @if (localidadFormError()) {
              <p class="text-red-500 text-sm">{{ localidadFormError() }}</p>
            }
            <div class="flex justify-end gap-3 pt-2">
              <button (click)="cerrarFormLocalidad()" class="px-4 py-2 text-sm text-gray-600 border rounded hover:bg-gray-50">{{ 'admin.action.cancel' | trans }}</button>
              <button (click)="guardarLocalidad()" [disabled]="localidadGuardando()" class="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">
                {{ (localidadGuardando() ? 'admin.action.saving' : 'admin.action.save') | trans }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminShippingZonesComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  /** Pestaña activa: zonas provinciales o localidades (pueblos con tarifa propia). */
  pestana = signal<'zonas' | 'localidades'>('zonas');
  readonly provinciasCuba = PROVINCIAS_CUBA;

  cargando = signal(true);
  error = signal<string | null>(null);
  zonas = signal<AdminShippingZone[]>([]);
  busquedaZonas = signal('');
  paginaZonas = signal(1);
  busquedaLocalidades = signal('');
  paginaLocalidades = signal(1);
  tamanoPagina = signal(20);

  readonly zonasFiltradas = computed(() => {
    const q = this.busquedaZonas().trim().toLowerCase();
    if (!q) return this.zonas();
    return this.zonas().filter(z =>
      z.nombre.toLowerCase().includes(q)
      || z.provincias.some(p => p.toLowerCase().includes(q))
      || z.metodosEnvio.some(m => m.toLowerCase().includes(q)),
    );
  });

  readonly zonasPagina = computed(() => {
    const desde = (this.paginaZonas() - 1) * this.tamanoPagina();
    return this.zonasFiltradas().slice(desde, desde + this.tamanoPagina());
  });

  readonly localidadesFiltradas = computed(() => {
    const q = this.busquedaLocalidades().trim().toLowerCase();
    if (!q) return this.localidades();
    return this.localidades().filter(l =>
      l.provincia.toLowerCase().includes(q)
      || l.municipio.toLowerCase().includes(q)
      || l.nombre.toLowerCase().includes(q),
    );
  });

  readonly localidadesPagina = computed(() => {
    const desde = (this.paginaLocalidades() - 1) * this.tamanoPagina();
    return this.localidadesFiltradas().slice(desde, desde + this.tamanoPagina());
  });

  onBusquedaZonas(valor: string): void {
    this.busquedaZonas.set(valor);
    this.paginaZonas.set(1);
  }

  onBusquedaLocalidades(valor: string): void {
    this.busquedaLocalidades.set(valor);
    this.paginaLocalidades.set(1);
  }

  cambiarTamanoPagina(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.paginaZonas.set(1);
    this.paginaLocalidades.set(1);
  }

  mostrarFormulario = signal(false);
  formularioError = signal<string | null>(null);
  modoEdicion = signal(false);
  guardando = signal(false);

  formNombre = '';
  formProvincias = '';
  formTarifaFija = 0;
  formGratisDesde: number | null = null;
  formTarifaKg: number | null = null;
  formMetodos = '';
  formActivo = true;

  private editId = signal<number | null>(null);

  // ── Localidades (pueblos con tarifa propia) ──────────────
  localidadesCargando = signal(false);
  localidadesError = signal<string | null>(null);
  localidades = signal<AdminShippingLocalidad[]>([]);
  localidadesCargadas = signal(false);
  mostrarFormLocalidad = signal(false);
  localidadFormError = signal<string | null>(null);
  modoEdicionLocalidad = signal(false);
  localidadGuardando = signal(false);

  formLocalidadProvincia = '';
  formLocalidadMunicipio = '';
  formLocalidadNombre = '';
  formLocalidadTarifa = 0;
  formLocalidadActivo = true;

  private localidadEditId = signal<number | null>(null);

  constructor() { void this.cargar(); }

  /** Al abrir la pestaña de localidades se carga la lista una sola vez. */
  cambiarPestana(pestana: 'zonas' | 'localidades'): void {
    this.pestana.set(pestana);
    if (pestana === 'localidades' && !this.localidadesCargadas()) {
      void this.cargarLocalidades();
    }
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.zonas.set(await this.adminService.obtenerZonasEnvio(true));
      this.paginaZonas.set(1);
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
    this.formProvincias = '';
    this.formTarifaFija = 0;
    this.formGratisDesde = null;
    this.formTarifaKg = null;
    this.formMetodos = '';
    this.formActivo = true;
    this.formularioError.set(null);
    this.mostrarFormulario.set(true);
  }

  editar(z: AdminShippingZone): void {
    this.modoEdicion.set(true);
    this.editId.set(z.id);
    this.formNombre = z.nombre;
    this.formProvincias = z.provincias.join(', ');
    this.formTarifaFija = Number(z.tarifaFija);
    this.formGratisDesde = z.envioGratisDesde;
    this.formTarifaKg = z.tarifaPorKg;
    this.formMetodos = z.metodosEnvio.join(', ');
    this.formActivo = z.activo;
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
    const provincias = this.listar(this.formProvincias);
    if (!this.formNombre?.trim() || provincias.length === 0) {
      this.formularioError.set(this.t.translate('admin.shipping.requiredFields'));
      return;
    }

    const payload: Partial<AdminShippingZone> = {
      nombre: this.formNombre.trim(),
      provincias,
      tarifaFija: Number(this.formTarifaFija) || 0,
      envioGratisDesde: this.formGratisDesde === null || (this.formGratisDesde as unknown as string) === '' ? null : Number(this.formGratisDesde),
      tarifaPorKg: this.formTarifaKg === null || (this.formTarifaKg as unknown as string) === '' ? null : Number(this.formTarifaKg),
      metodosEnvio: this.listar(this.formMetodos),
      activo: this.formActivo,
    };

    this.guardando.set(true);
    try {
      const id = this.editId();
      const editando = id !== null && this.modoEdicion();
      if (editando) {
        await this.adminService.actualizarZonaEnvio(id, payload);
      } else {
        await this.adminService.crearZonaEnvio(payload);
      }
      this.mostrarFormulario.set(false);
      this.modoEdicion.set(false);
      this.editId.set(null);
      await this.cargar();
      this.toastr.exito(this.t.translate(editando ? 'admin.shipping.updated' : 'admin.shipping.created'));
    } catch (e: any) {
      this.formularioError.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    } finally {
      this.guardando.set(false);
    }
  }

  async toggleActivo(z: AdminShippingZone): Promise<void> {
    try {
      await this.adminService.actualizarZonaEnvio(z.id, { activo: !z.activo });
      await this.cargar();
      this.toastr.exito(this.t.translate(z.activo ? 'admin.shipping.deactivated' : 'admin.shipping.activated'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    }
  }

  async eliminar(z: AdminShippingZone): Promise<void> {
    if (!confirm(this.t.translate('admin.shipping.confirmDelete', { zona: z.nombre }))) return;
    try {
      await this.adminService.eliminarZonaEnvio(z.id);
      await this.cargar();
      this.toastr.exito(this.t.translate('admin.shipping.deleted'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    }
  }

  // ── Localidades: carga y CRUD ────────────────────────────

  async cargarLocalidades(): Promise<void> {
    this.localidadesCargando.set(true);
    this.localidadesError.set(null);
    try {
      this.localidades.set(await this.adminService.obtenerLocalidadesEnvio(true));
      this.paginaLocalidades.set(1);
      this.localidadesCargadas.set(true);
    } catch (e: any) {
      this.localidadesError.set(e?.message || this.t.translate('admin.action.loadError'));
    } finally {
      this.localidadesCargando.set(false);
    }
  }

  abrirCrearLocalidad(): void {
    this.modoEdicionLocalidad.set(false);
    this.localidadEditId.set(null);
    this.formLocalidadProvincia = '';
    this.formLocalidadMunicipio = '';
    this.formLocalidadNombre = '';
    this.formLocalidadTarifa = 0;
    this.formLocalidadActivo = true;
    this.localidadFormError.set(null);
    this.mostrarFormLocalidad.set(true);
  }

  editarLocalidad(l: AdminShippingLocalidad): void {
    this.modoEdicionLocalidad.set(true);
    this.localidadEditId.set(l.id);
    this.formLocalidadProvincia = l.provincia;
    this.formLocalidadMunicipio = l.municipio;
    this.formLocalidadNombre = l.nombre;
    this.formLocalidadTarifa = Number(l.tarifaFija);
    this.formLocalidadActivo = l.activo;
    this.localidadFormError.set(null);
    this.mostrarFormLocalidad.set(true);
  }

  cerrarFormLocalidad(): void {
    this.mostrarFormLocalidad.set(false);
    this.localidadFormError.set(null);
    this.localidadEditId.set(null);
  }

  async guardarLocalidad(): Promise<void> {
    this.localidadFormError.set(null);
    if (!this.formLocalidadProvincia || !this.formLocalidadMunicipio?.trim() || !this.formLocalidadNombre?.trim()) {
      this.localidadFormError.set(this.t.translate('admin.localities.requiredFields'));
      return;
    }
    if (this.formLocalidadTarifa === null || (this.formLocalidadTarifa as unknown as string) === '' || Number(this.formLocalidadTarifa) < 0) {
      this.localidadFormError.set(this.t.translate('admin.localities.requiredFields'));
      return;
    }

    const payload: Partial<AdminShippingLocalidad> = {
      provincia: this.formLocalidadProvincia,
      municipio: this.formLocalidadMunicipio.trim(),
      nombre: this.formLocalidadNombre.trim(),
      tarifaFija: Number(this.formLocalidadTarifa),
      activo: this.formLocalidadActivo,
    };

    this.localidadGuardando.set(true);
    try {
      const id = this.localidadEditId();
      const editando = id !== null && this.modoEdicionLocalidad();
      if (editando) {
        await this.adminService.actualizarLocalidadEnvio(id, payload);
      } else {
        await this.adminService.crearLocalidadEnvio(payload);
      }
      this.mostrarFormLocalidad.set(false);
      this.modoEdicionLocalidad.set(false);
      this.localidadEditId.set(null);
      await this.cargarLocalidades();
      this.toastr.exito(this.t.translate(editando ? 'admin.localities.updated' : 'admin.localities.created'));
    } catch (e: any) {
      this.localidadFormError.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    } finally {
      this.localidadGuardando.set(false);
    }
  }

  async toggleActivoLocalidad(l: AdminShippingLocalidad): Promise<void> {
    try {
      await this.adminService.actualizarLocalidadEnvio(l.id, { activo: !l.activo });
      await this.cargarLocalidades();
      this.toastr.exito(this.t.translate(l.activo ? 'admin.localities.deactivated' : 'admin.localities.activated'));
    } catch (e: any) {
      this.localidadesError.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    }
  }

  async eliminarLocalidad(l: AdminShippingLocalidad): Promise<void> {
    if (!confirm(this.t.translate('admin.localities.confirmDelete', { pueblo: l.nombre }))) return;
    try {
      await this.adminService.eliminarLocalidadEnvio(l.id);
      await this.cargarLocalidades();
      this.toastr.exito(this.t.translate('admin.localities.deleted'));
    } catch (e: any) {
      this.localidadesError.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    }
  }

  /** Convierte una lista separada por comas en un arreglo limpio. */
  private listar(valor: string): string[] {
    return (valor ?? '')
      .split(',')
      .map(p => p.trim())
      .filter(Boolean);
  }
}