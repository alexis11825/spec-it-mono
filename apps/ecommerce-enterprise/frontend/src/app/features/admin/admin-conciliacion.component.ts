import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  AdminService,
  CategoriaConciliacion,
  ConciliacionRun,
  ConciliacionTotales,
} from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

/** Máximo aceptado por el backend para el Excel de EnZona. */
const MAX_ARCHIVO_BYTES = 10 * 1024 * 1024;

/** Orden en que se muestran las categorías. */
const CATEGORIAS: CategoriaConciliacion[] = [
  'SIN_REGISTRO_EN_ENZONA',
  'SIN_REGISTRO_EN_VENTAS',
  'DIFERENCIA_IMPORTE',
  'ESTADO_CONFLICTIVO',
  'DEVOLUCION_NO_REFLEJADA',
  'DEVOLUCION_NO_ENCONTRADA',
];

interface ResumenVista {
  operacionesEnzona: number;
  montoEnzona: number;
  devueltoEnzona: number;
  comisionesEnzona: number;
  pagosLocal: number;
  montoLocal: number;
  reembolsosLocal: number;
  montoReembolsadoLocal: number;
  totalDiferencias: number;
  porCategoria: Record<string, number>;
}

function numero(valor: number | string | null | undefined): number {
  if (valor === null || valor === undefined) return 0;
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Panel de conciliación del reporte mensual de EnZona (M9).
 *
 * Sube el `.xlsx`, muestra el resumen del cruce contra los pagos locales, las
 * diferencias por categoría, permite exportar la corrida y consultar el
 * historial. Es de solo lectura: no modifica pagos ni órdenes.
 */
@Component({
  selector: 'app-admin-conciliacion',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgClass, TransPipe, PaginationComponent],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="text-xl font-bold text-gray-800">{{ 'admin.reconciliacion.title' | trans }}</h2>
          <p class="text-sm text-gray-500 mt-1 max-w-3xl">{{ 'admin.reconciliacion.subtitle' | trans }}</p>
        </div>
        <button
          type="button"
          (click)="exportar()"
          [disabled]="!detalle() || exportando()"
          class="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed">
          {{ (exportando() ? 'admin.reconciliacion.exporting' : 'admin.reconciliacion.export') | trans }}
        </button>
      </div>

      <!-- Zona de carga -->
      <div class="bg-white rounded-lg shadow p-4 space-y-3">
        <div
          class="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition"
          [class.border-blue-500]="arrastrando()"
          [class.bg-blue-50]="arrastrando()"
          [class.border-gray-300]="!arrastrando()"
          (click)="fileInput.click()"
          (keydown.enter)="fileInput.click()"
          (keydown.space)="fileInput.click(); $event.preventDefault()"
          (dragover)="onDragOver($event)"
          (dragleave)="onDragLeave()"
          (drop)="onDrop($event)"
          tabindex="0"
          role="button"
          [attr.aria-label]="'admin.reconciliacion.dropTitle' | trans">
          <input
            #fileInput
            type="file"
            class="hidden"
            accept=".xlsx,.xls"
            (change)="onFileSelected($event)" />
          @if (archivo(); as seleccionado) {
            <p class="text-sm font-medium text-gray-800">📄 {{ seleccionado.name }}</p>
            <p class="text-xs text-gray-500 mt-1">
              {{ formatearTamano(seleccionado.size) }} · {{ 'admin.reconciliacion.changeFile' | trans }}
            </p>
          } @else {
            <p class="text-3xl">📊</p>
            <p class="text-sm font-medium text-gray-800 mt-2">{{ 'admin.reconciliacion.dropTitle' | trans }}</p>
            <p class="text-xs text-gray-500 mt-1">{{ 'admin.reconciliacion.dropHint' | trans }}</p>
          }
        </div>

        <div class="flex items-center gap-3">
          <button
            type="button"
            (click)="subir()"
            [disabled]="!archivo() || subiendo()"
            class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed">
            {{ (subiendo() ? 'admin.reconciliacion.analyzing' : 'admin.reconciliacion.analyze') | trans }}
          </button>
          @if (subiendo()) {
            <span class="text-sm text-gray-400">{{ 'admin.reconciliacion.analyzing' | trans }}</span>
          }
        </div>

        @if (error()) {
          <p class="text-sm text-red-600">{{ error() }}</p>
        }
      </div>

      @if (vista(); as resumen) {
        <div class="bg-white rounded-lg shadow p-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-lg font-bold text-gray-800">{{ 'admin.reconciliacion.summary' | trans }}</h3>
            @if (detalle(); as run) {
              <p class="text-xs text-gray-500">
                {{ 'admin.reconciliacion.currentRun' | trans: { id: run.id, archivo: run.archivoNombre } }}
                · {{ periodo(run.fechaDesde, run.fechaHasta) }}
                @if (run.comercio) { · {{ run.comercio }} }
              </p>
            }
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div class="rounded-lg border border-gray-200 p-3">
              <p class="text-[11px] uppercase tracking-wide text-gray-500">{{ 'admin.reconciliacion.operations' | trans }}</p>
              <p class="text-lg font-bold text-gray-800">{{ resumen.operacionesEnzona }}</p>
              <p class="text-xs text-gray-500">{{ 'admin.reconciliacion.localPayments' | trans }}: {{ resumen.pagosLocal }}</p>
            </div>
            <div class="rounded-lg border border-gray-200 p-3">
              <p class="text-[11px] uppercase tracking-wide text-gray-500">{{ 'admin.reconciliacion.amount' | trans }}</p>
              <p class="text-lg font-bold text-gray-800">{{ formatoMonto(resumen.montoEnzona) }}</p>
              <p class="text-xs text-gray-500">{{ 'admin.reconciliacion.local' | trans }}: {{ formatoMonto(resumen.montoLocal) }}</p>
            </div>
            <div class="rounded-lg border border-gray-200 p-3">
              <p class="text-[11px] uppercase tracking-wide text-gray-500">{{ 'admin.reconciliacion.refunded' | trans }}</p>
              <p class="text-lg font-bold text-gray-800">{{ formatoMonto(resumen.devueltoEnzona) }}</p>
              <p class="text-xs text-gray-500">{{ 'admin.reconciliacion.local' | trans }}: {{ formatoMonto(resumen.montoReembolsadoLocal) }} ({{ resumen.reembolsosLocal }})</p>
            </div>
            <div class="rounded-lg border border-gray-200 p-3">
              <p class="text-[11px] uppercase tracking-wide text-gray-500">{{ 'admin.reconciliacion.commissions' | trans }}</p>
              <p class="text-lg font-bold text-gray-800">{{ formatoMonto(resumen.comisionesEnzona) }}</p>
              <p class="text-xs text-gray-500">&nbsp;</p>
            </div>
            <div class="rounded-lg border border-gray-200 p-3">
              <p class="text-[11px] uppercase tracking-wide text-gray-500">{{ 'admin.reconciliacion.differences' | trans }}</p>
              <p class="text-lg font-bold" [class.text-red-600]="resumen.totalDiferencias > 0" [class.text-green-600]="resumen.totalDiferencias === 0">
                {{ resumen.totalDiferencias }}
              </p>
              <p class="text-xs text-gray-500">{{ 'admin.reconciliacion.categories' | trans }}</p>
            </div>
          </div>
        </div>
      }

      @if (detalle()) {
        <div class="bg-white rounded-lg shadow p-4 space-y-4">
          <h3 class="text-lg font-bold text-gray-800">{{ 'admin.reconciliacion.categories' | trans }}</h3>

          <div class="flex flex-wrap gap-1 border-b border-gray-200">
            @for (cat of categorias; track cat) {
              <button
                type="button"
                (click)="cambiarCategoria(cat)"
                class="px-3 py-2 text-xs font-medium border-b-2 -mb-px transition"
                [ngClass]="claseTab(cat)">
                {{ ('admin.reconciliacion.categoria.' + cat) | trans }}
                <span class="ml-1 rounded-full px-1.5 py-0.5 text-[10px] bg-gray-100 text-gray-600">{{ conteo(cat) }}</span>
              </button>
            }
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              [placeholder]="'admin.reconciliacion.searchDifferences' | trans"
              class="border rounded px-3 py-1 text-sm w-64"
              [value]="busquedaDiferencias()"
              (input)="onBusquedaDiferencias($any($event.target).value)" />
            <span class="text-xs text-gray-500">
              {{ 'admin.reconciliacion.showingDifferences' | trans: { shown: diferenciasFiltradas().length, total: conteo(categoriaActiva()) } }}
            </span>
          </div>

          @if (cargandoDetalle()) {
            <p class="text-gray-400 text-sm">{{ 'admin.overview.loading' | trans }}</p>
          } @else if (diferenciasVisibles().length === 0) {
            <p class="text-sm text-gray-500">{{ 'admin.reconciliacion.noDifferences' | trans }}</p>
          } @else {
            <div class="overflow-x-auto">
              <table class="min-w-full text-xs">
                <thead class="bg-gray-100">
                  <tr>
                    <th class="px-2 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.severity' | trans }}</th>
                    <th class="px-2 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.order' | trans }}</th>
                    <th class="px-2 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.user' | trans }}</th>
                    <th class="px-2 py-2 text-right text-gray-600">{{ 'admin.reconciliacion.amountEnzona' | trans }}</th>
                    <th class="px-2 py-2 text-right text-gray-600">{{ 'admin.reconciliacion.amountLocal' | trans }}</th>
                    <th class="px-2 py-2 text-right text-gray-600">{{ 'admin.reconciliacion.difference' | trans }}</th>
                    <th class="px-2 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.statusEnzona' | trans }}</th>
                    <th class="px-2 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.statusLocal' | trans }}</th>
                    <th class="px-2 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.type' | trans }}</th>
                    <th class="px-2 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.operation' | trans }}</th>
                    <th class="px-2 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.merchantOperation' | trans }}</th>
                    <th class="px-2 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.description' | trans }}</th>
                    <th class="px-2 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.date' | trans }}</th>
                    <th class="px-2 py-2 text-right text-gray-600">{{ 'admin.reconciliacion.commission' | trans }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (d of diferenciasPagina(); track d.id) {
                    <tr class="border-b hover:bg-gray-50">
                      <td class="px-2 py-2">
                        <span class="rounded px-1.5 py-0.5 text-[10px] font-semibold" [ngClass]="claseSeveridad(d.severidad)">
                          {{ ('admin.reconciliacion.severidad.' + d.severidad) | trans }}
                        </span>
                      </td>
                      <td class="px-2 py-2 text-gray-700">{{ d.orderId ?? '—' }}</td>
                      <td class="px-2 py-2 text-gray-700">{{ d.usuario ?? '—' }}</td>
                      <td class="px-2 py-2 text-right">{{ d.montoEnzona === null ? '—' : formatoMonto(d.montoEnzona) }}</td>
                      <td class="px-2 py-2 text-right">{{ d.montoLocal === null ? '—' : formatoMonto(d.montoLocal) }}</td>
                      <td class="px-2 py-2 text-right font-medium" [class.text-red-600]="numero(d.diferencia) !== 0">
                        {{ d.diferencia === null ? '—' : formatoMonto(d.diferencia) }}
                      </td>
                      <td class="px-2 py-2">{{ d.estadoEnzona ?? '—' }}</td>
                      <td class="px-2 py-2">{{ d.estadoLocal ?? '—' }}</td>
                      <td class="px-2 py-2">{{ d.tipoEnzona ?? '—' }}</td>
                      <td class="px-2 py-2 font-mono text-[11px]">{{ d.noOperacion ?? '—' }}</td>
                      <td class="px-2 py-2 font-mono text-[11px]">{{ d.noOperacionComercio ?? '—' }}</td>
                      <td class="px-2 py-2 max-w-[200px] truncate" [title]="d.descripcion ?? ''">{{ d.descripcion ?? '—' }}</td>
                      <td class="px-2 py-2 text-gray-500 whitespace-nowrap">{{ formatoFecha(d.fechaEnzona) }}</td>
                      <td class="px-2 py-2 text-right">{{ d.comision === null ? '—' : formatoMonto(d.comision) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <app-pagination
              [pagina]="paginaDiferencias()"
              [pageSize]="tamanoPagina()"
              [total]="diferenciasFiltradas().length"
              (pageChange)="paginaDiferencias.set($event)"
              (pageSizeChange)="cambiarTamanoPagina($event)" />
          }
        </div>
      } @else if (!subiendo()) {
        <p class="text-sm text-gray-500">{{ 'admin.reconciliacion.noRun' | trans }}</p>
      }

      <!-- Historial -->
      <div class="bg-white rounded-lg shadow p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold text-gray-800">{{ 'admin.reconciliacion.history' | trans }}</h3>
          <button type="button" (click)="cargarHistorial()" class="text-xs text-blue-600 hover:underline">
            {{ 'admin.reconciliacion.refresh' | trans }}
          </button>
        </div>

        @if (cargandoHistorial()) {
          <p class="text-gray-400 text-sm">{{ 'admin.overview.loading' | trans }}</p>
        } @else if (historial().length === 0) {
          <p class="text-sm text-gray-500">{{ 'admin.reconciliacion.historyEmpty' | trans }}</p>
        } @else {
          <div class="overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead class="bg-gray-100">
                <tr>
                  <th class="px-3 py-2 text-left text-gray-600">#</th>
                  <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.file' | trans }}</th>
                  <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.period' | trans }}</th>
                  <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.commerce' | trans }}</th>
                  <th class="px-3 py-2 text-right text-gray-600">{{ 'admin.reconciliacion.differences' | trans }}</th>
                  <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.reconciliacion.executedAt' | trans }}</th>
                  <th class="px-3 py-2 text-center text-gray-600">{{ 'admin.order.actions' | trans }}</th>
                </tr>
              </thead>
              <tbody>
                @for (run of historial(); track run.id) {
                  <tr class="border-b hover:bg-gray-50">
                    <td class="px-3 py-2 text-gray-500">{{ run.id }}</td>
                    <td class="px-3 py-2 text-gray-800">{{ run.archivoNombre }}</td>
                    <td class="px-3 py-2 text-gray-600 whitespace-nowrap">{{ periodo(run.fechaDesde, run.fechaHasta) }}</td>
                    <td class="px-3 py-2 text-gray-600">{{ run.comercio ?? '—' }}</td>
                    <td class="px-3 py-2 text-right font-bold" [class.text-red-600]="run.totalDiferencias > 0">{{ run.totalDiferencias }}</td>
                    <td class="px-3 py-2 text-gray-500 text-xs whitespace-nowrap">{{ formatoFecha(run.createdAt) }}</td>
                    <td class="px-3 py-2 text-center whitespace-nowrap">
                      <button type="button" (click)="abrirDetalle(run.id)" class="text-blue-600 hover:underline text-xs">
                        {{ 'admin.reconciliacion.view' | trans }}
                      </button>
                      <button type="button" (click)="exportar(run.id)" class="text-green-700 hover:underline text-xs ml-3">
                        {{ 'admin.reconciliacion.export' | trans }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>
  `,
})
export class AdminConciliacionComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  readonly categorias = CATEGORIAS;

  readonly archivo = signal<File | null>(null);
  readonly arrastrando = signal(false);
  readonly subiendo = signal(false);
  readonly error = signal<string | null>(null);

  readonly resultado = signal<ConciliacionTotales | null>(null);
  readonly detalle = signal<ConciliacionRun | null>(null);
  readonly cargandoDetalle = signal(false);
  readonly categoriaActiva = signal<CategoriaConciliacion>(CATEGORIAS[0]);

  readonly historial = signal<ConciliacionRun[]>([]);
  readonly cargandoHistorial = signal(true);
  readonly exportando = signal(false);

  readonly busquedaDiferencias = signal('');
  readonly paginaDiferencias = signal(1);
  readonly tamanoPagina = signal(20);

  readonly diferenciasFiltradas = computed(() => {
    const q = this.busquedaDiferencias().trim().toLowerCase();
    const lista = this.diferenciasVisibles();
    if (!q) return lista;
    return lista.filter(d =>
      String(d.orderId ?? '').includes(q)
      || (d.usuario ?? '').toLowerCase().includes(q)
      || (d.descripcion ?? '').toLowerCase().includes(q)
      || (d.noOperacion ?? '').toLowerCase().includes(q)
      || (d.noOperacionComercio ?? '').toLowerCase().includes(q),
    );
  });

  readonly diferenciasPagina = computed(() => {
    const desde = (this.paginaDiferencias() - 1) * this.tamanoPagina();
    return this.diferenciasFiltradas().slice(desde, desde + this.tamanoPagina());
  });

  cambiarCategoria(categoria: CategoriaConciliacion): void {
    this.categoriaActiva.set(categoria);
    this.paginaDiferencias.set(1);
  }

  onBusquedaDiferencias(valor: string): void {
    this.busquedaDiferencias.set(valor);
    this.paginaDiferencias.set(1);
  }

  cambiarTamanoPagina(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.paginaDiferencias.set(1);
  }

  /** Resumen normalizado: de la subida recién hecha o de la corrida del historial. */
  readonly vista = computed<ResumenVista | null>(() => {
    const totales = this.resultado();
    if (totales) {
      return {
        operacionesEnzona: totales.enzonaPagos + totales.enzonaDevoluciones,
        montoEnzona: numero(totales.enzonaMontoPagos),
        devueltoEnzona: numero(totales.enzonaMontoDevoluciones),
        comisionesEnzona: numero(totales.enzonaComisiones),
        pagosLocal: totales.localPagos,
        montoLocal: numero(totales.localMonto),
        reembolsosLocal: totales.localReembolsos,
        montoReembolsadoLocal: numero(totales.localMontoReembolsado),
        totalDiferencias: totales.totalDiferencias,
        porCategoria: totales.porCategoria,
      };
    }

    const run = this.detalle();
    if (!run) return null;

    return {
      operacionesEnzona: numero(run.enzonaOperaciones),
      montoEnzona: numero(run.enzonaMontoTotal),
      devueltoEnzona: numero(run.enzonaTotalDevuelto),
      comisionesEnzona: numero(run.enzonaTotalComisiones),
      pagosLocal: numero(run.localPagos),
      montoLocal: numero(run.localMonto),
      reembolsosLocal: numero(run.localReembolsos),
      montoReembolsadoLocal: numero(run.localMontoReembolsado),
      totalDiferencias: numero(run.totalDiferencias),
      porCategoria: run.totalesPorCategoria ?? {},
    };
  });

  readonly diferenciasVisibles = computed(() => {
    const run = this.detalle();
    if (!run) return [];
    const categoria = this.categoriaActiva();
    return (run.diferencias ?? [])
      .filter((diferencia) => diferencia.categoria === categoria)
      .sort((a, b) => b.id - a.id);
  });

  constructor() {
    void this.cargarHistorial();
  }

  async cargarHistorial(): Promise<void> {
    this.cargandoHistorial.set(true);
    try {
      this.historial.set(await this.adminService.obtenerHistorialConciliacion());
    } catch (e: any) {
      this.toastr.error(e?.message || this.t.translate('admin.reconciliacion.loadError'));
    } finally {
      this.cargandoHistorial.set(false);
    }
  }

  async abrirDetalle(id: number, conservarResultado = false): Promise<void> {
    this.cargandoDetalle.set(true);
    this.error.set(null);
    try {
      const run = await this.adminService.obtenerDetalleConciliacion(id);
      if (!conservarResultado) this.resultado.set(null);
      this.detalle.set(run);
      this.categoriaActiva.set(this.categoriaConDiferencias(run.totalesPorCategoria));
      this.busquedaDiferencias.set('');
      this.paginaDiferencias.set(1);
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.reconciliacion.detailError'));
    } finally {
      this.cargandoDetalle.set(false);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (archivo) this.seleccionarArchivo(archivo);
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.arrastrando.set(true);
  }

  onDragLeave(): void {
    this.arrastrando.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.arrastrando.set(false);
    const archivo = event.dataTransfer?.files?.[0];
    if (archivo) this.seleccionarArchivo(archivo);
  }

  seleccionarArchivo(archivo: File): void {
    this.error.set(null);

    if (!/\.xlsx?$/i.test(archivo.name)) {
      this.error.set(this.t.translate('admin.reconciliacion.fileType'));
      return;
    }
    if (archivo.size > MAX_ARCHIVO_BYTES) {
      this.error.set(this.t.translate('admin.reconciliacion.fileTooLarge'));
      return;
    }

    this.archivo.set(archivo);
  }

  async subir(): Promise<void> {
    const archivo = this.archivo();
    if (!archivo || this.subiendo()) return;

    this.subiendo.set(true);
    this.error.set(null);
    try {
      const totales = await this.adminService.subirExcelConciliacion(archivo);
      this.resultado.set(totales);
      this.archivo.set(null);

      await this.cargarHistorial();
      const masReciente = this.historial()[0];
      if (masReciente) {
        await this.abrirDetalle(masReciente.id, true);
        this.categoriaActiva.set(this.categoriaConDiferencias(totales.porCategoria));
      }

      this.toastr.exito(
        this.t.translate('admin.reconciliacion.uploadSuccess', { total: totales.totalDiferencias }),
      );
    } catch (e: any) {
      this.error.set(e?.error?.message || e?.message || this.t.translate('admin.reconciliacion.uploadError'));
    } finally {
      this.subiendo.set(false);
    }
  }

  async exportar(id?: number): Promise<void> {
    const runId = id ?? this.detalle()?.id;
    if (!runId || this.exportando()) return;

    this.exportando.set(true);
    try {
      await this.adminService.exportarConciliacion(runId);
      this.toastr.exito(this.t.translate('admin.reconciliacion.exportSuccess'));
    } catch (e: any) {
      this.error.set(e?.message || this.t.translate('admin.reconciliacion.exportError'));
    } finally {
      this.exportando.set(false);
    }
  }

  conteo(categoria: CategoriaConciliacion): number {
    return numero(this.vista()?.porCategoria?.[categoria]);
  }

  claseTab(categoria: CategoriaConciliacion): string {
    return this.categoriaActiva() === categoria
      ? 'border-blue-600 text-blue-700 bg-blue-50'
      : 'border-transparent text-gray-600 hover:bg-gray-50';
  }

  claseSeveridad(severidad: string): string {
    if (severidad === 'alta') return 'bg-red-100 text-red-700';
    if (severidad === 'media') return 'bg-amber-100 text-amber-700';
    return 'bg-gray-100 text-gray-600';
  }

  numero(valor: number | string | null | undefined): number {
    return numero(valor);
  }

  formatoMonto(valor: number | string | null | undefined): string {
    return numero(valor).toLocaleString('es-CU', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  formatearTamano(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  formatoFecha(valor: string | null | undefined): string {
    if (!valor) return '—';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return '—';
    return fecha.toLocaleDateString('es-CU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  periodo(desde: string | null, hasta: string | null): string {
    if (!desde && !hasta) return '—';
    const dia = (valor: string | null): string => (valor ? valor.slice(0, 10) : '…');
    return `${dia(desde)} → ${dia(hasta)}`;
  }

  /** Primera categoría con diferencias; si no hay, la primera del listado. */
  private categoriaConDiferencias(conteo: Record<string, number> = {}): CategoriaConciliacion {
    return CATEGORIAS.find((categoria) => numero(conteo?.[categoria]) > 0) ?? CATEGORIAS[0];
  }
}
