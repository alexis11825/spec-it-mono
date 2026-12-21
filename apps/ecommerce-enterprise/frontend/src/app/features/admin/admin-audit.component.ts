import { Component, ChangeDetectionStrategy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService, AdminAuditEntry, AdminUser } from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

function formatDetalles(d: Record<string, any> | null | undefined): string {
  if (!d) return '—';
  const entries = Object.entries(d);
  if (entries.length === 0) return '—';
  return entries.map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ');
}

@Component({
  selector: 'app-admin-audit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TransPipe, PaginationComponent],
  template: `
    <div class="space-y-4">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <h2 class="text-xl font-bold text-gray-800">{{ 'admin.audit.title' | trans }}</h2>
        <div class="flex items-center gap-2">
          <input
            type="text"
            [placeholder]="'admin.audit.searchPlaceholder' | trans"
            class="border rounded px-3 py-1 text-sm w-56"
            [value]="busqueda()"
            (input)="onBusqueda($any($event.target).value)" />
          <button (click)="cargar()" class="px-3 py-1 bg-gray-200 text-gray-700 rounded text-xs hover:bg-gray-300">↻</button>
        </div>
      </div>

      <!-- Filtros que se resuelven en el backend -->
      <div class="bg-white rounded-lg shadow-sm border border-gray-100 p-4 flex flex-wrap items-end gap-3 text-sm">
        <div>
          <label for="audit-filtro-accion" class="block text-xs font-medium text-gray-600 mb-1">{{ 'admin.audit.filterAction' | trans }}</label>
          <input
            id="audit-filtro-accion"
            type="text"
            list="acciones-auditoria"
            [(ngModel)]="filtroAccion"
            (keyup.enter)="aplicarFiltros()"
            [placeholder]="'admin.audit.filterActionPlaceholder' | trans"
            class="border rounded px-3 py-1 text-sm w-52" />
          <datalist id="acciones-auditoria">
            @for (a of accionesConocidas; track a) {
              <option [value]="a"></option>
            }
          </datalist>
        </div>

        <div>
          <label for="audit-filtro-resultado" class="block text-xs font-medium text-gray-600 mb-1">{{ 'admin.audit.filterResult' | trans }}</label>
          <select id="audit-filtro-resultado" [(ngModel)]="filtroResultado" class="border rounded px-3 py-1 text-sm">
            <option value="">{{ 'admin.audit.filterResultAll' | trans }}</option>
            <option value="exito">{{ 'admin.audit.resultOk' | trans }}</option>
            <option value="fallo">{{ 'admin.audit.resultFail' | trans }}</option>
          </select>
        </div>

        <div>
          <label for="audit-filtro-desde" class="block text-xs font-medium text-gray-600 mb-1">{{ 'admin.audit.filterFrom' | trans }}</label>
          <input id="audit-filtro-desde" type="date" [(ngModel)]="filtroDesde" class="border rounded px-3 py-1 text-sm" />
        </div>

        <div>
          <label for="audit-filtro-hasta" class="block text-xs font-medium text-gray-600 mb-1">{{ 'admin.audit.filterTo' | trans }}</label>
          <input id="audit-filtro-hasta" type="date" [(ngModel)]="filtroHasta" class="border rounded px-3 py-1 text-sm" />
        </div>

        <button
          (click)="aplicarFiltros()"
          [disabled]="cargando()"
          class="px-4 py-1.5 bg-blue-600 text-white rounded text-xs hover:bg-blue-700 disabled:opacity-50">
          {{ 'admin.audit.applyFilters' | trans }}
        </button>
        <button
          (click)="limpiarFiltros()"
          [disabled]="cargando()"
          class="px-4 py-1.5 bg-gray-200 text-gray-700 rounded text-xs hover:bg-gray-300 disabled:opacity-50">
          {{ 'admin.audit.clearFilters' | trans }}
        </button>
      </div>

      @if (cargando()) {
        <p class="text-gray-400 text-sm">{{ 'admin.overview.loading' | trans }}</p>
      } @else if (error()) {
        <p class="text-red-500 text-sm">{{ error() }}</p>
      } @else if (entradasFiltradas().length === 0) {
        <p class="text-gray-500 text-sm">{{ 'admin.audit.empty' | trans }}</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white rounded-lg shadow text-sm">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-2 text-left text-gray-600">ID</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.audit.action' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.audit.resource' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.audit.user' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.audit.details' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.audit.date' | trans }}</th>
              </tr>
            </thead>
            <tbody>
              @for (e of entradasPagina(); track e.id) {
                <tr class="border-b hover:bg-gray-50">
                  <td class="px-4 py-2 text-gray-500 text-xs">{{ e.id }}</td>
                  <td class="px-4 py-2">
                    <span class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full"
                      [class.bg-green-100]="e.resultado === 'exito'"
                      [class.text-green-700]="e.resultado === 'exito'"
                      [class.bg-red-100]="e.resultado === 'fallo'"
                      [class.text-red-700]="e.resultado === 'fallo'"
                    >{{ e.accion }}</span>
                  </td>
                  <td class="px-4 py-2 text-gray-600 text-xs">{{ e.recurso }}</td>
                  <td class="px-4 py-2 text-gray-800 text-xs">
                    @if (e.usuarioId) {
                      {{ nombreUsuario(e) }}
                    } @else {
                      <span class="text-gray-400">—</span>
                    }
                    @if (e.email) {
                      <br /><span class="text-gray-500">{{ e.email }}</span>
                    }
                  </td>
                  <td class="px-4 py-2 text-gray-500 text-xs max-w-xs truncate" [title]="formatDetalles(e.detalles)">{{ formatDetalles(e.detalles) }}</td>
                  <td class="px-4 py-2 text-gray-500 text-xs">{{ formatDate(e.timestamp) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-pagination
          [pagina]="pagina()"
          [pageSize]="tamanoPagina()"
          [total]="entradasFiltradas().length"
          (pageChange)="pagina.set($event)"
          (pageSizeChange)="cambiarTamanoPagina($event)" />
      }
    </div>
  `,
})
export class AdminAuditComponent {
  private readonly adminService = inject(AdminService);
  private readonly t = inject(TranslationService);

  cargando = signal(true);
  error = signal<string | null>(null);
  entradas = signal<AdminAuditEntry[]>([]);
  entradasFiltradas = signal<AdminAuditEntry[]>([]);
  usuarios = signal<Map<number, AdminUser>>(new Map());
  busqueda = signal('');
  pagina = signal(1);
  tamanoPagina = signal(20);

  readonly entradasPagina = computed(() => {
    const desde = (this.pagina() - 1) * this.tamanoPagina();
    return this.entradasFiltradas().slice(desde, desde + this.tamanoPagina());
  });

  cambiarTamanoPagina(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.pagina.set(1);
  }

  // Filtros del backend (ngModel)
  filtroAccion = '';
  filtroResultado: '' | 'exito' | 'fallo' = '';
  filtroDesde = '';
  filtroHasta = '';

  /** Sugerencias de acción en el datalist (las más usadas del panel). */
  readonly accionesConocidas = [
    'login',
    'logout',
    'registro',
    'crear_orden',
    'cambiar_estado_orden',
    'enviar_orden',
    'entregar_orden',
    'cancelar_orden',
    'invitar_usuario',
    'reenviar_invitacion',
    'cambiar_rol_usuario',
    'cambiar_activo_usuario',
    'crear_rol',
    'actualizar_rol',
    'eliminar_rol',
    'actualizar_configuracion',
    'activar_metodo_pago',
    'crear_producto',
    'editar_producto',
    'eliminar_producto',
    'sincronizar_productos',
    'reembolsar_pago',
  ];

  constructor() { void this.cargar(); }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [entradas, usuarios] = await Promise.all([
        this.adminService.obtenerAuditoria({
          accion: this.filtroAccion.trim() || undefined,
          resultado: this.filtroResultado || undefined,
          desde: this.filtroDesde || undefined,
          // El backend compara con `<=`: se envía el final del día elegido.
          hasta: this.filtroHasta ? `${this.filtroHasta}T23:59:59.999` : undefined,
          limit: 2000,
        }),
        this.adminService.obtenerUsuariosMapa().catch(() => new Map<number, AdminUser>()),
      ]);
      this.entradas.set(entradas);
      this.usuarios.set(usuarios);
      this.pagina.set(1);
      this.aplicarFiltro();
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.loadError'));
    } finally {
      this.cargando.set(false);
    }
  }

  aplicarFiltros(): void {
    void this.cargar();
  }

  limpiarFiltros(): void {
    this.filtroAccion = '';
    this.filtroResultado = '';
    this.filtroDesde = '';
    this.filtroHasta = '';
    void this.cargar();
  }

  nombreUsuario(e: AdminAuditEntry): string {
    if (!e.usuarioId) return '—';
    return AdminService.nombreUsuario(this.usuarios().get(e.usuarioId), e.usuarioId);
  }

  onBusqueda(valor: string): void {
    this.busqueda.set(valor);
    this.aplicarFiltro();
  }

  /** Búsqueda libre local sobre los resultados ya filtrados por el backend. */
  aplicarFiltro(): void {
    const q = this.busqueda().trim().toLowerCase();
    const filtradas = q
      ? this.entradas().filter(e => {
          const usuario = this.nombreUsuario(e).toLowerCase();
          return e.accion.toLowerCase().includes(q)
            || e.recurso.toLowerCase().includes(q)
            || usuario.includes(q)
            || (e.email ?? '').toLowerCase().includes(q);
        })
      : this.entradas();
    this.entradasFiltradas.set(filtradas);
    this.pagina.set(Math.min(this.pagina(), Math.max(1, Math.ceil(filtradas.length / this.tamanoPagina()))));
  }

  formatDate(d: string): string {
    try {
      return new Date(d).toLocaleString('es-CU');
    } catch {
      return d;
    }
  }

  formatDetalles = formatDetalles;
}