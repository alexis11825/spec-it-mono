import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { QrCodeComponent } from '../../shared/components/qr-code/qr-code.component';
import { ToastrService } from '../../core/services/toastr.service';
import {
  AdminOrder,
  AdminService,
  PagoQRStatico,
  QRStaticoConfig,
} from './admin.service';

/**
 * Panel del QR estático del comercio.
 *
 * Muestra el QR que se imprime en el local y la bandeja de pagos recibidos que
 * no se pudieron asociar automáticamente a una orden (monto distinto o varios
 * candidatos). El administrador los asigna a la orden correcta o los ignora.
 */
@Component({
  selector: 'app-admin-qr-estatico',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, QrCodeComponent, DecimalPipe, DatePipe],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="text-xl font-bold text-gray-800">QR estático de EnZona</h2>
          <p class="text-sm text-gray-500 mt-1 max-w-3xl">
            QR reutilizable del comercio. El cliente lo escanea en la app EnZona e introduce el monto.
            Los pagos que no se asocien solos a una orden aparecen abajo para asignarlos manualmente.
          </p>
        </div>
        <button
          type="button"
          (click)="cargarTodo()"
          [disabled]="cargando()"
          class="px-4 py-2 bg-gray-800 text-white rounded-lg text-sm hover:bg-gray-900 disabled:opacity-50">
          {{ cargando() ? 'Actualizando…' : 'Actualizar' }}
        </button>
      </div>

      <!-- QR del comercio -->
      <div class="bg-white rounded-lg shadow p-4">
        <h3 class="text-lg font-bold text-gray-800 mb-3">QR para imprimir en el local</h3>
        @if (config(); as qr) {
          <div class="flex flex-col sm:flex-row items-center gap-6">
            <div class="flex justify-center">
              @if (qr.qrImageUrl) {
                <img [src]="qr.qrImageUrl" alt="QR estático EnZona" class="w-56 h-56 object-contain border rounded-lg bg-white p-2" />
              } @else if (qr.qrCodeData) {
                <app-qr-code [data]="qr.qrCodeData" [size]="224"></app-qr-code>
              } @else {
                <p class="text-sm text-gray-500">EnZona no devolvió el código del QR.</p>
              }
            </div>
            <div class="text-sm text-gray-600 space-y-1 break-all">
              <p><span class="font-medium text-gray-800">Código del comercio:</span> {{ qr.vendorIdentityCode ?? '—' }}</p>
              <p class="text-xs text-gray-400">
                Este QR no cambia por venta: el cliente escribe el monto en su app EnZona.
              </p>
            </div>
          </div>
        } @else if (!cargando()) {
          <p class="text-sm text-red-600">{{ configError() || 'No se pudo cargar el QR del comercio.' }}</p>
        }
      </div>

      <!-- Bandeja de pendientes -->
      <div class="bg-white rounded-lg shadow p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-lg font-bold text-gray-800">Pagos sin asignar ({{ pendientes().length }})</h3>
          <label class="flex items-center gap-2 text-xs text-gray-600">
            <input type="checkbox" [checked]="forzarMonto()" (change)="forzarMonto.set($any($event.target).checked)" />
            Forzar asignación aunque el monto no coincida
          </label>
        </div>

        @if (pendientes().length === 0) {
          <p class="text-sm text-gray-500">No hay pagos pendientes de conciliar.</p>
        } @else {
          <div class="overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead class="bg-gray-100">
                <tr>
                  <th class="px-3 py-2 text-left text-gray-600">#</th>
                  <th class="px-3 py-2 text-left text-gray-600">Transacción</th>
                  <th class="px-3 py-2 text-right text-gray-600">Monto</th>
                  <th class="px-3 py-2 text-left text-gray-600">Recibido</th>
                  <th class="px-3 py-2 text-left text-gray-600">Asignar a orden</th>
                </tr>
              </thead>
              <tbody>
                @for (pago of pendientes(); track pago.id) {
                  <tr class="border-b hover:bg-gray-50 align-top">
                    <td class="px-3 py-2 text-gray-500">{{ pago.id }}</td>
                    <td class="px-3 py-2 font-mono text-[11px] break-all">{{ pago.enzonaTransactionId }}</td>
                    <td class="px-3 py-2 text-right font-medium">
                      {{ pago.amount !== null ? (pago.amount | number:'1.2-2') : '—' }} {{ pago.currency }}
                    </td>
                    <td class="px-3 py-2 text-gray-500 whitespace-nowrap">{{ pago.receivedAt | date:'short' }}</td>
                    <td class="px-3 py-2">
                      <div class="flex items-center gap-2">
                        <input
                          type="number"
                          min="1"
                          placeholder="ID de orden"
                          class="border rounded px-2 py-1 text-sm w-32"
                          [value]="ordenes()[pago.id]"
                          (input)="setOrden(pago.id, $any($event.target).value)" />
                        <button
                          type="button"
                          (click)="asignar(pago)"
                          [disabled]="procesando() === pago.id"
                          class="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700 disabled:opacity-50">
                          Asignar
                        </button>
                        <button
                          type="button"
                          (click)="ignorar(pago)"
                          [disabled]="procesando() === pago.id"
                          class="px-3 py-1 bg-gray-200 text-gray-700 rounded text-xs hover:bg-gray-300 disabled:opacity-50">
                          Ignorar
                        </button>
                      </div>
                      @if (pago.vendorIdentityCode || pago.merchantOpId) {
                        <p class="text-[11px] text-gray-400 mt-1 break-all">
                          {{ pago.vendorIdentityCode ?? pago.merchantOpId }}
                        </p>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      <!-- Historial reciente -->
      <div class="bg-white rounded-lg shadow p-4 space-y-3">
        <h3 class="text-lg font-bold text-gray-800">Últimos pagos del QR estático</h3>
        @if (recientes().length === 0) {
          <p class="text-sm text-gray-500">Sin registros.</p>
        } @else {
          <div class="overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead class="bg-gray-100">
                <tr>
                  <th class="px-3 py-2 text-left text-gray-600">#</th>
                  <th class="px-3 py-2 text-left text-gray-600">Transacción</th>
                  <th class="px-3 py-2 text-right text-gray-600">Monto</th>
                  <th class="px-3 py-2 text-left text-gray-600">Estado</th>
                  <th class="px-3 py-2 text-left text-gray-600">Orden</th>
                  <th class="px-3 py-2 text-left text-gray-600">Recibido</th>
                </tr>
              </thead>
              <tbody>
                @for (pago of recientes(); track pago.id) {
                  <tr class="border-b hover:bg-gray-50">
                    <td class="px-3 py-2 text-gray-500">{{ pago.id }}</td>
                    <td class="px-3 py-2 font-mono text-[11px] break-all">{{ pago.enzonaTransactionId }}</td>
                    <td class="px-3 py-2 text-right">{{ pago.amount !== null ? (pago.amount | number:'1.2-2') : '—' }} {{ pago.currency }}</td>
                    <td class="px-3 py-2">
                      <span class="rounded px-1.5 py-0.5 text-[11px] font-semibold"
                        [class.bg-amber-100]="pago.status === 'unassigned'"
                        [class.text-amber-700]="pago.status === 'unassigned'"
                        [class.bg-green-100]="pago.status === 'assigned'"
                        [class.text-green-700]="pago.status === 'assigned'"
                        [class.bg-gray-100]="pago.status === 'ignored'"
                        [class.text-gray-600]="pago.status === 'ignored'">
                        {{ pago.status === 'unassigned' ? 'Sin asignar' : (pago.status === 'assigned' ? 'Asignado' : 'Ignorado') }}
                      </span>
                    </td>
                    <td class="px-3 py-2 text-gray-700">{{ pago.orderId ?? '—' }}</td>
                    <td class="px-3 py-2 text-gray-500 whitespace-nowrap">{{ pago.receivedAt | date:'short' }}</td>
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
export class AdminQRStaticoComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly toastr = inject(ToastrService);

  readonly config = signal<QRStaticoConfig | null>(null);
  readonly configError = signal<string | null>(null);
  readonly pendientes = signal<PagoQRStatico[]>([]);
  readonly recientes = signal<PagoQRStatico[]>([]);
  readonly cargando = signal(false);
  readonly procesando = signal<number | null>(null);
  readonly forzarMonto = signal(false);
  readonly ordenes = signal<Record<number, string>>({});

  ngOnInit(): void {
    void this.cargarTodo();
  }

  setOrden(pagoId: number, valor: string): void {
    this.ordenes.set({ ...this.ordenes(), [pagoId]: valor });
  }

  async cargarTodo(): Promise<void> {
    this.cargando.set(true);
    this.configError.set(null);
    try {
      const [config, pendientes, recientes] = await Promise.all([
        this.adminService.obtenerConfigQRStatico().catch((e: any) => {
          this.configError.set(e?.message || 'No se pudo obtener el QR del comercio');
          return null;
        }),
        this.adminService.obtenerPendientesQRStatico(),
        this.adminService.obtenerRecientesQRStatico(),
      ]);
      this.config.set(config);
      this.pendientes.set(pendientes);
      this.recientes.set(recientes);
    } catch (e: any) {
      this.toastr.error(e?.message || 'No se pudo cargar el panel del QR estático');
    } finally {
      this.cargando.set(false);
    }
  }

  async asignar(pago: PagoQRStatico): Promise<void> {
    const orderId = Number(this.ordenes()[pago.id]);
    if (!Number.isFinite(orderId) || orderId <= 0) {
      this.toastr.error('Escribe el ID de la orden a la que pertenece el pago');
      return;
    }

    this.procesando.set(pago.id);
    try {
      await this.adminService.asignarPagoQRStatico(pago.id, orderId, this.forzarMonto());
      this.toastr.exito(`Pago asignado a la orden ${orderId}`);
      this.setOrden(pago.id, '');
      await this.cargarTodo();
    } catch (e: any) {
      this.toastr.error(e?.error?.message || e?.message || 'No se pudo asignar el pago');
    } finally {
      this.procesando.set(null);
    }
  }

  async ignorar(pago: PagoQRStatico): Promise<void> {
    const motivo = typeof window !== 'undefined'
      ? window.prompt('Motivo para ignorar este pago:', 'Pago no reconocido por el comercio') ?? ''
      : '';
    if (!motivo.trim()) return;

    this.procesando.set(pago.id);
    try {
      await this.adminService.ignorarPagoQRStatico(pago.id, motivo.trim());
      this.toastr.exito('Pago marcado como ignorado');
      await this.cargarTodo();
    } catch (e: any) {
      this.toastr.error(e?.error?.message || e?.message || 'No se pudo ignorar el pago');
    } finally {
      this.procesando.set(null);
    }
  }
}
