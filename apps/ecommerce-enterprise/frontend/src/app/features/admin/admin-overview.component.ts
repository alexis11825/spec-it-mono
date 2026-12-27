import { Component, ChangeDetectionStrategy, inject, signal, computed, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { AdminService, AdminStats, RevenueDataPoint, OrdersByStatus, TopProduct, TopCategory, LowStockAlert, AdminAuditEntry, MonthlyRevenuePoint, EmbudoConversion, ResumenKpis, ClientesKpis, ContabilidadResumen, ComprobanteProblematico, ComprobanteEstado } from './admin.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { CurrencyDisplayPipe } from '../../shared/pipes/currency.pipe';
import { ToastrService } from '../../core/services/toastr.service';
import { ORDER_STATUS_KEYS } from './order-status.util';

interface KpiCard {
  labelKey: string;
  value: number | null;
  isCurrency: boolean;
  trend: 'up' | 'down' | 'neutral';
  trendPercent: number;
  icon: string;
  colorClass: string;
  trendClass: string;
  showTrend: boolean;
  trendLabelKey: string;
}

@Component({
  selector: 'app-admin-overview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TransPipe, RouterLink, BaseChartDirective, DecimalPipe, CurrencyDisplayPipe],
  template: `
    <div class="space-y-6">
      <div class="flex items-center justify-between flex-wrap gap-3">
        <h1 class="text-2xl font-bold text-gray-800">{{ 'admin.overview.dashboard' | trans }}</h1>
        <div class="flex gap-1 bg-white border border-gray-200 rounded-lg p-1">
          @for (op of [7, 30, 90]; track op) {
            <button
              (click)="cambiarDias(op)"
              class="px-3 py-1 text-xs font-medium rounded-md transition"
              [class]="diasSeleccionados() === op ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'"
            >{{ op }} días</button>
          }
        </div>
      </div>

      <!-- KPI Cards: ventas hoy/mes, pedidos del mes, ticket promedio, clientes nuevos, stock bajo -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        @for (kpi of kpis(); track kpi.labelKey) {
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition-shadow">
            <div class="flex items-center justify-between mb-3">
              <span class="text-sm font-medium text-gray-500">{{ kpi.labelKey | trans }}</span>
              <span class="text-2xl">{{ kpi.icon }}</span>
            </div>
            <p class="text-3xl font-bold" [class]="kpi.colorClass">
              @if (kpi.value === null) {
                —
              } @else if (kpi.isCurrency) {
                {{ kpi.value | currencyDisplay }}
              } @else {
                {{ kpi.value | number }}
              }
            </p>
            <div class="flex items-center gap-1 mt-2">
              @if (kpi.showTrend) {
                @switch (kpi.trend) {
                  @case ('up') { <span class="{{ kpi.trendClass }}">↗</span> }
                  @case ('down') { <span class="{{ kpi.trendClass }}">↘</span> }
                  @default { <span class="text-gray-400">↔</span> }
                }
                <span class="text-xs font-medium" [class]="kpi.trendClass">{{ kpi.trendPercent > 0 ? '+' : '' }}{{ kpi.trendPercent | number:'1.1-1' }}%</span>
                <span class="text-xs text-gray-400">{{ kpi.trendLabelKey | trans }}</span>
              }
            </div>
          </div>
        }
      </div>

      @if (cargando()) {
        <div class="flex items-center justify-center py-12">
          <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span class="ml-3 text-gray-500 text-sm">{{ 'admin.overview.loading' | trans }}</span>
        </div>
      } @else if (error()) {
        <div class="bg-red-50 border border-red-200 rounded-lg p-4">
          <p class="text-red-700 text-sm">{{ error() }}</p>
        </div>
      } @else {

        <!-- Contabilidad → Odoo -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <div class="flex items-center justify-between flex-wrap gap-2 mb-4">
            <h3 class="text-lg font-semibold text-gray-800">{{ 'admin.contabilidad.title' | trans }}</h3>
            @if (contabilidad(); as c) {
              <span
                class="text-xs font-semibold px-2 py-0.5 rounded-full"
                [class]="contabilidadAlDia() ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'">
                @if (contabilidadAlDia()) {
                  {{ 'admin.contabilidad.upToDate' | trans }}
                } @else {
                  {{ 'admin.contabilidad.pendingCount' | trans: { count: contabilidadProblematicos() } }}
                }
              </span>
            }
          </div>

          @if (contabilidad(); as c) {
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              <div class="bg-emerald-50 rounded-lg p-3">
                <p class="text-xs text-emerald-700">{{ 'admin.contabilidad.synced' | trans }}</p>
                <p class="text-xl font-bold text-emerald-700">{{ c.porEstado.sincronizado }}</p>
              </div>
              <div class="bg-amber-50 rounded-lg p-3">
                <p class="text-xs text-amber-700">{{ 'admin.contabilidad.pending' | trans }}</p>
                <p class="text-xl font-bold text-amber-700">{{ c.porEstado.pendiente }}</p>
              </div>
              <div class="bg-orange-50 rounded-lg p-3">
                <p class="text-xs text-orange-700">{{ 'admin.contabilidad.withError' | trans }}</p>
                <p class="text-xl font-bold text-orange-700">{{ c.porEstado.error }}</p>
              </div>
              <div class="bg-red-50 rounded-lg p-3">
                <p class="text-xs text-red-700">{{ 'admin.contabilidad.failed' | trans }}</p>
                <p class="text-xl font-bold text-red-700">{{ c.porEstado.fallido }}</p>
              </div>
            </div>

            <p class="text-xs text-gray-500 mb-3">
              {{ 'admin.contabilidad.coverage' | trans: { synced: c.facturasSincronizadas, paid: c.ordenesPagadas } }}
              @if (c.ultimaSincronizacion) {
                · {{ 'admin.contabilidad.lastSync' | trans }}: {{ tiempoRelativo(c.ultimaSincronizacion) }}
              }
            </p>

            @if (c.ordenesPagadasSinFactura.length) {
              <p class="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
                {{ 'admin.contabilidad.paidWithoutInvoice' | trans: { ids: c.ordenesPagadasSinFactura.join(', ') } }}
              </p>
            }

            @if (c.problematicos.length) {
              <div class="overflow-x-auto">
                <table class="min-w-full text-sm">
                  <thead class="bg-gray-50">
                    <tr>
                      <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.contabilidad.order' | trans }}</th>
                      <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.contabilidad.type' | trans }}</th>
                      <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.contabilidad.status' | trans }}</th>
                      <th class="px-3 py-2 text-right text-gray-600">{{ 'admin.contabilidad.attempts' | trans }}</th>
                      <th class="px-3 py-2 text-left text-gray-600">{{ 'admin.contabilidad.lastError' | trans }}</th>
                      <th class="px-3 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (item of c.problematicos; track item.id) {
                      <tr class="border-b border-gray-50 hover:bg-gray-50">
                        <td class="px-3 py-2">
                          <a [routerLink]="['/admin/orders', item.orderId]" class="text-blue-600 hover:underline">#{{ item.orderId }}</a>
                        </td>
                        <td class="px-3 py-2 text-gray-700">{{ ('admin.contabilidad.tipo.' + item.tipo) | trans }}</td>
                        <td class="px-3 py-2">
                          <span class="text-xs font-medium px-2 py-0.5 rounded-full" [class]="contabilidadEstadoClase(item.estado)">
                            {{ ('admin.contabilidad.estado.' + item.estado) | trans }}
                          </span>
                        </td>
                        <td class="px-3 py-2 text-right text-gray-600">{{ item.intentos }}</td>
                        <td class="px-3 py-2 text-red-600 max-w-xs truncate" [title]="item.ultimoError || ''">{{ item.ultimoError || '—' }}</td>
                        <td class="px-3 py-2 text-right">
                          <button
                            (click)="reintentarComprobante(item)"
                            [disabled]="reintentandoComprobante() === item.id"
                            class="text-xs px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition disabled:opacity-50">
                            {{ (reintentandoComprobante() === item.id ? 'admin.contabilidad.retrying' : 'admin.contabilidad.retry') | trans }}
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else if (!c.ordenesPagadasSinFactura.length) {
              <p class="text-sm text-emerald-700">{{ 'admin.contabilidad.allSynced' | trans }}</p>
            }
          } @else {
            <p class="text-sm text-gray-400">{{ 'admin.contabilidad.noData' | trans }}</p>
          }
        </div>

        <!-- Charts Row -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <!-- Revenue Chart -->
          <div class="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.dashboard.revenueChart' | trans: { days: diasSeleccionados() } }}</h3>
            <div class="relative" style="height: 280px;">
              <canvas baseChart
                [data]="revenueChartData()"
                [options]="revenueChartOptions"
                [type]="'bar'">
              </canvas>
            </div>
          </div>

          <!-- Orders by Status Donut -->
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.dashboard.ordersByStatus' | trans }}</h3>
            <div class="relative flex items-center justify-center" style="height: 220px;">
              <canvas baseChart
                [data]="donutChartData()"
                [options]="donutChartOptions"
                [type]="'doughnut'">
              </canvas>
            </div>
            <div class="mt-3 space-y-1">
              @for (item of donutLegend(); track item.label) {
                <div class="flex items-center gap-2 text-xs">
                  <span class="w-3 h-3 rounded-full inline-block" [style.background]="item.color"></span>
                  <span class="text-gray-600">{{ item.label }}</span>
                  <span class="font-semibold text-gray-800 ml-auto">{{ item.count }}</span>
                </div>
              }
            </div>
          </div>
        </div>

        <!-- Monthly Revenue (12 meses, comparación mes vs mes) + Embudo de conversión -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <div class="flex items-center justify-between flex-wrap gap-2 mb-4">
              <h3 class="text-lg font-semibold text-gray-800">{{ 'admin.dashboard.revenueMonthly' | trans }}</h3>
              @if (variacionMesPorMes() !== null) {
                <span
                  class="text-xs font-medium px-2 py-0.5 rounded-full"
                  [class]="variacionMesPorMes()! >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'">
                  {{ variacionMesPorMes()! > 0 ? '+' : '' }}{{ variacionMesPorMes() | number:'1.1-1' }}% {{ 'admin.dashboard.momVariation' | trans }}
                </span>
              }
            </div>
            <div class="relative" style="height: 280px;">
              <canvas baseChart
                [data]="monthlyRevenueChart()"
                [options]="revenueChartOptions"
                [type]="'bar'">
              </canvas>
            </div>
          </div>

          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.dashboard.funnel' | trans }}</h3>
            @if (funnelData().visitas === 0) {
              <p class="text-gray-400 text-sm py-10 text-center">{{ 'admin.dashboard.noFunnel' | trans }}</p>
            } @else {
              <div class="relative" style="height: 240px;">
                <canvas baseChart
                  [data]="funnelChartData()"
                  [options]="funnelChartOptions"
                  [type]="'bar'">
                </canvas>
              </div>
              <div class="mt-3 space-y-1">
                @for (etapa of funnelEtapas(); track etapa.labelKey) {
                  <div class="flex items-center gap-2 text-xs">
                    <span class="text-gray-600">{{ etapa.labelKey | trans }}</span>
                    <span class="font-semibold text-gray-800 ml-auto">{{ etapa.valor | number }}</span>
                    @if (etapa.tasa !== null) {
                      <span class="text-gray-400">({{ etapa.tasa | number:'1.1-1' }}%)</span>
                    }
                  </div>
                }
              </div>
            }
          </div>
        </div>

        <!-- Activity + Alerts Row -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- Activity Feed -->
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-lg font-semibold text-gray-800">{{ 'admin.dashboard.recentActivity' | trans }}</h3>
              <a routerLink="/admin/audit" class="text-xs text-blue-600 hover:underline">{{ 'admin.dashboard.viewAudit' | trans }}</a>
            </div>
            @if (actividad().length === 0) {
              <p class="text-gray-400 text-sm py-4">{{ 'admin.dashboard.noActivity' | trans }}</p>
            } @else {
              <div class="space-y-1 max-h-72 overflow-y-auto">
                @for (item of actividad(); track item.id) {
                  <div class="flex items-start gap-3 py-2 border-b border-gray-50 last:border-0">
                    <span class="text-lg mt-0.5">{{ actividadIcono(item.accion) }}</span>
                    <div class="flex-1 min-w-0">
                      <p class="text-sm text-gray-700 truncate">{{ actividadDescripcion(item) }}</p>
                      <p class="text-xs text-gray-400">{{ tiempoRelativo(item.timestamp) }}</p>
                    </div>
                  </div>
                }
              </div>
            }
          </div>

          <!-- Low Stock Alerts -->
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-lg font-semibold text-gray-800">{{ 'admin.dashboard.lowStockAlerts' | trans }}</h3>
              <a routerLink="/admin/inventory" class="text-xs text-blue-600 hover:underline">{{ 'admin.dashboard.viewInventory' | trans }}</a>
            </div>
            @if (alertasStock().length === 0) {
              <p class="text-gray-400 text-sm py-4">{{ 'admin.dashboard.noLowStock' | trans }}</p>
            } @else {
              <div class="space-y-2 max-h-72 overflow-y-auto">
                @for (alert of alertasStock(); track alert.productId) {
                  <div class="flex items-center gap-3 p-3 rounded-lg" [class]="alertaFondo(alert)">
                    <span class="text-lg">{{ alertaIcono(alert) }}</span>
                    <div class="flex-1 min-w-0">
                      <p class="text-sm font-medium text-gray-800 truncate">{{ alert.nombre }}</p>
                      <p class="text-xs text-gray-500">{{ alert.stockDisponible }} / {{ alert.stockMinimo }} mínimo</p>
                    </div>
                    <span class="text-xs font-semibold px-2 py-0.5 rounded-full" [class]="alertaBadge(alert)">
                      {{ alertaSeveridad(alert) }}
                    </span>
                  </div>
                }
              </div>
            }
          </div>
        </div>

        <!-- Top Products -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.dashboard.topProducts' | trans }}</h3>
          @if (topProductos().length === 0) {
            <p class="text-gray-400 text-sm py-4">{{ 'admin.dashboard.noTopProducts' | trans }}</p>
          } @else {
            <div class="overflow-x-auto">
              <table class="min-w-full text-sm">
                <thead class="bg-gray-50">
                  <tr>
                    <th class="px-4 py-2 text-left text-gray-600">#</th>
                    <th class="px-4 py-2 text-left text-gray-600">Producto</th>
                    <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.dashboard.sold' | trans }}</th>
                    <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.dashboard.income' | trans }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of topProductos(); track p.productId; let i = $index) {
                    <tr class="border-b border-gray-50 hover:bg-gray-50">
                      <td class="px-4 py-2 text-gray-500 font-medium">{{ i + 1 }}</td>
                      <td class="px-4 py-2 text-gray-800">{{ p.nombre }}</td>
                      <td class="px-4 py-2 text-right text-gray-600">{{ p.totalVendido }}</td>
                      <td class="px-4 py-2 text-right font-medium text-gray-800">{{ p.ingresos | number:'1.2-2' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>

        <!-- Top Categorías -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.dashboard.topCategories' | trans }}</h3>
          @if (topCategorias().length === 0) {
            <p class="text-gray-400 text-sm py-4">{{ 'admin.dashboard.noTopCategories' | trans }}</p>
          } @else {
            <div class="overflow-x-auto">
              <table class="min-w-full text-sm">
                <thead class="bg-gray-50">
                  <tr>
                    <th class="px-4 py-2 text-left text-gray-600">#</th>
                    <th class="px-4 py-2 text-left text-gray-600">{{ 'admin.dashboard.category' | trans }}</th>
                    <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.dashboard.sold' | trans }}</th>
                    <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.dashboard.categoryOrders' | trans }}</th>
                    <th class="px-4 py-2 text-right text-gray-600">{{ 'admin.dashboard.income' | trans }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of topCategorias(); track c.categoria; let i = $index) {
                    <tr class="border-b border-gray-50 hover:bg-gray-50">
                      <td class="px-4 py-2 text-gray-500 font-medium">{{ i + 1 }}</td>
                      <td class="px-4 py-2 text-gray-800">{{ c.categoria }}</td>
                      <td class="px-4 py-2 text-right text-gray-600">{{ c.totalVendido }}</td>
                      <td class="px-4 py-2 text-right text-gray-600">{{ c.ordenes }}</td>
                      <td class="px-4 py-2 text-right font-medium text-gray-800">{{ c.ingresos | number:'1.2-2' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>

        <!-- Exportación de datos -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.export.title' | trans }}</h3>
          <div class="flex flex-wrap gap-3">
            <button
              (click)="exportarOrdenes('ventas')"
              [disabled]="exportando()"
              class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition disabled:opacity-50">
              {{ 'admin.export.orders' | trans }}
            </button>
            <button
              (click)="exportarOrdenes('facturas')"
              [disabled]="exportando()"
              class="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition disabled:opacity-50">
              {{ 'admin.export.invoices' | trans }}
            </button>
            <button
              (click)="exportarInventario()"
              [disabled]="exportando()"
              class="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition disabled:opacity-50">
              {{ 'admin.export.inventory' | trans }}
            </button>
            <button
              (click)="exportarClientes()"
              [disabled]="exportando()"
              class="px-4 py-2 bg-slate-600 text-white rounded-lg text-sm font-medium hover:bg-slate-700 transition disabled:opacity-50">
              {{ 'admin.export.customers' | trans }}
            </button>
          </div>
          @if (exportando()) {
            <p class="text-xs text-gray-500 mt-3">{{ 'admin.export.exporting' | trans }}</p>
          }
        </div>
      }
    </div>
  `,
})
export class AdminOverviewComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  cargando = signal(true);
  error = signal<string | null>(null);
  diasSeleccionados = signal(7);
  exportando = signal(false);

  // Raw data signals
  stats = signal<AdminStats>({ productos: null, ordenes: null, usuarios: null });
  revenueData = signal<RevenueDataPoint[]>([]);
  ordersByStatus = signal<OrdersByStatus>({
    draft: 0, confirmed: 0, pending_verification: 0, paid: 0,
    shipped: 0, delivered: 0, cancelled: 0, refunded: 0,
  });
  topProductos = signal<TopProduct[]>([]);
  alertasStock = signal<LowStockAlert[]>([]);
  actividad = signal<AdminAuditEntry[]>([]);

  // M1: resumen de KPIs (hoy / mes / mes anterior) y KPIs de clientes
  resumenKpis = signal<ResumenKpis | null>(null);
  clientesKpis = signal<ClientesKpis | null>(null);

  // M1: serie mensual y embudo de conversión
  monthlyRevenueData = signal<MonthlyRevenuePoint[]>([]);
  funnelData = signal<EmbudoConversion>({ visitas: 0, carrito: 0, checkout: 0, compra: 0, tasaVisitaCarrito: 0, tasaCarritoCheckout: 0, tasaCheckoutCompra: 0 });
  topCategorias = signal<TopCategory[]>([]);

  // Contabilidad (comprobantes → Odoo)
  contabilidad = signal<ContabilidadResumen | null>(null);
  reintentandoComprobante = signal<number | null>(null);

  contabilidadAlDia = computed<boolean>(() => {
    const c = this.contabilidad();
    if (!c) return false;
    const atascados = c.porEstado.pendiente + c.porEstado.error + c.porEstado.fallido;
    return atascados === 0 && c.problematicos.length === 0 && c.ordenesPagadasSinFactura.length === 0;
  });

  contabilidadProblematicos = computed<number>(() => {
    const c = this.contabilidad();
    if (!c) return 0;
    return c.porEstado.pendiente + c.porEstado.error + c.porEstado.fallido + c.ordenesPagadasSinFactura.length;
  });

  // revenueData contiene 2x el período seleccionado: la primera mitad es el período anterior
  datosPeriodo = computed<RevenueDataPoint[]>(() => {
    const data = this.revenueData();
    const dias = this.diasSeleccionados();
    return data.length > dias ? data.slice(-dias) : data;
  });

  /**
   * Tarjetas KPI de M1: ventas de hoy y del mes, pedidos del mes, ticket
   * promedio, clientes nuevos y productos con stock bajo. La variación se
   * calcula contra el mes anterior cuando el backend la expone.
   */
  kpis = computed<KpiCard[]>(() => {
    const r = this.resumenKpis();
    const c = this.clientesKpis();
    const stockBajo = this.alertasStock().length;
    const mes = 'admin.dashboard.vsPreviousMonth';

    return [
      this.buildKpi('admin.dashboard.salesToday', r?.ventasHoy ?? null, null, true, '💰', 'text-emerald-600', mes),
      this.buildKpi('admin.dashboard.salesMonth', r?.ventasMes ?? null, r?.ventasMesAnterior ?? null, true, '📈', 'text-emerald-600', mes),
      this.buildKpi('admin.dashboard.ordersMonth', r?.ordenesMes ?? null, r?.ordenesMesAnterior ?? null, false, '📦', 'text-blue-600', mes),
      this.buildKpi('admin.dashboard.avgTicket', r?.ticketPromedioMes ?? null, null, true, '🧾', 'text-violet-600', mes),
      this.buildKpi('admin.dashboard.newCustomers', c?.nuevosMes ?? null, c?.nuevosMesAnterior ?? null, false, '👥', 'text-indigo-600', mes),
      this.buildKpi('admin.dashboard.lowStockCount', stockBajo, null, false, '⚠️', 'text-amber-600', mes),
    ];
  });

  /** Variación % del último mes del gráfico respecto al anterior. */
  variacionMesPorMes = computed<number | null>(() => {
    const data = this.monthlyRevenueData();
    if (data.length < 2) return null;
    const actual = data[data.length - 1].revenue;
    const previo = data[data.length - 2].revenue;
    if (!previo) return null;
    return ((actual - previo) / previo) * 100;
  });

  /** Etapas del embudo con su tasa de conversión desde la etapa anterior. */
  funnelEtapas = computed<Array<{ labelKey: string; valor: number; tasa: number | null }>>(() => {
    const f = this.funnelData();
    return [
      { labelKey: 'admin.dashboard.funnelVisits', valor: f.visitas, tasa: null },
      { labelKey: 'admin.dashboard.funnelCart', valor: f.carrito, tasa: f.tasaVisitaCarrito },
      { labelKey: 'admin.dashboard.funnelCheckout', valor: f.checkout, tasa: f.tasaCarritoCheckout },
      { labelKey: 'admin.dashboard.funnelPurchase', valor: f.compra, tasa: f.tasaCheckoutCompra },
    ];
  });

  // Datos mensuales para el gráfico de 12 meses con comparación mes vs mes %
  monthlyRevenueChart = computed<ChartConfiguration<'bar'>['data']>(() => {
    const data = this.monthlyRevenueData();
    if (!data.length) return { labels: [], datasets: [] };

    const labels = data.map(d => d.month);
    const ingresos = data.map(d => d.revenue);
    const ordenes = data.map(d => d.orderCount);

    return {
      labels,
      datasets: [
        {
          label: 'Ingresos',
          data: ingresos,
          backgroundColor: 'rgba(16, 185, 129, 0.6)',
          borderColor: 'rgb(16, 185, 129)',
          borderWidth: 1,
          borderRadius: 4,
          yAxisID: 'y',
        },
        {
          label: 'Órdenes',
          data: ordenes,
          backgroundColor: 'rgba(59, 130, 246, 0.6)',
          borderColor: 'rgb(59, 130, 246)',
          borderWidth: 1,
          borderRadius: 4,
          yAxisID: 'y1',
        },
      ],
    };
  });

  // Embudo de conversión computed
  funnelChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const data = this.funnelData();
    if (!data.visitas) return { labels: [], datasets: [] };

    const labels = ['Visitas', 'Carrito', 'Checkout', 'Compra'];
    const valores = [data.visitas, data.carrito, data.checkout, data.compra];
    const porcentajes = [
      data.tasaVisitaCarrito,
      data.tasaCarritoCheckout,
      data.tasaCheckoutCompra,
    ];

    return {
      labels,
      datasets: [{
        label: 'Tasa de conversión',
        data: valores,
        backgroundColor: ['rgba(59, 130, 246, 0.6)', 'rgba(16, 185, 129, 0.6)', 'rgba(239, 68, 68, 0.6)', 'rgba(250, 205, 81, 0.6)'],
        borderWidth: 1,
      }],
    };
  });

  // ── Exportación CSV ──────────────────────────────────────────

  async exportarOrdenes(tipo: 'ventas' | 'facturas'): Promise<void> {
    this.exportando.set(true);
    try {
      const csv = await this.adminService.exportarOrdenesCsv(tipo);
      const filename = `ordenes-${tipo}-${new Date().toISOString().slice(0, 10)}.csv`;
      AdminService.descargarCsv(csv, filename);
      this.toastr.exito(this.t.translate('admin.export.exported'));
    } catch (e: any) {
      this.toastr.error(e?.message || this.t.translate('admin.export.error'));
    } finally {
      this.exportando.set(false);
    }
  }

  async exportarInventario(): Promise<void> {
    this.exportando.set(true);
    try {
      const csv = await this.adminService.exportarInventarioCsv();
      const filename = `inventario-${new Date().toISOString().slice(0, 10)}.csv`;
      AdminService.descargarCsv(csv, filename);
      this.toastr.exito(this.t.translate('admin.export.exported'));
    } catch (e: any) {
      this.toastr.error(e?.message || this.t.translate('admin.export.error'));
    } finally {
      this.exportando.set(false);
    }
  }

  async exportarClientes(): Promise<void> {
    this.exportando.set(true);
    try {
      const csv = await this.adminService.exportarClientesCsv();
      const filename = `clientes-${new Date().toISOString().slice(0, 10)}.csv`;
      AdminService.descargarCsv(csv, filename);
      this.toastr.exito(this.t.translate('admin.export.exported'));
    } catch (e: any) {
      this.toastr.error(e?.message || this.t.translate('admin.export.error'));
    } finally {
      this.exportando.set(false);
    }
  }

  contabilidadEstadoClase(estado: ComprobanteEstado): string {
    switch (estado) {
      case 'sincronizado': return 'bg-emerald-100 text-emerald-700';
      case 'pendiente': return 'bg-amber-100 text-amber-700';
      case 'error': return 'bg-orange-100 text-orange-700';
      default: return 'bg-red-100 text-red-700';
    }
  }

  async reintentarComprobante(item: ComprobanteProblematico): Promise<void> {
    this.reintentandoComprobante.set(item.id);
    try {
      await this.adminService.reintentarComprobante(item.orderId, item.id);
      this.toastr.exito(this.t.translate('admin.contabilidad.retryOk'));
      this.contabilidad.set(await this.adminService.obtenerResumenContabilidad());
    } catch (e: any) {
      this.toastr.error(e?.message || this.t.translate('admin.contabilidad.retryError'));
    } finally {
      this.reintentandoComprobante.set(null);
    }
  }

  private buildKpi(
    labelKey: string,
    current: number | null,
    previous: number | null,
    isCurrency: boolean,
    icon: string,
    colorClass: string,
    trendLabelKey: string,
  ): KpiCard {
    let trend: 'up' | 'down' | 'neutral' = 'neutral';
    let trendPercent = 0;
    let trendClass = 'text-gray-400';
    const showTrend = current !== null && previous !== null && previous > 0;
    if (showTrend) {
      trendPercent = ((current! - previous!) / previous!) * 100;
      if (trendPercent > 1) { trend = 'up'; trendClass = 'text-emerald-600'; }
      else if (trendPercent < -1) { trend = 'down'; trendClass = 'text-red-600'; }
    }
    return { labelKey, value: current, isCurrency, trend, trendPercent, icon, colorClass, trendClass, showTrend, trendLabelKey };
  }

  // Revenue bar chart
  revenueChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const data = this.datosPeriodo();
    return {
      labels: data.map(d => {
        const date = new Date(d.date + 'T12:00:00');
        return date.toLocaleDateString('es-CU', { day: '2-digit', month: 'short' });
      }),
      datasets: [
        {
          label: 'Ingresos',
          data: data.map(d => d.revenue),
          backgroundColor: 'rgba(16, 185, 129, 0.6)',
          borderColor: 'rgb(16, 185, 129)',
          borderWidth: 1,
          borderRadius: 4,
          yAxisID: 'y',
        },
        {
          label: 'Órdenes',
          data: data.map(d => d.orderCount),
          backgroundColor: 'rgba(59, 130, 246, 0.6)',
          borderColor: 'rgb(59, 130, 246)',
          borderWidth: 1,
          borderRadius: 4,
          yAxisID: 'y1',
        },
      ],
    };
  });

  revenueChartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'top', labels: { usePointStyle: true, pointStyle: 'rectRounded', font: { size: 11 } } },
    },
    scales: {
      y: { type: 'linear', display: true, position: 'left', title: { display: true, text: 'Ingresos' }, grid: { color: 'rgba(0,0,0,0.04)' } },
      y1: { type: 'linear', display: true, position: 'right', title: { display: true, text: 'Órdenes' }, grid: { drawOnChartArea: false } },
      x: { grid: { display: false } },
    },
  };

  funnelChartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.04)' } },
      x: { grid: { display: false } },
    },
  };

  // Donut chart — los 8 estados del ciclo de vida de la orden
  private readonly statusOrder = ['draft', 'confirmed', 'pending_verification', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as const;
  private statusColors = ['#6B7280', '#3B82F6', '#F59E0B', '#10B981', '#8B5CF6', '#14B8A6', '#EF4444', '#F97316'];

  donutChartData = computed<ChartConfiguration<'doughnut'>['data']>(() => {
    const s = this.ordersByStatus();
    return {
      labels: this.statusOrder.map(st => this.t.translate(ORDER_STATUS_KEYS[st])),
      datasets: [{
        data: this.statusOrder.map(st => s[st] ?? 0),
        backgroundColor: this.statusColors,
        borderWidth: 2,
        borderColor: '#fff',
      }],
    };
  });

  donutChartOptions: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '65%',
    plugins: {
      legend: { display: false },
    },
  };

  donutLegend = computed(() => {
    const s = this.ordersByStatus();
    return this.statusOrder
      .map((st, i) => ({
        label: this.t.translate(ORDER_STATUS_KEYS[st]),
        count: s[st] ?? 0,
        color: this.statusColors[i],
      }))
      .filter(item => item.count > 0);
  });

  // Activity helpers
  actividadIcono(accion: string): string {
    const map: Record<string, string> = {
      login: '🔐', logout: '🚪', register: '👤', 'order.created': '📦', 'payment.completed': '💰',
      'payment.failed': '❌', 'stock.sync': '🔄', 'coupon.applied': '🎟️',
    };
    return map[accion] || '📋';
  }

  actividadDescripcion(item: AdminAuditEntry): string {
    const user = item.usuarioId ? ` #${item.usuarioId}` : '';
    const email = item.email ? ` (${item.email})` : '';
    return `${item.accion} — ${item.recurso}${user}${email}`;
  }

  tiempoRelativo(fecha: string): string {
    const diff = Date.now() - new Date(fecha).getTime();
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'ahora';
    if (min < 60) return `hace ${min} min`;
    const hrs = Math.floor(min / 60);
    if (hrs < 24) return `hace ${hrs}h`;
    const dias = Math.floor(hrs / 24);
    return `hace ${dias}d`;
  }

  // Low stock helpers
  alertaFondo(alert: LowStockAlert): string {
    const ratio = alert.stockMinimo > 0 ? alert.stockDisponible / alert.stockMinimo : 0;
    return ratio < 0.5 ? 'bg-red-50' : 'bg-amber-50';
  }

  alertaIcono(alert: LowStockAlert): string {
    const ratio = alert.stockMinimo > 0 ? alert.stockDisponible / alert.stockMinimo : 0;
    return ratio < 0.5 ? '🔴' : '🟡';
  }

  alertaBadge(alert: LowStockAlert): string {
    const ratio = alert.stockMinimo > 0 ? alert.stockDisponible / alert.stockMinimo : 0;
    return ratio < 0.5 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700';
  }

  alertaSeveridad(alert: LowStockAlert): string {
    const ratio = alert.stockMinimo > 0 ? alert.stockDisponible / alert.stockMinimo : 0;
    return ratio < 0.5 ? 'Crítico' : 'Bajo';
  }

  // Lifecycle
  async ngOnInit(): Promise<void> {
    await this.cargarDatos();
  }

  cambiarDias(dias: number): void {
    if (dias === this.diasSeleccionados()) return;
    this.diasSeleccionados.set(dias);
    void this.recargarIngresos();
  }

  private async recargarIngresos(): Promise<void> {
    try {
      const revenue = await this.adminService.obtenerIngresos(this.diasSeleccionados() * 2);
      this.revenueData.set(revenue);
    } catch (e: any) {
      console.warn('[AdminDashboard] revenue falló:', e?.message);
    }
  }

  private async cargarDatos(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [stats, revenue, byStatus, topProducts, lowStock, audit, kpisData, monthlyData, funnelData, topCatsData, clientesData, contabilidadData] = await Promise.allSettled([
        this.adminService.obtenerEstadisticas(),
        this.adminService.obtenerIngresos(this.diasSeleccionados() * 2),
        this.adminService.obtenerOrdenesPorEstado(),
        this.adminService.obtenerTopProductos(10),
        this.adminService.obtenerAlertasStockBajo(),
        this.adminService.obtenerAuditoria(),
        this.adminService.obtenerResumenKpis(),
        this.adminService.obtenerIngresosMensuales(12),
        this.adminService.obtenerEmbudoConversion(30),
        this.adminService.obtenerTopCategorias(10),
        this.adminService.obtenerClientesKpis(),
        this.adminService.obtenerResumenContabilidad(),
      ]);

      if (stats.status === 'fulfilled') this.stats.set(stats.value);
      else console.warn('[AdminDashboard] stats falló:', stats.reason?.message);

      if (revenue.status === 'fulfilled') this.revenueData.set(revenue.value);
      else console.warn('[AdminDashboard] revenue falló:', revenue.reason?.message);

      if (byStatus.status === 'fulfilled') this.ordersByStatus.set(byStatus.value);
      else console.warn('[AdminDashboard] orders-by-status falló:', byStatus.reason?.message);

      if (topProducts.status === 'fulfilled') this.topProductos.set(topProducts.value);
      else console.warn('[AdminDashboard] top-products falló:', topProducts.reason?.message);

      if (lowStock.status === 'fulfilled') this.alertasStock.set(lowStock.value);
      else console.warn('[AdminDashboard] low-stock falló:', lowStock.reason?.message);

      if (audit.status === 'fulfilled') this.actividad.set((audit.value as AdminAuditEntry[]).slice(0, 15));
      else console.warn('[AdminDashboard] audit falló:', audit.reason?.message);

      if (kpisData.status === 'fulfilled') {
        this.resumenKpis.set(kpisData.value);
      } else {
        console.warn('[AdminDashboard] kpis falló:', kpisData.reason?.message);
      }

      if (clientesData.status === 'fulfilled') {
        this.clientesKpis.set(clientesData.value);
      } else {
        console.warn('[AdminDashboard] clientes kpi falló:', clientesData.reason?.message);
      }

      if (monthlyData.status === 'fulfilled') {
        this.monthlyRevenueData.set(monthlyData.value);
      } else {
        console.warn('[AdminDashboard] monthly revenue falló:', monthlyData.reason?.message);
      }

      if (funnelData.status === 'fulfilled') {
        this.funnelData.set(funnelData.value);
      } else {
        console.warn('[AdminDashboard] funnel falló:', funnelData.reason?.message);
      }

      if (topCatsData.status === 'fulfilled') {
        this.topCategorias.set(topCatsData.value);
      } else {
        console.warn('[AdminDashboard] top-categories falló:', topCatsData.reason?.message);
      }

      if (contabilidadData.status === 'fulfilled') {
        this.contabilidad.set(contabilidadData.value);
      } else {
        console.warn('[AdminDashboard] contabilidad falló:', contabilidadData.reason?.message);
      }

    } catch (e: any) {
      this.error.set(e?.message || 'Error al cargar el dashboard');
    } finally {
      this.cargando.set(false);
    }
  }
}
