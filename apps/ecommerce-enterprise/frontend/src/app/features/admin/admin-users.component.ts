import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService, AdminUser, AdminRole } from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

/** Roles del panel usados si la API de roles no responde. */
const ROLES_POR_DEFECTO: AdminRole[] = [
  { id: 1, name: 'admin', displayName: 'Administrador Total', isSystem: true },
  { id: 2, name: 'gestor_tienda', displayName: 'Gestor de Tienda', isSystem: true },
  { id: 3, name: 'editor_contenido', displayName: 'Editor de Contenido', isSystem: true },
  { id: 4, name: 'solo_lectura', displayName: 'Solo Lectura', isSystem: true },
];

@Component({
  selector: 'app-admin-users',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TransPipe, PaginationComponent],
  template: `
    <div class="space-y-4">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <h2 class="text-xl font-bold text-gray-800">{{ 'admin.users.title' | trans }}</h2>
        <div class="flex items-center gap-2 flex-wrap">
          <input
            type="text"
            [placeholder]="'admin.users.searchPlaceholder' | trans"
            class="border rounded px-3 py-1 text-sm w-48"
            [value]="busqueda()"
            (input)="onBusquedaChange($any($event.target).value)" />
          <select
            [value]="segmentoFiltro()"
            (change)="onSegmentoChange($any($event.target).value)"
            class="border rounded px-3 py-1 text-sm">
            <option value="">{{ 'admin.users.segmentAll' | trans }}</option>
            <option value="new">{{ 'admin.users.segmentNew' | trans }}</option>
            <option value="active">{{ 'admin.users.segmentActive' | trans }}</option>
            <option value="vip">{{ 'admin.users.segmentVip' | trans }}</option>
            <option value="inactive">{{ 'admin.users.segmentInactive' | trans }}</option>
            <option value="churned">{{ 'admin.users.segmentChurned' | trans }}</option>
          </select>
          <button
            (click)="alternarFormulario()"
            class="px-3 py-1 bg-emerald-600 text-white rounded text-xs hover:bg-emerald-700">
            + {{ 'admin.users.invite' | trans }}
          </button>
          <button
            (click)="exportarCsv()"
            [disabled]="exportando()"
            class="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700 disabled:opacity-50">
            {{ exportando() ? '...' : ('admin.users.exportCsv' | trans) }}
          </button>
          <button
            (click)="recalcular()"
            [disabled]="recalculando()"
            class="px-3 py-1 bg-purple-600 text-white rounded text-xs hover:bg-purple-700 disabled:opacity-50">
            {{ recalculando() ? '...' : ('admin.users.recalculate' | trans) }}
          </button>
        </div>
      </div>

      <!-- Invitación de nuevos usuarios del panel -->
      @if (mostrarFormulario()) {
        <form
          (ngSubmit)="invitar()"
          class="bg-white rounded-lg shadow-sm border border-gray-100 p-4 flex flex-wrap items-end gap-3 text-sm">
          <div class="flex-1 min-w-[12rem]">
            <label for="invite-nombre" class="block text-xs font-medium text-gray-600 mb-1">{{ 'admin.users.inviteName' | trans }}</label>
            <input
              id="invite-nombre"
              type="text"
              [(ngModel)]="nuevoNombre"
              name="nuevoNombre"
              required
              class="border rounded w-full px-3 py-1.5 text-sm"
              [disabled]="invitando()" />
          </div>
          <div class="flex-1 min-w-[14rem]">
            <label for="invite-email" class="block text-xs font-medium text-gray-600 mb-1">{{ 'admin.users.email' | trans }}</label>
            <input
              id="invite-email"
              type="email"
              [(ngModel)]="nuevoEmail"
              name="nuevoEmail"
              required
              class="border rounded w-full px-3 py-1.5 text-sm"
              [disabled]="invitando()" />
          </div>
          <div class="min-w-[12rem]">
            <label for="invite-rol" class="block text-xs font-medium text-gray-600 mb-1">{{ 'admin.users.role' | trans }}</label>
            <select
              id="invite-rol"
              [(ngModel)]="nuevoRol"
              name="nuevoRol"
              class="border rounded w-full px-3 py-1.5 text-sm"
              [disabled]="invitando()">
              @for (r of rolesDelPanel(); track r.name) {
                <option [value]="r.name">{{ r.displayName }}</option>
              }
            </select>
          </div>
          <button
            type="submit"
            [disabled]="invitando()"
            class="px-4 py-1.5 bg-emerald-600 text-white rounded text-xs hover:bg-emerald-700 disabled:opacity-50">
            {{ invitando() ? ('admin.users.inviteSending' | trans) : ('admin.users.inviteSend' | trans) }}
          </button>
          <button
            type="button"
            (click)="cerrarFormulario()"
            [disabled]="invitando()"
            class="px-4 py-1.5 bg-gray-200 text-gray-700 rounded text-xs hover:bg-gray-300 disabled:opacity-50">
            {{ 'admin.action.cancel' | trans }}
          </button>
          @if (errorInvitacion()) {
            <p class="w-full text-red-500 text-xs">{{ errorInvitacion() }}</p>
          }
        </form>
      }

      @if (cargando()) {
        <p class="text-gray-400 text-sm">{{ 'admin.overview.loading' | trans }}</p>
      } @else if (error()) {
        <p class="text-red-500 text-sm">{{ error() }}</p>
      } @else if (usuarios().length === 0) {
        <p class="text-gray-500 text-sm">{{ 'admin.users.empty' | trans }}</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white rounded-lg shadow text-sm">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-2 text-left text-gray-600">ID</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.users.name' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.users.email' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.users.role' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.users.verified' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.users.segment' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.users.notes' | trans }}</th>
                <th class="px-4 py-2 text-center text-gray-600">{{ 'admin.order.statusLabel' | trans }}</th>
                <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.users.registered' | trans }}</th>
              </tr>
            </thead>
            <tbody>
              @for (u of usuarios(); track u.id) {
                <tr class="border-b hover:bg-gray-50">
                  <td class="px-4 py-2 text-gray-500">{{ u.id }}</td>
                  <td class="px-4 py-2 font-medium text-gray-800">{{ nombreCompleto(u) }}</td>
                  <td class="px-4 py-2 text-gray-600">{{ u.email }}</td>
                  <td class="px-4 py-2 text-center">
                    <select
                      [value]="u.rol"
                      (change)="cambiarRol(u, $any($event.target).value)"
                      [disabled]="guardandoId() === u.id"
                      class="text-xs border rounded px-2 py-1 disabled:opacity-50">
                      <option value="customer">Customer</option>
                      @for (r of rolesDelPanel(); track r.name) {
                        <option [value]="r.name">{{ r.displayName }}</option>
                      }
                    </select>
                  </td>
                  <td class="px-4 py-2 text-center">
                    @if (u.emailVerificado) {
                      <span class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full bg-green-100 text-green-700">
                        {{ 'admin.users.verifiedYes' | trans }}
                      </span>
                    } @else {
                      <div class="flex flex-col items-center gap-1">
                        <span class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full bg-yellow-100 text-yellow-700">
                          {{ 'admin.users.pending' | trans }}
                        </span>
                        <button
                          (click)="reenviar(u)"
                          [disabled]="reenviandoId() === u.id"
                          class="text-[11px] text-blue-600 hover:text-blue-700 underline disabled:opacity-50">
                          {{ reenviandoId() === u.id ? '...' : ('admin.users.resendInvite' | trans) }}
                        </button>
                      </div>
                    }
                  </td>
                  <td class="px-4 py-2 text-center">
                    <select
                      [value]="u.segmento || ''"
                      (change)="cambiarSegmento(u, $any($event.target).value)"
                      [disabled]="guardandoId() === u.id"
                      class="text-xs border rounded px-2 py-1 disabled:opacity-50">
                      <option value="">{{ 'admin.users.segmentNone' | trans }}</option>
                      <option value="new">{{ 'admin.users.segmentNew' | trans }}</option>
                      <option value="active">{{ 'admin.users.segmentActive' | trans }}</option>
                      <option value="vip">{{ 'admin.users.segmentVip' | trans }}</option>
                      <option value="inactive">{{ 'admin.users.segmentInactive' | trans }}</option>
                      <option value="churned">{{ 'admin.users.segmentChurned' | trans }}</option>
                    </select>
                  </td>
                  <td class="px-4 py-2 text-gray-600 max-w-[12rem] truncate" [title]="u.notas || ''">{{ u.notas || '—' }}</td>
                  <td class="px-4 py-2 text-center">
                    <button
                      (click)="toggleActivo(u)"
                      [disabled]="guardandoId() === u.id"
                      [class]="u.activo ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-red-100 text-red-700 hover:bg-red-200'"
                      class="inline-block px-2 py-0.5 text-xs font-semibold rounded-full disabled:opacity-50"
                      [title]="(u.activo ? 'admin.users.deactivateTitle' : 'admin.users.activateTitle') | trans">
                      {{ guardandoId() === u.id ? '...' : ((u.activo ? 'admin.common.active' : 'admin.users.blocked') | trans) }}
                    </button>
                  </td>
                  <td class="px-4 py-2 text-gray-500 text-xs">{{ fechaRegistro(u) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <!-- Paginación -->
        <app-pagination
          [pagina]="pagina()"
          [pageSize]="tamanoPagina()"
          [total]="total()"
          (pageChange)="cambiarPagina($event)"
          (pageSizeChange)="cambiarTamanoPagina($event)" />
      }
    </div>
  `,
})
export class AdminUsersComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  cargando = signal(true);
  error = signal<string | null>(null);
  usuarios = signal<AdminUser[]>([]);
  busqueda = signal('');
  segmentoFiltro = signal('');
  pagina = signal(1);
  total = signal(0);
  guardandoId = signal<number | null>(null);
  exportando = signal(false);
  recalculando = signal(false);

  // Invitaciones
  roles = signal<AdminRole[]>([]);
  mostrarFormulario = signal(false);
  invitando = signal(false);
  reenviandoId = signal<number | null>(null);
  errorInvitacion = signal<string | null>(null);
  nuevoNombre = '';
  nuevoEmail = '';
  nuevoRol = 'solo_lectura';

  tamanoPagina = signal(20);
  private debouncedSearch: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    void this.cargarRoles();
    void this.cargar();
  }

  totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total() / this.tamanoPagina()));
  }

  nombreCompleto(u: AdminUser): string {
    return `${u.nombre} ${u.apellido || ''}`.trim() || u.email;
  }

  fechaRegistro(u: AdminUser): string {
    try { return new Date(u.createdAt).toLocaleDateString('es-CU'); } catch { return ''; }
  }

  /** Roles asignables desde el panel (los 4 del sistema o los que devuelva la API). */
  rolesDelPanel(): AdminRole[] {
    return this.roles().length > 0 ? this.roles() : ROLES_POR_DEFECTO;
  }

  async cargarRoles(): Promise<void> {
    try {
      const roles = await this.adminService.obtenerRoles();
      this.roles.set(roles);
      if (roles.length > 0 && !roles.some(r => r.name === this.nuevoRol)) {
        this.nuevoRol = roles.some(r => r.name === 'solo_lectura') ? 'solo_lectura' : roles[0].name;
      }
    } catch {
      this.roles.set(ROLES_POR_DEFECTO);
    }
  }

  onBusquedaChange(value: string): void {
    this.busqueda.set(value);
    if (this.debouncedSearch) clearTimeout(this.debouncedSearch);
    this.debouncedSearch = setTimeout(() => {
      this.pagina.set(1);
      void this.cargar();
    }, 300);
  }

  onSegmentoChange(value: string): void {
    this.segmentoFiltro.set(value);
    this.pagina.set(1);
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const res = await this.adminService.obtenerClientesPaginados({
        page: this.pagina(),
        limit: this.tamanoPagina(),
        segmento: this.segmentoFiltro() || undefined,
        busqueda: this.busqueda().trim() || undefined,
      });
      this.usuarios.set(res.data);
      this.total.set(res.total);
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.loadError'));
    } finally {
      this.cargando.set(false);
    }
  }

  cambiarPagina(p: number): void {
    if (p < 1 || p > this.totalPaginas()) return;
    this.pagina.set(p);
    void this.cargar();
  }

  cambiarTamanoPagina(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.pagina.set(1);
    void this.cargar();
  }

  // ── Invitaciones ──────────────────────────────────────────

  alternarFormulario(): void {
    this.errorInvitacion.set(null);
    this.mostrarFormulario.update(v => !v);
  }

  cerrarFormulario(): void {
    this.mostrarFormulario.set(false);
    this.errorInvitacion.set(null);
    this.nuevoNombre = '';
    this.nuevoEmail = '';
  }

  async invitar(): Promise<void> {
    const nombre = this.nuevoNombre.trim();
    const email = this.nuevoEmail.trim().toLowerCase();
    if (!nombre || !email) {
      this.errorInvitacion.set(this.t.translate('admin.users.inviteRequired'));
      return;
    }

    this.invitando.set(true);
    this.errorInvitacion.set(null);
    try {
      await this.adminService.invitarUsuario({ nombre, email, rol: this.nuevoRol });
      this.toastr.exito(this.t.translate('admin.users.inviteSent', { email }));
      this.cerrarFormulario();
      await this.cargar();
    } catch (e: any) {
      const mensaje = e?.error?.message || e?.message || this.t.translate('admin.users.inviteError');
      this.errorInvitacion.set(mensaje);
      this.toastr.error(mensaje);
    } finally {
      this.invitando.set(false);
    }
  }

  async reenviar(u: AdminUser): Promise<void> {
    this.reenviandoId.set(u.id);
    try {
      await this.adminService.reinvitarUsuario(u.id);
      this.toastr.exito(this.t.translate('admin.users.resendInviteDone', { email: u.email }));
    } catch (e: any) {
      this.toastr.error(e?.error?.message || e?.message || this.t.translate('admin.users.resendInviteError'));
    } finally {
      this.reenviandoId.set(null);
    }
  }

  // ── Mutaciones de usuario ────────────────────────────────

  async cambiarRol(u: AdminUser, rol: string): Promise<void> {
    if (rol === u.rol) return;
    this.guardandoId.set(u.id);
    this.error.set(null);
    try {
      await this.adminService.cambiarRolUsuario(u.id, rol);
      this.usuarios.update(list => list.map(x => x.id === u.id ? { ...x, rol } : x));
      this.toastr.exito(this.t.translate('admin.users.roleUpdated'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    } finally {
      this.guardandoId.set(null);
    }
  }

  async cambiarSegmento(u: AdminUser, segmento: string): Promise<void> {
    if (!segmento || segmento === (u.segmento ?? '')) return;
    this.guardandoId.set(u.id);
    this.error.set(null);
    try {
      await this.adminService.actualizarSegmentoCliente(u.id, segmento);
      this.usuarios.update(list => list.map(x => x.id === u.id ? { ...x, segmento } : x));
      this.toastr.exito(this.t.translate('admin.users.segmentUpdated'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    } finally {
      this.guardandoId.set(null);
    }
  }

  async toggleActivo(u: AdminUser): Promise<void> {
    const nuevoEstado = !u.activo;
    if (!nuevoEstado && !confirm(this.t.translate('admin.users.deactivateConfirm', { name: this.nombreCompleto(u) }))) {
      return;
    }
    this.guardandoId.set(u.id);
    this.error.set(null);
    try {
      await this.adminService.cambiarActivoUsuario(u.id, nuevoEstado);
      this.usuarios.update(list => list.map(x => x.id === u.id ? { ...x, activo: nuevoEstado } : x));
      this.toastr.exito(this.t.translate('admin.users.statusUpdated'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.action.saveError'));
      this.toastr.error(e?.message || this.t.translate('admin.action.saveError'));
    } finally {
      this.guardandoId.set(null);
    }
  }

  async exportarCsv(): Promise<void> {
    this.exportando.set(true);
    try {
      await this.adminService.exportarClientesCrmCsv();
      this.toastr.exito(this.t.translate('admin.users.exportDone'));
    } catch (e: any) {
      this.toastr.error(e?.message || this.t.translate('admin.users.exportError'));
    } finally {
      this.exportando.set(false);
    }
  }

  async recalcular(): Promise<void> {
    if (!confirm(this.t.translate('admin.users.recalcConfirm'))) return;
    this.recalculando.set(true);
    this.error.set(null);
    try {
      await this.adminService.recalcularSegmentos();
      this.toastr.exito(this.t.translate('admin.users.recalcDone'));
      await this.cargar();
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.users.recalcError'));
      this.toastr.error(e?.message || this.t.translate('admin.users.recalcError'));
    } finally {
      this.recalculando.set(false);
    }
  }
}