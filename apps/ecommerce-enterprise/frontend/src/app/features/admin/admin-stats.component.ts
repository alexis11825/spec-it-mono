import { Component, ChangeDetectionStrategy, inject, signal, OnInit, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TransPipe } from '../../core/i18n';
import { AdminStatsService, RevenueDataPoint, OrdersByStatus, TopProduct, TicketPromedioDataPoint, VentasPorLocalidad, VentasPorMetodoPago, MetricasEnvio } from './admin-stats.service';
import { RevenueBarComponent } from '../../components/charts/revenue-bar.component';
import { OrdersByStatusBarComponent } from '../../components/charts/orders-by-status-bar.component';

interface ActionItem {
  id: string;
  labelKey: string;
  dias: number;
  action: () => void;
}

@Component({
  selector: 'app-admin-stats',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TransPipe, RevenueBarComponent, OrdersByStatusBarComponent],
  template: `
    <div class="space-y-6">
      <div class="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">{{ 'admin.stats.title' | trans }}</h1>
          <p class="text-gray-500 text-sm">{{ 'admin.stats.subtitle' | trans }}</p>
        </div>
        <a routerLink="/admin" class="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition">{{ 'admin.action.back' | trans }}</a>
      </div>

      <!-- Selector de período -->
      <div class="flex items-center justify-between flex-wrap gap-3">
        <div class="inline-flex rounded-lg border border-gray-200 bg-white p-1">
          @for (a of acciones; track a.id) {
            <button
              type="button"
              (click)="a.action()"
              [disabled]="cargando()"
              [class.bg-blue-600]="dias() === a.dias"
              [class.text-white]="dias() === a.dias"
              [class.text-gray-700]="dias() !== a.dias"
              [class.hover:bg-gray-100]="dias() !== a.dias"
              class="px-4 py-1.5 rounded-md text-sm transition disabled:opacity-50">
              {{ a.labelKey | trans }}
            </button>
          }
        </div>
        <p class="text-xs text-gray-400">{{ 'admin.stats.periodHint' | trans }}</p>
      </div>

      @if (error()) {
        <div class="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{{ error() }}</div>
      }

      <!-- Tarjetas de resumen -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p class="text-xs text-gray-500">{{ 'admin.stats.totalRevenue' | trans }}</p>
          <p class="text-2xl font-bold text-gray-800 mt-1">{{ fmt(ingresosTotales()) }}</p>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p class="text-xs text-gray-500">{{ 'admin.stats.totalOrders' | trans:{days: dias()} }}</p>
          <p class="text-2xl font-bold text-gray-800 mt-1">{{ ordenesPeriodo() }}</p>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p class="text-xs text-gray-500">{{ 'admin.stats.ticketPromedio' | trans }}</p>
          <p class="text-2xl font-bold text-gray-800 mt-1">{{ fmt(ticketPromedio()) }}</p>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p class="text-xs text-gray-500">{{ 'admin.stats.topProductName' | trans }}</p>
          <p class="text-sm font-semibold text-gray-800 mt-1 truncate" [title]="topProducto()?.nombre">{{ topProducto()?.nombre || '—' }}</p>
          <p class="text-xs text-gray-400 mt-1">{{ topProducto()?.totalVendido ?? 0 }} {{ 'admin.stats.units' | trans }}</p>
        </div>
      </div>

      <!-- Envíos y entregas -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p class="text-xs text-gray-500">{{ 'admin.stats.inTransit' | trans }}</p>
          <p class="text-2xl font-bold text-gray-800 mt-1">{{ envios()?.enTransito ?? 0 }}</p>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p class="text-xs text-gray-500">{{ 'admin.stats.deliveredOrders' | trans }}</p>
          <p class="text-2xl font-bold text-gray-800 mt-1">{{ envios()?.entregados ?? 0 }}</p>
          <p class="text-xs text-gray-400 mt-1">{{ 'admin.stats.deliveryRate' | trans }}: {{ envios()?.tasaEntrega ?? 0 }}%</p>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p class="text-xs text-gray-500">{{ 'admin.stats.medianDelivery' | trans }}</p>
          <p class="text-2xl font-bold text-gray-800 mt-1">{{ fmtDias(envios()?.medianaEntregaDias) }}</p>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p class="text-xs text-gray-500">{{ 'admin.stats.pendingShipment48h' | trans }}</p>
          <p class="text-2xl font-bold text-gray-800 mt-1">{{ envios()?.pendientesEnvio48h ?? 0 }}</p>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="text-lg font-semibold mb-4 text-gray-800">{{ 'admin.stats.shippingMix' | trans }}</h3>
          @if (tiposEnvio().length) {
            <div class="space-y-3">
              @for (row of tiposEnvio(); track row.tipo) {
                <div>
                  <div class="flex items-center justify-between text-sm mb-1">
                    <span class="text-gray-700">{{ etiquetaTipoEnvio(row.tipo) }}</span>
                    <span class="text-gray-500">{{ row.pedidos }} · {{ row.porcentaje }}%</span>
                  </div>
                  <div class="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div class="h-full rounded-full bg-blue-500" [style.width.%]="row.porcentaje"></div>
                  </div>
                </div>
              }
            </div>
          } @else {
            <p class="text-sm text-gray-500">Sin datos para mostrar.</p>
          }
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="text-lg font-semibold mb-4 text-gray-800">{{ 'admin.stats.shippingByLocality' | trans }}</h3>
          @if (localidadesEnvio().length) {
            <div class="overflow-x-auto">
              <table class="w-full text-left text-sm">
                <thead>
                  <tr class="border-b text-gray-500">
                    <th class="py-2 pr-4">#</th>
                    <th class="py-2 pr-4">{{ 'admin.stats.locality' | trans }}</th>
                    <th class="py-2 pr-4 text-right">{{ 'admin.stats.orders' | trans }}</th>
                    <th class="py-2 pr-4 text-right">{{ 'admin.stats.delivered' | trans }}</th>
                    <th class="py-2 pr-4 text-right">{{ 'admin.stats.deliveryRate' | trans }}</th>
                    <th class="py-2 pr-4 text-right">{{ 'admin.stats.deliveryDays' | trans }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of localidadesEnvio(); track row.localidad) {
                    <tr class="border-b border-gray-50">
                      <td class="py-2 pr-4 text-gray-400">{{ $index + 1 }}</td>
                      <td class="py-2 pr-4 text-gray-700">{{ row.localidad || '—' }}</td>
                      <td class="py-2 pr-4 text-right text-gray-700">{{ row.pedidos }}</td>
                      <td class="py-2 pr-4 text-right text-gray-700">{{ row.entregados }}</td>
                      <td class="py-2 pr-4 text-right font-medium">{{ row.tasaEntrega }}%</td>
                      <td class="py-2 pr-4 text-right text-gray-700">{{ fmtDias(row.diasEntrega) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="text-sm text-gray-500">Sin datos para mostrar.</p>
          }
        </div>
      </div>

      <!-- Gráficos -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <app-revenue-bar
          [title]="'admin.stats.revenue' | trans"
          [rows]="revenueRows()" />

        <app-orders-by-status-bar
          [title]="'admin.stats.ordersByStatus' | trans"
          [data]="ordenesPorEstado()" />
      </div>

      <!-- Tablas por localidad y método de pago -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="text-lg font-semibold mb-4 text-gray-800">{{ 'admin.stats.salesByLocality' | trans }}</h3>
          @if (localidadRows().length) {
            <div class="overflow-x-auto">
              <table class="w-full text-left text-sm">
                <thead>
                  <tr class="border-b text-gray-500">
                    <th class="py-2 pr-4">#</th>
                    <th class="py-2 pr-4">{{ 'admin.stats.locality' | trans }}</th>
                    <th class="py-2 pr-4 text-right">{{ 'admin.stats.revenue' | trans }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of localidadRows(); track row.localidad) {
                    <tr class="border-b border-gray-50">
                      <td class="py-2 pr-4 text-gray-400">{{ $index + 1 }}</td>
                      <td class="py-2 pr-4 text-gray-700">{{ row.localidad || '—' }}</td>
                      <td class="py-2 pr-4 text-right font-medium">{{ fmt(row.ingresos) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="text-sm text-gray-500">Sin datos para mostrar.</p>
          }
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="text-lg font-semibold mb-4 text-gray-800">{{ 'admin.stats.salesByPaymentMethod' | trans }}</h3>
          @if (metodoRows().length) {
            <div class="overflow-x-auto">
              <table class="w-full text-left text-sm">
                <thead>
                  <tr class="border-b text-gray-500">
                    <th class="py-2 pr-4">#</th>
                    <th class="py-2 pr-4">{{ 'admin.stats.paymentMethod' | trans }}</th>
                    <th class="py-2 pr-4 text-right">{{ 'admin.stats.revenue' | trans }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of metodoRows(); track row.metodoPago) {
                    <tr class="border-b border-gray-50">
                      <td class="py-2 pr-4 text-gray-400">{{ $index + 1 }}</td>
                      <td class="py-2 pr-4 text-gray-700">{{ row.metodoPago || '—' }}</td>
                      <td class="py-2 pr-4 text-right font-medium">{{ fmt(row.ingresos) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="text-sm text-gray-500">Sin datos para mostrar.</p>
          }
        </div>
      </div>

    </div>
  `,
})
export class AdminStatsDashboardComponent implements OnInit {
  private readonly statsService = inject(AdminStatsService);

  cargando = signal(false);
  error = signal('');
  dias = signal(7);

  revenueRows = signal<RevenueDataPoint[]>([]);
  ordenesPorEstado = signal<OrdersByStatus>({ draft: 0, confirmed: 0, paid: 0, cancelled: 0 });
  topProducto = signal<TopProduct | null>(null);
  ticketPromedio = signal(0);
  localidadRows = signal<VentasPorLocalidad[]>([]);
  metodoRows = signal<VentasPorMetodoPago[]>([]);
  envios = signal<MetricasEnvio | null>(null);

  ingresosTotales = computed(() =>
    this.revenueRows().reduce((sum, r) => sum + (Number(r.revenue) || 0), 0)
  );

  ordenesPeriodo = computed(() =>
    this.revenueRows().reduce((sum, r) => sum + (Number(r.orderCount) || 0), 0)
  );

  tiposEnvio = computed(() => {
    const filas = this.envios()?.porTipo ?? [];
    const total = filas.reduce((sum, f) => sum + (Number(f.pedidos) || 0), 0);
    return filas.map((f) => {
      const pedidos = Number(f.pedidos) || 0;
      return {
        tipo: f.tipo,
        pedidos,
        porcentaje: total > 0 ? Math.round((pedidos / total) * 1000) / 10 : 0,
      };
    });
  });

  localidadesEnvio = computed(() => this.envios()?.porLocalidad ?? []);

  readonly acciones: ActionItem[] = [
    { id: '7d', labelKey: 'admin.stats.last7Days', dias: 7, action: () => void this.cargarDatos(7) },
    { id: '30d', labelKey: 'admin.stats.last30Days', dias: 30, action: () => void this.cargarDatos(30) },
    { id: '90d', labelKey: 'admin.stats.last90Days', dias: 90, action: () => void this.cargarDatos(90) },
  ];

  fmt(n: number): string {
    return (Number(n) || 0).toLocaleString('es-CU', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  fmtDias(n: number | null | undefined): string {
    return n === null || n === undefined ? '—' : `${Number(n).toFixed(1)} d`;
  }

  etiquetaTipoEnvio(tipo: string): string {
    const etiquetas: Record<string, string> = {
      domicilio: 'Domicilio',
      mensajeria: 'Mensajería',
      recogida: 'Recogida',
    };
    return etiquetas[tipo] ?? tipo;
  }

  ngOnInit(): void {
    void this.cargarDatos(7);
  }

  async cargarDatos(dias = 7): Promise<void> {
    this.cargando.set(true);
    this.error.set('');
    try {
      const [revenue, byStatus, top, ticket, localidades, metodos, envios] = await Promise.all([
        this.statsService.obtenerIngresos(dias),
        this.statsService.obtenerOrdenesPorEstado(),
        this.statsService.obtenerTopProductos(5),
        this.statsService.obtenerTicketPromedio(dias),
        this.statsService.obtenerVentasPorLocalidad(),
        this.statsService.obtenerVentasPorMetodoPago(),
        this.statsService.obtenerMetricasEnvio(dias),
      ]);

      this.dias.set(dias);
      this.revenueRows.set(Array.isArray(revenue) ? revenue : []);
      this.ordenesPorEstado.set(this.normalizarEstado(byStatus));
      this.topProducto.set(Array.isArray(top) && top.length ? top[0] : null);
      this.localidadRows.set(this.normalizarFilas(localidades));
      this.metodoRows.set(this.normalizarFilasMetodo(metodos));
      this.envios.set(envios ?? null);
      this.ticketPromedio.set(this.calcularTicketPromedio(ticket));
    } catch (e: any) {
      this.error.set(e?.error?.message || e?.message || 'Error al cargar las estadísticas');
    } finally {
      this.cargando.set(false);
    }
  }

  private normalizarEstado(raw: unknown): OrdersByStatus {
    const r = (raw ?? {}) as Partial<OrdersByStatus>;
    return {
      draft: Number(r.draft) || 0,
      confirmed: Number(r.confirmed) || 0,
      paid: Number(r.paid) || 0,
      cancelled: Number(r.cancelled) || 0,
    };
  }

  private normalizarFilas(raw: unknown): VentasPorLocalidad[] {
    if (!Array.isArray(raw)) return [];
    return raw.map((r: any) => ({
      localidad: r?.localidad ?? 'Sin localidad',
      ordenes: Number(r?.ordenes) || 0,
      ingresos: Number(r?.ingresos) || 0,
    }));
  }

  private normalizarFilasMetodo(raw: unknown): VentasPorMetodoPago[] {
    if (!Array.isArray(raw)) return [];
    return raw.map((r: any) => ({
      metodoPago: r?.metodoPago ?? 'Sin especificar',
      ordenes: Number(r?.ordenes) || 0,
      ingresos: Number(r?.ingresos) || 0,
    }));
  }

  private calcularTicketPromedio(rows: unknown): number {
    if (!Array.isArray(rows)) return 0;
    const valores = (rows as TicketPromedioDataPoint[])
      .map((r) => Number(r?.ticketPromedio) || 0)
      .filter((v) => v > 0);
    if (!valores.length) return 0;
    return valores.reduce((sum, v) => sum + v, 0) / valores.length;
  }
}
