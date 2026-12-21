import { Component, ChangeDetectionStrategy, inject, signal, computed, OnInit } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { TransPipe, TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';
import {
  AdminAnalisisService,
  AnalisisComparativas,
  AnalisisClientes,
  AnalisisCupones,
  AnalisisPagos,
  AnalisisStock,
  AnalisisInsight,
  AnalisisProveedores,
  AnalisisComprasProveedores,
  SnapshotResumen,
  SeccionAnalisis,
  DesgloseComparado,
} from './admin-analisis.service';

interface TabDefinicion {
  id: SeccionAnalisis;
  labelKey: string;
  icon: string;
}

const TABS: TabDefinicion[] = [
  { id: 'comparativas', labelKey: 'admin.analisis.tab.comparativas', icon: '📊' },
  { id: 'clientes', labelKey: 'admin.analisis.tab.clientes', icon: '👥' },
  { id: 'cupones', labelKey: 'admin.analisis.tab.cupones', icon: '🎟️' },
  { id: 'pagos', labelKey: 'admin.analisis.tab.pagos', icon: '💳' },
  { id: 'stock', labelKey: 'admin.analisis.tab.stock', icon: '📦' },
  { id: 'proveedores', labelKey: 'admin.analisis.tab.proveedores', icon: '🏭' },
];

@Component({
  selector: 'app-admin-analisis',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, BaseChartDirective, TransPipe],
  template: `
    <div class="space-y-6">
      <!-- Cabecera -->
      <div class="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">{{ 'admin.analisis.title' | trans }}</h1>
          <p class="text-gray-500 text-sm">{{ 'admin.analisis.subtitle' | trans }}</p>
        </div>
        <div class="flex gap-1 bg-white border border-gray-200 rounded-lg p-1">
          @for (d of diasDisponibles; track d) {
            <button
              type="button"
              (click)="cambiarDias(d)"
              [disabled]="cargando()"
              class="px-3 py-1 text-xs font-medium rounded-md transition disabled:opacity-50"
              [class]="dias() === d ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'">
              {{ d }} {{ 'admin.analisis.days' | trans }}
            </button>
          }
        </div>
      </div>

      <!-- Insights -->
      @if (insights().length) {
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          @for (ins of insights(); track ins.id) {
            <button
              type="button"
              (click)="irASeccion(ins.enlace)"
              class="text-left rounded-xl border p-4 transition hover:shadow-md"
              [class]="insightFondo(ins.severidad)">
              <div class="flex items-start gap-3">
                <span class="text-xl">{{ insightIcono(ins.severidad) }}</span>
                <div class="min-w-0">
                  <p class="text-sm font-semibold text-gray-800">{{ ins.titulo }}</p>
                  <p class="text-xs text-gray-600 mt-1">{{ ins.detalle }}</p>
                </div>
              </div>
            </button>
          }
        </div>
      }

      <!-- Sub-pestañas -->
      <div class="flex flex-wrap gap-2 border-b border-gray-200">
        @for (t of tabs; track t.id) {
          <button
            type="button"
            (click)="cambiarSeccion(t.id)"
            class="px-4 py-2 text-sm font-medium rounded-t-lg transition border-b-2 -mb-px"
            [class]="seccion() === t.id ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-800'">
            {{ t.icon }} {{ t.labelKey | trans }}
          </button>
        }
      </div>

      @if (error()) {
        <div class="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{{ error() }}</div>
      }

      @if (cargando()) {
        <div class="flex items-center justify-center py-12">
          <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span class="ml-3 text-gray-500 text-sm">{{ 'admin.analisis.loading' | trans }}</span>
        </div>
      } @else {
        @switch (seccion()) {
          <!-- ── Comparativas ─────────────────────────────── -->
          @case ('comparativas') {
            @if (comparativas(); as c) {
              <div class="space-y-6">
                <div class="flex justify-end gap-2">
                  <button (click)="exportarComparativas()" class="px-3 py-1.5 bg-slate-700 text-white rounded-lg text-xs hover:bg-slate-800">
                    {{ 'admin.analisis.export' | trans }} CSV
                  </button>
                </div>

                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                  @for (k of c.kpis; track k.clave) {
                    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                      <p class="text-xs text-gray-500">{{ ('admin.analisis.kpi.' + k.clave) | trans }}</p>
                      <p class="text-2xl font-bold text-gray-800 mt-1">{{ k.actual | number:'1.0-2' }}</p>
                      <div class="flex items-center gap-2 mt-1 text-xs">
                        <span class="font-medium" [class]="variacionClass(k.variacionPct)">
                          {{ variacionTexto(k.variacionPct) }}
                        </span>
                        <span class="text-gray-400">{{ 'admin.analisis.vsPrev' | trans }}</span>
                      </div>
                      @if (k.interanual !== null) {
                        <div class="flex items-center gap-2 mt-0.5 text-xs">
                          <span class="font-medium" [class]="variacionClass(k.variacionYoYPct)">
                            {{ variacionTexto(k.variacionYoYPct) }}
                          </span>
                          <span class="text-gray-400">{{ 'admin.analisis.vsYoY' | trans }}</span>
                        </div>
                      }
                    </div>
                  }
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                    <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.analisis.serieDiaria' | trans }}</h3>
                    <div class="relative" style="height: 280px;">
                      <canvas baseChart [data]="serieDiariaChart()" [options]="lineOptions" [type]="'line'"></canvas>
                    </div>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                    <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.analisis.serieMensual' | trans }}</h3>
                    <div class="relative" style="height: 280px;">
                      <canvas baseChart [data]="serieMensualChart()" [options]="barOptions" [type]="'bar'"></canvas>
                    </div>
                  </div>
                </div>

                @for (bloque of desgloses(c); track bloque.titulo) {
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                    <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ bloque.titulo | trans }}</h3>
                    @if (bloque.filas.length) {
                      <div class="overflow-x-auto">
                        <table class="w-full text-left text-sm">
                          <thead>
                            <tr class="border-b text-gray-500">
                              <th class="py-2 pr-4">{{ bloque.columna | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.actual' | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.previous' | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.variation' | trans }}</th>
                            </tr>
                          </thead>
                          <tbody>
                            @for (f of bloque.filas; track f.clave) {
                              <tr class="border-b border-gray-50">
                                <td class="py-2 pr-4 text-gray-700">{{ f.etiqueta }}</td>
                                <td class="py-2 pr-4 text-right font-medium">{{ f.actual | number:'1.0-2' }}</td>
                                <td class="py-2 pr-4 text-right text-gray-500">{{ f.anterior | number:'1.0-2' }}</td>
                                <td class="py-2 pr-4 text-right font-medium" [class]="variacionClass(f.variacionPct)">
                                  {{ variacionTexto(f.variacionPct) }}
                                </td>
                              </tr>
                            }
                          </tbody>
                        </table>
                      </div>
                    } @else {
                      <p class="text-sm text-gray-500">{{ 'admin.analisis.empty' | trans }}</p>
                    }
                  </div>
                }

                <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                  <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.analisis.margen' | trans }}</h3>
                  @if (c.margenPorCategoria.length) {
                    <div class="overflow-x-auto">
                      <table class="w-full text-left text-sm">
                        <thead>
                          <tr class="border-b text-gray-500">
                            <th class="py-2 pr-4">{{ 'admin.analisis.category' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.revenue' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.cost' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.margin' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.marginPct' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.costCoverage' | trans }}</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (m of c.margenPorCategoria; track m.categoria) {
                            <tr class="border-b border-gray-50">
                              <td class="py-2 pr-4 text-gray-700">{{ m.categoria }}</td>
                              <td class="py-2 pr-4 text-right">{{ m.ingresos | number:'1.0-2' }}</td>
                              <td class="py-2 pr-4 text-right text-gray-500">{{ m.costo | number:'1.0-2' }}</td>
                              <td class="py-2 pr-4 text-right font-medium">{{ m.margen | number:'1.0-2' }}</td>
                              <td class="py-2 pr-4 text-right">
                                @if (m.margenPct === null) { <span class="text-gray-400">{{ 'admin.analisis.noCost' | trans }}</span> }
                                @else { {{ m.margenPct }}% }
                              </td>
                              <td class="py-2 pr-4 text-right text-gray-500">{{ m.coberturaCoste }}%</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  } @else {
                    <p class="text-sm text-gray-500">{{ 'admin.analisis.empty' | trans }}</p>
                  }
                </div>

                <!-- Snapshots -->
                <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                  <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.analisis.snapshots' | trans }}</h3>
                  <div class="flex flex-wrap gap-2 items-center mb-4">
                    <input
                      type="text"
                      [value]="etiquetaSnapshot()"
                      (input)="etiquetaSnapshot.set($any($event.target).value)"
                      [placeholder]="'admin.analisis.snapshotLabel' | trans"
                      class="border rounded px-3 py-1.5 text-sm w-56" />
                    <button
                      (click)="guardarSnapshot()"
                      [disabled]="guardandoSnapshot()"
                      class="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50">
                      {{ guardandoSnapshot() ? ('admin.analisis.saving' | trans) : ('admin.analisis.saveSnapshot' | trans) }}
                    </button>
                  </div>
                  @if (snapshots().length) {
                    <div class="overflow-x-auto">
                      <table class="w-full text-left text-sm">
                        <thead>
                          <tr class="border-b text-gray-500">
                            <th class="py-2 pr-4">{{ 'admin.analisis.snapshotLabel' | trans }}</th>
                            <th class="py-2 pr-4">{{ 'admin.analisis.period' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.revenue' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.orders' | trans }}</th>
                            <th class="py-2 pr-4 text-right"></th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (s of snapshots(); track s.id) {
                            <tr class="border-b border-gray-50">
                              <td class="py-2 pr-4 text-gray-700">{{ s.etiqueta || ('admin.analisis.noLabel' | trans) }}</td>
                              <td class="py-2 pr-4 text-gray-500">{{ s.desde }} → {{ s.hasta }} ({{ s.dias }}d)</td>
                              <td class="py-2 pr-4 text-right font-medium">{{ kpiSnapshot(s, 'ingresos') | number:'1.0-2' }}</td>
                              <td class="py-2 pr-4 text-right">{{ kpiSnapshot(s, 'pedidos') | number:'1.0-0' }}</td>
                              <td class="py-2 pr-4 text-right">
                                <button (click)="eliminarSnapshot(s.id)" class="text-xs text-red-600 hover:underline">
                                  {{ 'admin.analisis.delete' | trans }}
                                </button>
                              </td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  } @else {
                    <p class="text-sm text-gray-500">{{ 'admin.analisis.noSnapshots' | trans }}</p>
                  }
                </div>
              </div>
            }
          }

          <!-- ── Clientes ─────────────────────────────────── -->
          @case ('clientes') {
            @if (clientes(); as cl) {
              <div class="space-y-6">
                <div class="flex justify-end">
                  <button (click)="exportarClientes()" class="px-3 py-1.5 bg-slate-700 text-white rounded-lg text-xs hover:bg-slate-800">
                    {{ 'admin.analisis.export' | trans }} CSV
                  </button>
                </div>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.newCustomers' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ cl.nuevos }}</p>
                    <p class="text-xs text-gray-400 mt-1">{{ 'admin.analisis.prevShort' | trans }}: {{ cl.nuevosPeriodoAnterior }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.returning' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ cl.recurrentes }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.repurchaseRate' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ cl.tasaRecompra }}%</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.daysBetween' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ cl.medianaDiasEntreCompras ?? '—' }}</p>
                  </div>
                </div>

                <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                  <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.analisis.cohorts' | trans }}</h3>
                  @if (cl.cohortes.length) {
                    <div class="overflow-x-auto">
                      <table class="w-full text-left text-sm">
                        <thead>
                          <tr class="border-b text-gray-500">
                            <th class="py-2 pr-4">{{ 'admin.analisis.cohort' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.customers' | trans }}</th>
                            @for (m of mesesCohorte; track m) {
                              <th class="py-2 pr-4 text-right">M{{ m }}</th>
                            }
                          </tr>
                        </thead>
                        <tbody>
                          @for (co of cl.cohortes; track co.cohorte) {
                            <tr class="border-b border-gray-50">
                              <td class="py-2 pr-4 text-gray-700">{{ co.cohorte }}</td>
                              <td class="py-2 pr-4 text-right">{{ co.clientes }}</td>
                              @for (v of co.retencion; track $index) {
                                <td class="py-2 pr-4 text-right" [class.text-gray-300]="v === 0">{{ v }}</td>
                              }
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  } @else {
                    <p class="text-sm text-gray-500">{{ 'admin.analisis.empty' | trans }}</p>
                  }
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                    <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.analisis.topCustomers' | trans }}</h3>
                    @if (cl.topClientes.length) {
                      <div class="overflow-x-auto">
                        <table class="w-full text-left text-sm">
                          <thead>
                            <tr class="border-b text-gray-500">
                              <th class="py-2 pr-4">{{ 'admin.analisis.customer' | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.orders' | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.totalSpent' | trans }}</th>
                            </tr>
                          </thead>
                          <tbody>
                            @for (t of cl.topClientes; track t.userId) {
                              <tr class="border-b border-gray-50">
                                <td class="py-2 pr-4 text-gray-700">{{ t.nombre || t.email || ('#' + t.userId) }}</td>
                                <td class="py-2 pr-4 text-right">{{ t.pedidos }}</td>
                                <td class="py-2 pr-4 text-right font-medium">{{ t.totalGastado | number:'1.0-2' }}</td>
                              </tr>
                            }
                          </tbody>
                        </table>
                      </div>
                    } @else {
                      <p class="text-sm text-gray-500">{{ 'admin.analisis.empty' | trans }}</p>
                    }
                  </div>

                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                    <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.analisis.atRisk' | trans }}</h3>
                    @if (cl.enRiesgo.length) {
                      <div class="overflow-x-auto">
                        <table class="w-full text-left text-sm">
                          <thead>
                            <tr class="border-b text-gray-500">
                              <th class="py-2 pr-4">{{ 'admin.analisis.customer' | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.orders' | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.daysWithout' | trans }}</th>
                            </tr>
                          </thead>
                          <tbody>
                            @for (t of cl.enRiesgo; track t.userId) {
                              <tr class="border-b border-gray-50">
                                <td class="py-2 pr-4 text-gray-700">{{ t.nombre || t.email || ('#' + t.userId) }}</td>
                                <td class="py-2 pr-4 text-right">{{ t.pedidos }}</td>
                                <td class="py-2 pr-4 text-right font-medium text-amber-600">{{ t.diasSinComprar }}</td>
                              </tr>
                            }
                          </tbody>
                        </table>
                      </div>
                    } @else {
                      <p class="text-sm text-gray-500">{{ 'admin.analisis.empty' | trans }}</p>
                    }
                  </div>
                </div>
              </div>
            }
          }

          <!-- ── Cupones ──────────────────────────────────── -->
          @case ('cupones') {
            @if (cupones(); as cu) {
              <div class="space-y-6">
                <div class="flex justify-end">
                  <button (click)="exportarCupones()" class="px-3 py-1.5 bg-slate-700 text-white rounded-lg text-xs hover:bg-slate-800">
                    {{ 'admin.analisis.export' | trans }} CSV
                  </button>
                </div>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.ordersWithCoupon' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ cu.pedidosConCupon }}</p>
                    <p class="text-xs text-gray-400 mt-1">{{ cu.tasaUso }}% {{ 'admin.analisis.ofOrders' | trans }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.totalDiscount' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ cu.descuentoTotal | number:'1.0-2' }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.ticketWithCoupon' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ cu.ticketConCupon | number:'1.0-2' }}</p>
                    <p class="text-xs text-gray-400 mt-1">{{ 'admin.analisis.withoutCoupon' | trans }}: {{ cu.ticketSinCupon | number:'1.0-2' }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.freeShippingOrders' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ cu.pedidosEnvioGratis }}</p>
                  </div>
                </div>

                <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                  <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.analisis.byCoupon' | trans }}</h3>
                  @if (cu.cupones.length) {
                    <div class="overflow-x-auto">
                      <table class="w-full text-left text-sm">
                        <thead>
                          <tr class="border-b text-gray-500">
                            <th class="py-2 pr-4">{{ 'admin.analisis.couponCode' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.uses' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.revenue' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.discount' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.avgDiscount' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.ticket' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.cancellation' | trans }}</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (c of cu.cupones; track c.code) {
                            <tr class="border-b border-gray-50">
                              <td class="py-2 pr-4 font-medium text-gray-800">{{ c.code }}</td>
                              <td class="py-2 pr-4 text-right">{{ c.usos }}</td>
                              <td class="py-2 pr-4 text-right">{{ c.ingresos | number:'1.0-2' }}</td>
                              <td class="py-2 pr-4 text-right">{{ c.descuento | number:'1.0-2' }}</td>
                              <td class="py-2 pr-4 text-right">{{ c.descuentoMedioPct }}%</td>
                              <td class="py-2 pr-4 text-right">{{ c.ticketPromedio | number:'1.0-2' }}</td>
                              <td class="py-2 pr-4 text-right">{{ c.tasaCancelacion }}%</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  } @else {
                    <p class="text-sm text-gray-500">{{ 'admin.analisis.empty' | trans }}</p>
                  }
                </div>
              </div>
            }
          }

          <!-- ── Pagos ────────────────────────────────────── -->
          @case ('pagos') {
            @if (pagos(); as pa) {
              <div class="space-y-6">
                <div class="flex justify-end">
                  <button (click)="exportarPagos()" class="px-3 py-1.5 bg-slate-700 text-white rounded-lg text-xs hover:bg-slate-800">
                    {{ 'admin.analisis.export' | trans }} CSV
                  </button>
                </div>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.successRate' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ pa.tasaExito }}%</p>
                    <p class="text-xs text-gray-400 mt-1">{{ pa.completados }} / {{ pa.completados + pa.fallidos }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.completedAmount' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ pa.montoCompletado | number:'1.0-2' }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.refundedAmount' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ pa.montoReembolsado | number:'1.0-2' }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.avgConfirm' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ pa.tiempoMedioConfirmacionMin ?? '—' }}</p>
                    <p class="text-xs text-gray-400 mt-1">{{ 'admin.analisis.minutes' | trans }}</p>
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.pendingVerification' | trans }}</p>
                    <p class="text-2xl font-bold text-amber-600 mt-1">{{ pa.pendientesVerificacion }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.qrPending' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ pa.qrEstatico.pendientes }}</p>
                    <p class="text-xs text-gray-400 mt-1">{{ pa.qrEstatico.montoPendiente | number:'1.0-2' }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.qrAssigned' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ pa.qrEstatico.asignados }}</p>
                  </div>
                </div>

                <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                  <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.analisis.byMethod' | trans }}</h3>
                  @if (pa.porMetodo.length) {
                    <div class="overflow-x-auto">
                      <table class="w-full text-left text-sm">
                        <thead>
                          <tr class="border-b text-gray-500">
                            <th class="py-2 pr-4">{{ 'admin.analisis.method' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.payments' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.completed' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.failed' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.pending' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.successRate' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.completedAmount' | trans }}</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (m of pa.porMetodo; track m.metodo) {
                            <tr class="border-b border-gray-50">
                              <td class="py-2 pr-4 text-gray-700">{{ m.metodo }}</td>
                              <td class="py-2 pr-4 text-right">{{ m.pagos }}</td>
                              <td class="py-2 pr-4 text-right text-emerald-600">{{ m.completados }}</td>
                              <td class="py-2 pr-4 text-right text-red-600">{{ m.fallidos }}</td>
                              <td class="py-2 pr-4 text-right text-amber-600">{{ m.pendientes }}</td>
                              <td class="py-2 pr-4 text-right font-medium">{{ m.tasaExito }}%</td>
                              <td class="py-2 pr-4 text-right">{{ m.montoCompletado | number:'1.0-2' }}</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  } @else {
                    <p class="text-sm text-gray-500">{{ 'admin.analisis.empty' | trans }}</p>
                  }
                </div>
              </div>
            }
          }

          <!-- ── Stock ────────────────────────────────────── -->
          @case ('stock') {
            @if (stock(); as st) {
              <div class="space-y-6">
                <div class="flex justify-end">
                  <button (click)="exportarStock()" class="px-3 py-1.5 bg-slate-700 text-white rounded-lg text-xs hover:bg-slate-800">
                    {{ 'admin.analisis.export' | trans }} CSV
                  </button>
                </div>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.unitsAvailable' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ st.unidadesDisponibles }}</p>
                    <p class="text-xs text-gray-400 mt-1">{{ st.stockBajo }} {{ 'admin.analisis.low' | trans }} · {{ st.agotados }} {{ 'admin.analisis.out' | trans }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.inventoryValue' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ st.valorPrecio | number:'1.0-2' }}</p>
                    <p class="text-xs text-gray-400 mt-1">{{ 'admin.analisis.atCost' | trans }}: {{ st.valorCosto | number:'1.0-2' }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.coverage' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ st.coberturaDiasGlobal ?? '—' }}</p>
                    <p class="text-xs text-gray-400 mt-1">{{ 'admin.analisis.days' | trans }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.noSales' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ st.sinVentas30d }}</p>
                    <p class="text-xs text-gray-400 mt-1">60d: {{ st.sinVentas60d }} · 90d: {{ st.sinVentas90d }}</p>
                  </div>
                </div>

                <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                  <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.analisis.rotation' | trans }}</h3>
                  @if (st.rotacionPorCategoria.length) {
                    <div class="overflow-x-auto">
                      <table class="w-full text-left text-sm">
                        <thead>
                          <tr class="border-b text-gray-500">
                            <th class="py-2 pr-4">{{ 'admin.analisis.category' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.sold' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.stock' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.rotation' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.coverage' | trans }}</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (r of st.rotacionPorCategoria; track r.categoria) {
                            <tr class="border-b border-gray-50">
                              <td class="py-2 pr-4 text-gray-700">{{ r.categoria }}</td>
                              <td class="py-2 pr-4 text-right">{{ r.unidadesVendidas }}</td>
                              <td class="py-2 pr-4 text-right">{{ r.stock }}</td>
                              <td class="py-2 pr-4 text-right font-medium">{{ r.rotacion ?? '—' }}</td>
                              <td class="py-2 pr-4 text-right text-gray-500">{{ r.coberturaDias ?? '—' }}</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  } @else {
                    <p class="text-sm text-gray-500">{{ 'admin.analisis.empty' | trans }}</p>
                  }
                </div>

                <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                  <h3 class="text-lg font-semibold text-gray-800 mb-4">{{ 'admin.analisis.productRotation' | trans }}</h3>
                  <div class="overflow-x-auto">
                    <table class="w-full text-left text-sm">
                      <thead>
                        <tr class="border-b text-gray-500">
                          <th class="py-2 pr-4">{{ 'admin.analisis.product' | trans }}</th>
                          <th class="py-2 pr-4 text-right">{{ 'admin.analisis.available' | trans }}</th>
                          <th class="py-2 pr-4 text-right">{{ 'admin.analisis.sold30' | trans }}</th>
                          <th class="py-2 pr-4 text-right">{{ 'admin.analisis.coverage' | trans }}</th>
                          <th class="py-2 pr-4 text-right">{{ 'admin.analisis.marginPct' | trans }}</th>
                          <th class="py-2 pr-4 text-right">{{ 'admin.analisis.status' | trans }}</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (p of st.productos; track p.productId) {
                          <tr class="border-b border-gray-50">
                            <td class="py-2 pr-4 text-gray-700">{{ p.nombre }}</td>
                            <td class="py-2 pr-4 text-right">{{ p.stockDisponible }}</td>
                            <td class="py-2 pr-4 text-right">{{ p.vendidos30d }}</td>
                            <td class="py-2 pr-4 text-right text-gray-500">{{ p.coberturaDias ?? '—' }}</td>
                            <td class="py-2 pr-4 text-right">
                              @if (p.sinCoste) { <span class="text-gray-400">{{ 'admin.analisis.noCost' | trans }}</span> }
                              @else { {{ p.margenPct }}% }
                            </td>
                            <td class="py-2 pr-4 text-right">
                              <span class="text-xs font-semibold px-2 py-0.5 rounded-full" [class]="estadoStockBadge(p.estado)">
                                {{ ('admin.analisis.stockState.' + p.estado) | trans }}
                              </span>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            }
          }

          <!-- ── Proveedores ──────────────────────────────── -->
          @case ('proveedores') {
            @if (proveedores(); as pv) {
              <div class="space-y-6">
                <div class="flex justify-end">
                  <button (click)="exportarProveedores()" class="px-3 py-1.5 bg-slate-700 text-white rounded-lg text-xs hover:bg-slate-800">
                    {{ 'admin.analisis.export' | trans }} CSV
                  </button>
                </div>

                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.suppliersWithSales' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ pv.totales.proveedores }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.revenue' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ pv.totales.ingresos | number:'1.0-2' }}</p>
                    <p class="text-xs text-gray-400 mt-1">{{ 'admin.analisis.cost' | trans }}: {{ pv.totales.costo | number:'1.0-2' }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.margin' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ pv.totales.margen | number:'1.0-2' }}</p>
                  </div>
                  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <p class="text-xs text-gray-500">{{ 'admin.analisis.revenueWithoutSupplier' | trans }}</p>
                    <p class="text-2xl font-bold text-gray-800 mt-1">{{ pv.totales.ingresosSinProveedor | number:'1.0-2' }}</p>
                    <p class="text-xs text-gray-400 mt-1">{{ pv.totales.unidadesSinProveedor }} {{ 'admin.analisis.units' | trans }}</p>
                  </div>
                </div>

                <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                  <h3 class="text-lg font-semibold text-gray-800 mb-1">{{ 'admin.analisis.bySupplier' | trans }}</h3>
                  <p class="text-xs text-gray-500 mb-4">{{ 'admin.analisis.supplierHint' | trans }}</p>
                  @if (pv.proveedores.length) {
                    <div class="overflow-x-auto">
                      <table class="w-full text-left text-sm">
                        <thead>
                          <tr class="border-b text-gray-500">
                            <th class="py-2 pr-4">{{ 'admin.analisis.supplier' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.products' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.orders' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.units' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.revenue' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.cost' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.marginPct' | trans }}</th>
                            <th class="py-2 pr-4 text-right">{{ 'admin.analisis.costCoverage' | trans }}</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (p of pv.proveedores; track p.proveedor) {
                            <tr class="border-b border-gray-50">
                              <td class="py-2 pr-4 text-gray-700">
                                {{ p.proveedor === sinProveedor ? ('admin.analisis.noSupplier' | trans) : p.proveedor }}
                              </td>
                              <td class="py-2 pr-4 text-right">{{ p.productos }}</td>
                              <td class="py-2 pr-4 text-right">{{ p.pedidos }}</td>
                              <td class="py-2 pr-4 text-right">{{ p.unidades }}</td>
                              <td class="py-2 pr-4 text-right font-medium">{{ p.ingresos | number:'1.0-2' }}</td>
                              <td class="py-2 pr-4 text-right">{{ p.costo | number:'1.0-2' }}</td>
                              <td class="py-2 pr-4 text-right">
                                @if (p.margenPct === null) { <span class="text-gray-400">{{ 'admin.analisis.noCost' | trans }}</span> }
                                @else { {{ p.margenPct }}% }
                              </td>
                              <td class="py-2 pr-4 text-right text-gray-500">{{ p.coberturaCoste }}%</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  } @else {
                    <p class="text-sm text-gray-500">{{ 'admin.analisis.empty' | trans }}</p>
                  }
                </div>

                <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                  <div class="flex items-start justify-between gap-3 mb-1">
                    <div>
                      <h3 class="text-lg font-semibold text-gray-800">{{ 'admin.analisis.purchasesTitle' | trans }}</h3>
                      <p class="text-xs text-gray-500">{{ 'admin.analisis.purchasesHint' | trans }}</p>
                    </div>
                    @if (comprasProveedores()?.compras?.length) {
                      <button (click)="exportarComprasProveedores()" class="px-3 py-1.5 bg-slate-700 text-white rounded-lg text-xs hover:bg-slate-800">
                        {{ 'admin.analisis.export' | trans }} CSV
                      </button>
                    }
                  </div>

                  @if (comprasProveedores(); as cp) {
                    @if (cp.totales.monedas.length) {
                      <div class="grid grid-cols-2 md:grid-cols-4 gap-3 my-4">
                        @for (m of cp.totales.monedas; track m.moneda) {
                          <div class="rounded-lg bg-gray-50 p-3">
                            <p class="text-xs text-gray-500">{{ 'admin.analisis.purchased' | trans }} ({{ m.moneda }})</p>
                            <p class="text-xl font-bold text-gray-800 mt-1">{{ m.total | number:'1.0-2' }}</p>
                          </div>
                        }
                        <div class="rounded-lg bg-gray-50 p-3">
                          <p class="text-xs text-gray-500">{{ 'admin.analisis.lines' | trans }}</p>
                          <p class="text-xl font-bold text-gray-800 mt-1">{{ cp.totales.lineas }}</p>
                        </div>
                      </div>
                    }
                    @if (cp.compras.length) {
                      <div class="overflow-x-auto">
                        <table class="w-full text-left text-sm">
                          <thead>
                            <tr class="border-b text-gray-500">
                              <th class="py-2 pr-4">{{ 'admin.analisis.supplier' | trans }}</th>
                              <th class="py-2 pr-4">{{ 'admin.analisis.currency' | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.lines' | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.unitsBought' | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.purchased' | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.sellThrough' | trans }}</th>
                              <th class="py-2 pr-4 text-right">{{ 'admin.analisis.lastPurchase' | trans }}</th>
                            </tr>
                          </thead>
                          <tbody>
                            @for (c of cp.compras; track c.proveedor + c.moneda) {
                              <tr class="border-b border-gray-50">
                                <td class="py-2 pr-4 text-gray-700">{{ c.proveedor === sinProveedor ? ('admin.analisis.noSupplier' | trans) : c.proveedor }}</td>
                                <td class="py-2 pr-4 text-gray-500">{{ c.moneda }}</td>
                                <td class="py-2 pr-4 text-right">{{ c.lineas }}</td>
                                <td class="py-2 pr-4 text-right">{{ c.unidadesCompradas }}</td>
                                <td class="py-2 pr-4 text-right font-medium">{{ c.compras | number:'1.0-2' }}</td>
                                <td class="py-2 pr-4 text-right">{{ c.coberturaVenta !== null ? c.coberturaVenta + '%' : '—' }}</td>
                                <td class="py-2 pr-4 text-right text-gray-500">{{ c.ultimaCompra ? c.ultimaCompra.slice(0, 10) : '—' }}</td>
                              </tr>
                            }
                          </tbody>
                        </table>
                      </div>
                    } @else {
                      <p class="text-sm text-gray-500">{{ 'admin.analisis.noPurchases' | trans }}</p>
                    }
                  }
                </div>
              </div>
            }
          }
        }
      }
    </div>
  `,
})
export class AdminAnalisisComponent implements OnInit {
  private readonly analisis = inject(AdminAnalisisService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  readonly tabs = TABS;
  readonly diasDisponibles = [7, 30, 90];
  readonly mesesCohorte = [0, 1, 2, 3, 4, 5];

  seccion = signal<SeccionAnalisis>('comparativas');
  dias = signal(30);
  cargando = signal(false);
  error = signal('');

  insights = signal<AnalisisInsight[]>([]);
  comparativas = signal<AnalisisComparativas | null>(null);
  clientes = signal<AnalisisClientes | null>(null);
  cupones = signal<AnalisisCupones | null>(null);
  pagos = signal<AnalisisPagos | null>(null);
  stock = signal<AnalisisStock | null>(null);
  proveedores = signal<AnalisisProveedores | null>(null);
  comprasProveedores = signal<AnalisisComprasProveedores | null>(null);

  /** La API etiqueta así las ventas de productos sin proveedor sincronizado. */
  readonly sinProveedor = 'Sin proveedor';

  snapshots = signal<SnapshotResumen[]>([]);
  etiquetaSnapshot = signal('');
  guardandoSnapshot = signal(false);

  private readonly cargadas = new Set<SeccionAnalisis>();

  ngOnInit(): void {
    void this.cargarSeccion('comparativas', true);
  }

  // ── Navegación ────────────────────────────────────────────────

  cambiarSeccion(seccion: SeccionAnalisis): void {
    if (this.seccion() === seccion) return;
    this.seccion.set(seccion);
    if (!this.cargadas.has(seccion)) {
      void this.cargarSeccion(seccion);
    }
  }

  irASeccion(enlace: string): void {
    const destino = TABS.find((t) => t.id === enlace);
    if (destino) this.cambiarSeccion(destino.id);
  }

  cambiarDias(dias: number): void {
    if (this.dias() === dias) return;
    this.dias.set(dias);
    this.cargadas.clear();
    void this.cargarSeccion(this.seccion(), true);
  }

  // ── Carga de datos ────────────────────────────────────────────

  private async cargarSeccion(seccion: SeccionAnalisis, conInsights = false): Promise<void> {
    this.cargando.set(true);
    this.error.set('');
    const dias = this.dias();
    try {
      const tareas: Promise<unknown>[] = [this.cargarDatosSeccion(seccion, dias)];
      if (conInsights) tareas.push(this.cargarInsights(dias));
      const resultados = await Promise.allSettled(tareas);
      const fallo = resultados.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
      if (fallo) {
        this.error.set(fallo.reason?.error?.message || fallo.reason?.message || 'Error al cargar el análisis');
      } else {
        this.cargadas.add(seccion);
      }
    } finally {
      this.cargando.set(false);
    }
  }

  private cargarDatosSeccion(seccion: SeccionAnalisis, dias: number): Promise<unknown> {
    switch (seccion) {
      case 'comparativas':
        return this.analisis.obtenerComparativas(dias).then((d) => {
          this.comparativas.set(d);
          return this.cargarSnapshots();
        });
      case 'clientes':
        return this.analisis.obtenerClientes(dias).then((d) => this.clientes.set(d));
      case 'cupones':
        return this.analisis.obtenerCupones(dias).then((d) => this.cupones.set(d));
      case 'pagos':
        return this.analisis.obtenerPagos(dias).then((d) => this.pagos.set(d));
      case 'stock':
        return this.analisis.obtenerStock(dias).then((d) => this.stock.set(d));
      case 'proveedores':
        return Promise.all([
          this.analisis.obtenerProveedores(dias).then((d) => this.proveedores.set(d)),
          this.analisis.obtenerComprasProveedores(dias).then((d) => this.comprasProveedores.set(d)),
        ]);
    }
  }

  private async cargarInsights(dias: number): Promise<void> {
    this.insights.set(await this.analisis.obtenerInsights(dias));
  }

  private async cargarSnapshots(): Promise<void> {
    try {
      this.snapshots.set(await this.analisis.listarSnapshots());
    } catch {
      // El listado de snapshots no debe romper la carga de comparativas.
    }
  }

  // ── Snapshots ─────────────────────────────────────────────────

  async guardarSnapshot(): Promise<void> {
    this.guardandoSnapshot.set(true);
    try {
      await this.analisis.crearSnapshot(this.etiquetaSnapshot().trim() || undefined, this.dias());
      this.etiquetaSnapshot.set('');
      await this.cargarSnapshots();
      this.toastr.exito(this.t.translate('admin.analisis.snapshotSaved'));
    } catch (e: any) {
      this.toastr.error(e?.error?.message || e?.message || this.t.translate('admin.analisis.snapshotError'));
    } finally {
      this.guardandoSnapshot.set(false);
    }
  }

  async eliminarSnapshot(id: number): Promise<void> {
    try {
      await this.analisis.eliminarSnapshot(id);
      await this.cargarSnapshots();
    } catch (e: any) {
      this.toastr.error(e?.error?.message || e?.message || this.t.translate('admin.analisis.snapshotError'));
    }
  }

  kpiSnapshot(snapshot: SnapshotResumen, clave: string): number {
    const kpis = (snapshot.kpis as { kpis?: Array<{ clave: string; actual: number }> } | null)?.kpis ?? [];
    return kpis.find((k) => k.clave === clave)?.actual ?? 0;
  }

  // ── Gráficos ──────────────────────────────────────────────────

  serieDiariaChart = computed<ChartConfiguration<'line'>['data']>(() => {
    const filas = this.comparativas()?.serieDiaria ?? [];
    return {
      labels: filas.map((f) => f.etiqueta.slice(5)),
      datasets: [
        {
          label: this.t.translate('admin.analisis.actual'),
          data: filas.map((f) => f.actual),
          borderColor: 'rgb(16, 185, 129)',
          backgroundColor: 'rgba(16, 185, 129, 0.15)',
          tension: 0.3,
          fill: true,
        },
        {
          label: this.t.translate('admin.analisis.previous'),
          data: filas.map((f) => f.anterior),
          borderColor: 'rgb(148, 163, 184)',
          backgroundColor: 'rgba(148, 163, 184, 0.15)',
          tension: 0.3,
          borderDash: [5, 5],
          fill: true,
        },
      ],
    };
  });

  serieMensualChart = computed<ChartConfiguration<'bar'>['data']>(() => {
    const filas = this.comparativas()?.serieMensual ?? [];
    return {
      labels: filas.map((f) => f.mes),
      datasets: [
        {
          label: this.t.translate('admin.analisis.actual'),
          data: filas.map((f) => f.actual),
          backgroundColor: 'rgba(59, 130, 246, 0.6)',
          borderRadius: 4,
        },
        {
          label: this.t.translate('admin.analisis.prevYear'),
          data: filas.map((f) => f.interanual),
          backgroundColor: 'rgba(148, 163, 184, 0.6)',
          borderRadius: 4,
        },
      ],
    };
  });

  readonly lineOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { position: 'top', labels: { usePointStyle: true } } },
    scales: { y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.04)' } }, x: { grid: { display: false } } },
  };

  readonly barOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'top', labels: { usePointStyle: true } } },
    scales: { y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.04)' } }, x: { grid: { display: false } } },
  };

  desgloses(c: AnalisisComparativas): Array<{ titulo: string; columna: string; filas: DesgloseComparado[] }> {
    return [
      { titulo: 'admin.analisis.byLocality', columna: 'admin.analisis.locality', filas: c.porLocalidad },
      { titulo: 'admin.analisis.byPaymentMethod', columna: 'admin.analisis.method', filas: c.porMetodoPago },
      { titulo: 'admin.analisis.byCategory', columna: 'admin.analisis.category', filas: c.porCategoria },
      { titulo: 'admin.analisis.byProduct', columna: 'admin.analisis.product', filas: c.porProducto },
    ];
  }

  // ── Exportación CSV ───────────────────────────────────────────

  exportarComparativas(): void {
    const c = this.comparativas();
    if (!c) return;
    const filas = c.kpis.map((k) => [k.clave, k.actual, k.anterior, k.interanual ?? '', k.variacionPct ?? '', k.variacionYoYPct ?? '']);
    this.descargarCsv(['indicador', 'actual', 'anterior', 'interanual', 'variacion_pct', 'variacion_yoy_pct'], filas, 'analisis-comparativas');
  }

  exportarClientes(): void {
    const cl = this.clientes();
    if (!cl) return;
    const filas = cl.topClientes.map((t) => [t.userId, t.nombre ?? '', t.email ?? '', t.pedidos, t.totalGastado, t.ticketPromedio, t.ultimaCompra]);
    this.descargarCsv(['user_id', 'nombre', 'email', 'pedidos', 'total_gastado', 'ticket_promedio', 'ultima_compra'], filas, 'analisis-clientes');
  }

  exportarCupones(): void {
    const cu = this.cupones();
    if (!cu) return;
    const filas = cu.cupones.map((c) => [c.code, c.usos, c.ingresos, c.descuento, c.descuentoMedioPct, c.ticketPromedio, c.tasaCancelacion]);
    this.descargarCsv(['codigo', 'usos', 'ingresos', 'descuento', 'descuento_pct', 'ticket_promedio', 'tasa_cancelacion'], filas, 'analisis-cupones');
  }

  exportarPagos(): void {
    const pa = this.pagos();
    if (!pa) return;
    const filas = pa.porMetodo.map((m) => [m.metodo, m.pagos, m.completados, m.fallidos, m.pendientes, m.reembolsados, m.tasaExito, m.montoCompletado, m.montoReembolsado]);
    this.descargarCsv(['metodo', 'pagos', 'completados', 'fallidos', 'pendientes', 'reembolsados', 'tasa_exito', 'monto_completado', 'monto_reembolsado'], filas, 'analisis-pagos');
  }

  exportarStock(): void {
    const st = this.stock();
    if (!st) return;
    const filas = st.productos.map((p) => [p.productId, p.nombre, p.categoria ?? '', p.stockDisponible, p.vendidos30d, p.coberturaDias ?? '', p.margenPct ?? '', p.estado]);
    this.descargarCsv(['product_id', 'nombre', 'categoria', 'disponible', 'vendidos_30d', 'cobertura_dias', 'margen_pct', 'estado'], filas, 'analisis-stock');
  }

  exportarProveedores(): void {
    const pv = this.proveedores();
    if (!pv) return;
    const filas = pv.proveedores.map((p) => [p.proveedor, p.productos, p.pedidos, p.unidades, p.ingresos, p.costo, p.margen, p.margenPct ?? '', p.coberturaCoste]);
    this.descargarCsv(['proveedor', 'productos', 'pedidos', 'unidades', 'ingresos', 'costo', 'margen', 'margen_pct', 'cobertura_coste'], filas, 'analisis-proveedores');
  }

  exportarComprasProveedores(): void {
    const cp = this.comprasProveedores();
    if (!cp) return;
    const filas = cp.compras.map((c) => [
      c.proveedor,
      c.moneda,
      c.lineas,
      c.unidadesCompradas,
      c.compras,
      c.unidadesVendidas,
      c.coberturaVenta ?? '',
      c.ultimaCompra ?? '',
    ]);
    this.descargarCsv(
      ['proveedor', 'moneda', 'lineas', 'unidades_compradas', 'comprado', 'unidades_vendidas', 'vendido_comprado_pct', 'ultima_compra'],
      filas,
      'analisis-compras-proveedores',
    );
  }

  private descargarCsv(encabezados: string[], filas: Array<Array<string | number>>, prefijo: string): void {
    const escapar = (valor: string | number): string => {
      const texto = String(valor ?? '');
      return /[",\n;]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
    };
    const contenido = [encabezados, ...filas].map((fila) => fila.map(escapar).join(',')).join('\n');
    const blob = new Blob([`\ufeff${contenido}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `${prefijo}-${new Date().toISOString().slice(0, 10)}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  // ── Utilidades de presentación ────────────────────────────────

  variacionTexto(v: number | null): string {
    if (v === null) return '—';
    return `${v > 0 ? '+' : ''}${v}%`;
  }

  variacionClass(v: number | null): string {
    if (v === null) return 'text-gray-400';
    if (v > 1) return 'text-emerald-600';
    if (v < -1) return 'text-red-600';
    return 'text-gray-400';
  }

  insightFondo(severidad: AnalisisInsight['severidad']): string {
    switch (severidad) {
      case 'critical':
        return 'bg-red-50 border-red-200';
      case 'warning':
        return 'bg-amber-50 border-amber-200';
      default:
        return 'bg-blue-50 border-blue-200';
    }
  }

  insightIcono(severidad: AnalisisInsight['severidad']): string {
    switch (severidad) {
      case 'critical':
        return '🔴';
      case 'warning':
        return '🟡';
      default:
        return '🔵';
    }
  }

  estadoStockBadge(estado: string): string {
    switch (estado) {
      case 'agotado':
        return 'bg-red-100 text-red-700';
      case 'bajo':
        return 'bg-amber-100 text-amber-700';
      default:
        return 'bg-emerald-100 text-emerald-700';
    }
  }
}
