import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { TransPipe, TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';
import { environment } from '@environments/environment';

interface ConfiguracionTienda {
  id: number;
  nombre: string;
  logoUrl: string | null;
  emailContacto: string | null;
  telefonoContacto: string | null;
  direccionContacto: string | null;
  monedaPredeterminada: string;
  impuestoDefault: number;
  provinciasConImpuesto: string[];
  costosEnvioPorProvincia: Record<string, number>;
  metodosPagoActivos: string[];
  activo: boolean;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

@Component({
  selector: 'app-admin-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, TransPipe],
  template: `
    <div class="space-y-6">
      <div class="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">{{ 'admin.config.title' | trans }}</h1>
          <p class="text-gray-500 text-sm">{{ 'admin.config.general' | trans }}</p>
        </div>
        <a routerLink="/admin" class="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition">{{ 'admin.action.back' | trans }}</a>
      </div>

      @if (!config()) {
        <div class="flex items-center justify-center py-20">
          <div class="text-center">
            <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p class="text-gray-500 text-sm">{{ 'admin.config.loading' | trans }}</p>
          </div>
        </div>
      } @else {
        <form class="bg-white rounded-xl shadow-sm border border-gray-100 p-8 max-w-2xl mx-auto">
          <!-- Datos generales -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div>
              <label for="config-nombre" class="block text-sm font-medium text-gray-700 mb-2">{{ 'admin.config.nombre' | trans }}</label>
              <input
                id="config-nombre"
                type="text"
                name="nombre"
                [(ngModel)]="formNombre"
                class="border rounded w-full px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                [disabled]="guardando()" />
            </div>

            <div>
              <label for="config-moneda" class="block text-sm font-medium text-gray-700 mb-2">{{ 'admin.config.moneda' | trans }}</label>
              <select
                id="config-moneda"
                name="moneda"
                [(ngModel)]="formMoneda"
                class="border rounded w-full px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                [disabled]="guardando()">
                <option value="CUP">CUP (Peso Cubano)</option>
                <option value="USD">USD (Dólar)</option>
                <option value="EUR">EUR (Euro)</option>
              </select>
            </div>

            <div class="col-span-2">
              <label for="config-impuesto" class="block text-sm font-medium text-gray-700 mb-2">{{ 'admin.config.impuesto' | trans }}</label>
              <input
                id="config-impuesto"
                type="number"
                name="impuesto"
                min="0"
                max="100"
                step="0.01"
                [(ngModel)]="formImpuesto"
                class="border rounded w-full px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                [disabled]="guardando()" />
              <p class="text-xs text-gray-500 mt-1">{{ 'admin.config.impuestoAyuda' | trans }}</p>
            </div>
          </div>

          <!-- Logo y datos de contacto -->
          <div class="mb-8 space-y-6">
            <h3 class="text-sm font-semibold text-gray-700">{{ 'admin.config.contacto' | trans }}</h3>

            <div>
              <label for="config-logo-url" class="block text-sm font-medium text-gray-700 mb-2">{{ 'admin.config.logoUrl' | trans }}</label>
              <input
                id="config-logo-url"
                type="url"
                name="logoUrl"
                [(ngModel)]="formLogoUrl"
                placeholder="https://..."
                class="border rounded w-full px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                [disabled]="guardando()" />
              <p class="text-xs text-gray-500 mt-1">{{ 'admin.config.logoUrlAyuda' | trans }}</p>
              @if (formLogoUrl.trim()) {
                <div class="mt-3 flex items-center gap-3">
                  <img
                    [src]="formLogoUrl"
                    alt="Logo de la tienda"
                    class="h-16 w-16 object-contain border border-gray-200 rounded bg-white p-1"
                    (load)="logoRoto.set(false)"
                    (error)="logoRoto.set(true)" />
                  @if (logoRoto()) {
                    <span class="text-xs text-red-500">{{ 'admin.config.logoUrlInvalida' | trans }}</span>
                  }
                </div>
              }
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label for="config-email-contacto" class="block text-sm font-medium text-gray-700 mb-2">{{ 'admin.config.emailContacto' | trans }}</label>
                <input
                  id="config-email-contacto"
                  type="email"
                  name="emailContacto"
                  [(ngModel)]="formEmailContacto"
                  placeholder="ventas@mitienda.cu"
                  class="border rounded w-full px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  [disabled]="guardando()" />
              </div>

              <div>
                <label for="config-telefono-contacto" class="block text-sm font-medium text-gray-700 mb-2">{{ 'admin.config.telefonoContacto' | trans }}</label>
                <input
                  id="config-telefono-contacto"
                  type="tel"
                  name="telefonoContacto"
                  [(ngModel)]="formTelefonoContacto"
                  placeholder="+53 5 000 0000"
                  class="border rounded w-full px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  [disabled]="guardando()" />
              </div>

              <div class="col-span-2">
                <label for="config-direccion-contacto" class="block text-sm font-medium text-gray-700 mb-2">{{ 'admin.config.direccionContacto' | trans }}</label>
                <textarea
                  id="config-direccion-contacto"
                  name="direccionContacto"
                  rows="2"
                  [(ngModel)]="formDireccionContacto"
                  class="border rounded w-full px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  [disabled]="guardando()"></textarea>
              </div>
            </div>
          </div>

          <!-- Métodos de pago -->
          <div class="mb-8">
            <h3 class="block text-sm font-medium text-gray-700 mb-2">{{ 'admin.config.metodosPago' | trans }}</h3>
            <p class="text-xs text-gray-500 mb-2">{{ metodosPagoTexto() }}</p>

            @if (config()?.metodosPagoActivos?.length) {
              <div class="flex flex-wrap gap-1.5 text-sm">
                @for (m of config()?.metodosPagoActivos; track m) {
                  <span class="inline-flex items-center px-2.5 py-0.5 rounded border border-blue-200 text-blue-800 text-xs">
                    {{ m }}
                  </span>
                }
              </div>
            }

            <div class="mt-4 space-y-2">
              <input
                type="text"
                name="nuevoMetodoId"
                aria-label="ID método de pago"
                [(ngModel)]="nuevoMetodoId"
                placeholder="ID método de pago"
                class="border rounded w-full px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                [disabled]="guardando()" />
              <button
                (click)="agregarMetodoPago()"
                class="w-full px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition disabled:opacity-50"
                [disabled]="guardando() || !nuevoMetodoId.trim()">
                {{ 'admin.config.agregar' | trans }}
              </button>
            </div>
          </div>

          <!-- Costos de envío por provincia → ahora en Zonas de Envío -->
          <div class="mb-8">
            <h3 class="block text-sm font-medium text-gray-700 mb-2">{{ 'admin.config.costosEnvio' | trans }}</h3>
            <p class="text-xs text-gray-500 mb-2">{{ 'admin.config.costosEnvioMoved' | trans }}</p>
            <a routerLink="/admin/shipping-zones" class="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition">
              {{ 'admin.nav.shippingZones' | trans }}
            </a>
          </div>

          <!-- Botones de acción -->
          <div class="flex gap-4 pt-8">
            <button
              type="submit"
              (click)="actualizarConfig()"
              class="flex-1 px-6 py-3 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition disabled:opacity-50"
              [disabled]="guardando()">
              {{ 'admin.config.save' | trans }}
            </button>
          </div>
        </form>

        <!-- Sección de estado -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mt-8">
          <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.config.activo' | trans }}</h3>
          <p class="text-gray-600 text-sm">{{ activoTexto() }}</p>
          <p class="text-xs text-gray-500 mt-1">{{ 'admin.config.createdAt' | trans: { date: formatoFecha(config()?.createdAt) } }}</p>
          <p class="text-xs text-gray-500 mt-1">{{ 'admin.config.updatedAt' | trans: { date: formatoFecha(config()?.updatedAt) } }}</p>
        </div>
      }
    </div>
  `,
})
export class AdminConfigComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly t = inject(TranslationService);
  private readonly toastr = inject(ToastrService);

  config = signal<ConfiguracionTienda | null>(null);
  guardando = signal(false);
  logoRoto = signal(false);

  // Form model (plain properties for ngModel two-way binding)
  formNombre = '';
  formMoneda = 'CUP';
  formImpuesto = 0;
  formLogoUrl = '';
  formEmailContacto = '';
  formTelefonoContacto = '';
  formDireccionContacto = '';
  nuevoMetodoId = '';

  ngOnInit(): void {
    void this.cargarConfig();
  }

  // ── Helpers para el template ──────────────────────────────

  metodosPagoTexto(): string {
    const metodos = this.config()?.metodosPagoActivos ?? [];
    const count = metodos.length;
    return `${count} ${count === 1 ? 'método' : 'métodos'} activos`;
  }

  activoTexto(): string {
    return this.config()?.activo
      ? this.t.translate('admin.config.activoYes')
      : this.t.translate('admin.config.activoNo');
  }

  formatoFecha(date: Date | undefined): string {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('es-CU', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  }

  // ── Operaciones ──────────────────────────────────────────

  async cargarConfig(): Promise<void> {
    this.guardando.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<ConfiguracionTienda>(`${environment.apiUrl}/configuracion`)
      );
      this.config.set(res);
      this.formNombre = res.nombre;
      this.formMoneda = res.monedaPredeterminada;
      this.formImpuesto = res.impuestoDefault;
      this.formLogoUrl = res.logoUrl ?? '';
      this.formEmailContacto = res.emailContacto ?? '';
      this.formTelefonoContacto = res.telefonoContacto ?? '';
      this.formDireccionContacto = res.direccionContacto ?? '';
      this.nuevoMetodoId = '';
    } catch (e: any) {
      this.toastr.error(this.t.translate('admin.config.notFound'));
    } finally {
      this.guardando.set(false);
    }
  }

  async actualizarConfig(): Promise<void> {
    this.guardando.set(true);
    try {
      const datos: Partial<ConfiguracionTienda> = {
        nombre: this.formNombre,
        monedaPredeterminada: this.formMoneda,
        impuestoDefault: this.formImpuesto,
        logoUrl: this.formLogoUrl.trim() || null,
        emailContacto: this.formEmailContacto.trim() || null,
        telefonoContacto: this.formTelefonoContacto.trim() || null,
        direccionContacto: this.formDireccionContacto.trim() || null,
      };
      await firstValueFrom(
        this.http.patch<ConfiguracionTienda>(`${environment.apiUrl}/configuracion`, datos, { withCredentials: true })
      );
      await this.cargarConfig();
      this.toastr.exito(this.t.translate('admin.config.saved'));
    } catch (e: any) {
      this.toastr.error(e?.message || this.t.translate('admin.config.error'));
    } finally {
      this.guardando.set(false);
    }
  }

  async agregarMetodoPago(): Promise<void> {
    const id = this.nuevoMetodoId?.trim();
    if (!id) return;
    this.guardando.set(true);
    try {
      const res = await firstValueFrom(
        this.http.patch<{ message: string }>(`${environment.apiUrl}/configuracion/metodos-pago/activar`, { metodoId: id }, { withCredentials: true })
      );
      await this.cargarConfig();
      this.nuevoMetodoId = '';
      this.toastr.exito(this.t.translate('admin.config.methodActivated', { metodo: id }));
    } catch (e: any) {
      this.toastr.error(e?.message || this.t.translate('admin.config.error'));
    } finally {
      this.guardando.set(false);
    }
  }
}