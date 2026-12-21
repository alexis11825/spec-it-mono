import { Component, ChangeDetectionStrategy, inject, effect, computed, signal, PLATFORM_ID } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { OrderService } from '../../core/services/order.service';
import { CartService } from '../../core/services/cart.service';
import { CupCurrencyPipe } from '../../shared/pipes/currency.pipe';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { colorBadge, estadoEnEspanol } from '../../shared/utils/order-status.util';
import { IDireccion } from '../../core/interfaces';
import { SeoService } from '../../core/services/seo.service';
import { TransPipe, TranslationService } from '../../core/i18n';

interface DireccionGuardada {
  alias: string;
  direccion: IDireccion;
}

interface MetodoPagoGuardado {
  id: string;
  tipo: 'enzona_wallet' | 'enzona_transfer' | 'enzona_qr';
  label: string;
  ultimo4?: string;
  predeterminado: boolean;
}

interface GastoMes {
  mes: string;
  total: number;
}

@Component({
  selector: 'app-account',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, DatePipe, CupCurrencyPipe, BadgeComponent, TransPipe],
  template: `
    <div class="py-8">
      <h1 class="text-3xl font-bold mb-8">{{ 'account.title' | trans }}</h1>

      <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
        <!-- Barra lateral -->
        <div class="md:col-span-1">
          <div class="bg-white rounded-lg shadow-md p-6">
            @if (authService.usuario(); as usuario) {
              <div class="text-center mb-6">
                <!-- Avatar editable -->
                <div class="relative inline-block group">
                  @if (avatarUrl()) {
                    <img loading="lazy" [src]="avatarUrl()" alt="Avatar" class="w-24 h-24 rounded-full mx-auto mb-3 object-cover border-2 border-blue-600" />
                  } @else {
                    <div class="w-24 h-24 bg-blue-600 rounded-full mx-auto mb-3 flex items-center justify-center text-white text-3xl font-bold">
                      {{ usuario.nombre.charAt(0).toUpperCase() }}
                    </div>
                  }
                  <label class="absolute inset-0 flex items-center justify-center bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer mx-auto" style="max-width:96px;max-height:96px;">
                    <span class="text-white text-xs font-medium">{{ 'account.changeAvatar' | trans }}</span>
                    <input type="file" accept="image/*" (change)="cambiarAvatar($event)" class="hidden" />
                  </label>
                </div>
                <h2 class="font-semibold">{{ usuario.nombre }}</h2>
                <p class="text-sm text-gray-600">{{ usuario.email }}</p>
              </div>
            }

            <nav class="space-y-2">
              <a routerLink="/account/profile" class="block px-4 py-2 rounded hover:bg-gray-100 no-underline text-gray-800">{{ 'account.profile' | trans }}</a>
              <a routerLink="/account/settings" class="block px-4 py-2 rounded hover:bg-gray-100 no-underline text-gray-800">{{ 'account.settings' | trans }}</a>
              <a routerLink="/orders" class="block px-4 py-2 rounded hover:bg-gray-100 no-underline text-gray-800">{{ 'account.orders' | trans }}</a>
              <button
                (click)="authService.cerrarSesion()"
                class="w-full text-left px-4 py-2 rounded hover:bg-red-50 text-red-600 cursor-pointer bg-transparent border-none"
              >
                {{ 'account.logout' | trans }}
              </button>
            </nav>
          </div>
        </div>

        <!-- Contenido -->
        <div class="md:col-span-3 space-y-6">
          <!-- Resumen de cuenta -->
          <div class="bg-white rounded-lg shadow-md p-6">
            <h2 class="text-xl font-bold mb-4">{{ 'account.accountSummary' | trans }}</h2>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div class="border rounded p-4">
                <p class="text-sm text-gray-600">{{ 'account.totalOrders' | trans }}</p>
                <p class="text-2xl font-bold">{{ totalOrdenes() }}</p>
              </div>
              <div class="border rounded p-4">
                <p class="text-sm text-gray-600">{{ 'account.pending' | trans }}</p>
                <p class="text-2xl font-bold">{{ ordenesPendientes() }}</p>
              </div>
              <div class="border rounded p-4">
                <p class="text-sm text-gray-600">{{ 'account.completed' | trans }}</p>
                <p class="text-2xl font-bold">{{ ordenesCompletadas() }}</p>
              </div>
            </div>

            <!-- Gráfico de gastos por mes -->
            @if (gastosPorMes().length > 0) {
              <div class="border rounded p-4">
                <h3 class="font-semibold text-gray-800 mb-3">{{ 'account.spendingByMonth' | trans }}</h3>
                <div class="space-y-2">
                  @for (gasto of gastosPorMes(); track gasto.mes) {
                    <div class="flex items-center gap-3">
                      <span class="text-sm text-gray-600 w-20 shrink-0">{{ gasto.mes }}</span>
                      <div class="flex-1 bg-gray-100 rounded-full h-5 overflow-hidden">
                        <div
                          class="bg-blue-500 h-full rounded-full transition-all duration-500"
                          [style.width.%]="(gasto.total / gastoMaximo()) * 100"
                        ></div>
                      </div>
                      <span class="text-sm font-medium w-24 text-right">{{ gasto.total | cupCurrency }}</span>
                    </div>
                  }
                </div>
              </div>
            }
          </div>

          <!-- Direcciones guardadas -->
          <div class="bg-white rounded-lg shadow-md p-6">
            <h2 class="text-xl font-bold mb-4">{{ 'account.savedAddresses' | trans }}</h2>

            @if (direccionesGuardadas().length > 0) {
              <div class="space-y-3">
                @for (dg of direccionesGuardadas(); track dg.alias) {
                  <div class="border rounded-lg p-4 flex justify-between items-start">
                    <div>
                      <p class="font-medium">{{ dg.direccion.nombreDestinatario || ('account.noName' | trans) }}</p>
                      <p class="text-gray-600 text-sm">{{ dg.direccion.calle }} {{ dg.direccion.numero }}{{ dg.direccion.entreCalles ? ', entre ' + dg.direccion.entreCalles : '' }}</p>
                      <p class="text-gray-500 text-sm">{{ dg.direccion.municipio }}, {{ dg.direccion.provincia }}, Cuba</p>
                      @if (dg.direccion.telefono) {
                        <p class="text-gray-500 text-sm">Tel: {{ dg.direccion.telefono }}</p>
                      }
                    </div>
                    <button
                      (click)="eliminarDireccion(dg.alias)"
                      class="text-red-500 hover:text-red-700 text-sm cursor-pointer bg-transparent border-none"
                    >
                      {{ 'account.delete' | trans }}
                    </button>
                  </div>
                }
              </div>
            } @else {
              <p class="text-gray-500 text-center py-4">{{ 'account.noAddresses' | trans }}</p>
            }
          </div>

          <!-- Métodos de pago guardados -->
          <div class="bg-white rounded-lg shadow-md p-6">
            <div class="flex justify-between items-center mb-4">
              <h2 class="text-xl font-bold">{{ 'account.paymentMethods' | trans }}</h2>
              <button
                (click)="agregarMetodoPago()"
                class="text-blue-600 text-sm hover:underline cursor-pointer bg-transparent border-none"
              >
                {{ 'account.add' | trans }}
              </button>
            </div>

            @if (metodosPago().length > 0) {
              <div class="space-y-3">
                @for (mp of metodosPago(); track mp.id) {
                  <div class="border rounded-lg p-4 flex justify-between items-center"
                    [class.border-blue-500]="mp.predeterminado"
                    [class.bg-blue-50]="mp.predeterminado"
                  >
                    <div class="flex items-center gap-3">
                      <span class="text-2xl">{{ iconoMetodoPago(mp.tipo) }}</span>
                      <div>
                        <p class="font-medium">{{ mp.label }}</p>
                        @if (mp.ultimo4) {
                          <p class="text-sm text-gray-500">•••• {{ mp.ultimo4 }}</p>
                        }
                      </div>
                      @if (mp.predeterminado) {
                        <span class="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full ml-2">{{ 'account.default' | trans }}</span>
                      }
                    </div>
                    <div class="flex items-center gap-2">
                      @if (!mp.predeterminado) {
                        <button (click)="hacerPredeterminado(mp.id)" class="text-blue-600 text-xs hover:underline cursor-pointer bg-transparent border-none">
                          {{ 'account.useAsDefault' | trans }}
                        </button>
                      }
                      <button (click)="eliminarMetodoPago(mp.id)" class="text-red-500 hover:text-red-700 text-sm cursor-pointer bg-transparent border-none">
                        {{ 'account.delete' | trans }}
                      </button>
                    </div>
                  </div>
                }
              </div>
            } @else {
              <p class="text-gray-500 text-center py-4">{{ 'account.noPaymentMethods' | trans }}</p>
            }

            @if (mostrarFormMetodoPago()) {
              <div class="border rounded-lg p-4 mt-4 bg-gray-50">
                <h3 class="font-medium mb-3">{{ 'account.addPaymentMethod' | trans }}</h3>
                <div class="space-y-3">
                  <div>
                    <label for="nuevo-metodo-tipo" class="block text-sm font-medium text-gray-700 mb-1">{{ 'account.type' | trans }}</label>
                    <select id="nuevo-metodo-tipo" [(ngModel)]="nuevoMetodoTipo" class="w-full px-4 py-2 border border-gray-300 rounded-lg">
                      <option value="enzona_wallet">EnZona Wallet</option>
                      <option value="enzona_transfer">Transferencia bancaria</option>
                      <option value="enzona_qr">Pago por QR</option>
                    </select>
                  </div>
                  <div>
                    <label for="nuevo-metodo-alias" class="block text-sm font-medium text-gray-700 mb-1">{{ 'account.alias' | trans }}</label>
                    <input id="nuevo-metodo-alias" type="text" [(ngModel)]="nuevoMetodoAlias" class="w-full px-4 py-2 border border-gray-300 rounded-lg" placeholder="Ej: Mi billetera principal" />
                  </div>
                  <div class="flex gap-2">
                    <button (click)="guardarMetodoPago()" class="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 cursor-pointer border-none text-sm">
                      {{ 'account.save' | trans }}
                    </button>
                    <button (click)="mostrarFormMetodoPago.set(false)" class="bg-gray-200 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300 cursor-pointer border-none text-sm">
                      {{ 'account.cancel' | trans }}
                    </button>
                  </div>
                </div>
              </div>
            }
          </div>

          <!-- Lista de deseos -->
          <div class="bg-white rounded-lg shadow-md p-6">
            <h2 class="text-xl font-bold mb-4">{{ 'account.wishlist' | trans }}</h2>

            @if (cartService.wishlist().length > 0) {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                @for (item of cartService.wishlist(); track item.producto.id) {
                  <div class="border rounded-lg p-3 flex gap-3 items-center">
                    @if (item.producto.imagen) {
                      <img loading="lazy" [src]="item.producto.imagen" [alt]="item.producto.nombre" class="w-16 h-16 rounded object-cover" />
                    } @else {
                      <div class="w-16 h-16 bg-gray-200 rounded flex items-center justify-center text-gray-400 text-xl shrink-0">📦</div>
                    }
                    <div class="flex-1 min-w-0">
                      <p class="font-medium text-sm truncate">{{ item.producto.nombre }}</p>
                      <p class="text-blue-700 font-bold text-sm">{{ item.producto.precio | cupCurrency }}</p>
                    </div>
                    <div class="flex flex-col gap-1">
                      <button
                        (click)="cartService.moverAlCarrito(item.producto.id)"
                        class="text-xs bg-blue-600 text-white px-2 py-1 rounded hover:bg-blue-700 cursor-pointer border-none whitespace-nowrap"
                      >
                        {{ 'account.toCart' | trans }}
                      </button>
                      <button
                        (click)="cartService.eliminarDeWishlist(item.producto.id)"
                        class="text-xs text-red-500 hover:text-red-700 cursor-pointer bg-transparent border-none"
                      >
                        {{ 'account.delete' | trans }}
                      </button>
                    </div>
                  </div>
                }
              </div>
            } @else {
              <div class="text-center py-8">
                <p class="text-gray-400 text-4xl mb-2">♡</p>
                <p class="text-gray-500">{{ 'account.wishlistEmpty' | trans }}</p>
                <a routerLink="/catalog" class="text-blue-600 text-sm hover:underline">{{ 'account.exploreProducts' | trans }}</a>
              </div>
            }
          </div>

          <!-- Últimas órdenes -->
          <div class="bg-white rounded-lg shadow-md p-6">
            <h3 class="text-lg font-semibold mb-3">{{ 'account.recentOrders' | trans }}</h3>
            @for (orden of orderService.ordenes().slice(0, 5); track orden.id) {
              <div class="border rounded-lg p-4 mb-2 flex justify-between items-center">
                <div>
                  <span class="font-medium">{{ 'orders.orderNumber' | trans:{id: orden.id} }}</span>
                  <span class="text-sm text-gray-500 ml-2">{{ orden.createdAt | date:'dd/MM/yyyy' }}</span>
                </div>
                <div class="flex items-center gap-3">
                  <span class="font-bold text-blue-700">{{ orden.total | cupCurrency:orden.currency }}</span>
                  <app-badge [texto]="estadoEnEspanol(orden.status, t)" [color]="colorBadge(orden.status)" />
                </div>
              </div>
            } @empty {
              <p class="text-gray-500 text-center py-4">{{ 'account.noOrders' | trans }}</p>
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class AccountComponent {
  readonly authService = inject(AuthService);
  readonly orderService = inject(OrderService);
  readonly cartService = inject(CartService);
  private readonly seoService = inject(SeoService);
  readonly t = inject(TranslationService);
  readonly estadoEnEspanol = estadoEnEspanol;
  readonly colorBadge = colorBadge;
  readonly isBrowser = inject(PLATFORM_ID) && typeof window !== 'undefined' && window.document ? true : false;

  readonly totalOrdenes = computed(() => this.orderService.ordenes().length);
  readonly ordenesPendientes = computed(() =>
    this.orderService.ordenes().filter(o => o.status === 'draft' || o.status === 'confirmed').length
  );
  readonly ordenesCompletadas = computed(() =>
    this.orderService.ordenes().filter(o => o.status === 'paid').length
  );

  readonly gastosPorMes = computed<GastoMes[]>(() => {
    const ordenes = this.orderService.ordenes().filter(o => o.status === 'paid');
    const porMes: Record<string, number> = {};
    for (const o of ordenes) {
      const fecha = new Date(o.createdAt);
      const clave = fecha.toLocaleString('es-CU', { month: 'short', year: '2-digit' });
      porMes[clave] = (porMes[clave] || 0) + o.total;
    }
    return Object.entries(porMes)
      .map(([mes, total]) => ({ mes, total }))
      .sort((a, b) => b.mes.localeCompare(a.mes))
      .slice(0, 6);
  });

  readonly gastoMaximo = computed(() =>
    Math.max(...this.gastosPorMes().map(g => g.total), 1)
  );

  readonly direccionesGuardadas = signal<DireccionGuardada[]>(this.cargarDirecciones());

  readonly avatarUrl = signal<string | null>(this.cargarAvatar());

  readonly metodosPago = signal<MetodoPagoGuardado[]>(this.cargarMetodosPago());
  readonly mostrarFormMetodoPago = signal(false);
  nuevoMetodoTipo = 'enzona_wallet';
  nuevoMetodoAlias = '';

  constructor() {
    this.seoService.set({ title: 'Mi Cuenta', description: 'Gestiona tu perfil, direcciones y preferencias.' });
    effect(() => {
      if (this.authService.autenticado()) {
        this.orderService.cargarOrdenes();
      }
    });
  }

  cambiarAvatar(event: Event): void {
    if (!this.isBrowser) return;
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    const file = input.files[0];
    if (file.size > 2 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      this.avatarUrl.set(dataUrl);
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('user_avatar', dataUrl);
      }
    };
    reader.readAsDataURL(file);
  }

  private cargarAvatar(): string | null {
    if (typeof sessionStorage === 'undefined') return null;
    try { return sessionStorage.getItem('user_avatar'); } catch { return null; }
  }

  eliminarDireccion(alias: string): void {
    const nuevas = this.direccionesGuardadas().filter(d => d.alias !== alias);
    this.direccionesGuardadas.set(nuevas);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('direcciones_guardadas', JSON.stringify(nuevas));
    }
  }

  private cargarDirecciones(): DireccionGuardada[] {
    if (typeof sessionStorage === 'undefined') return [];
    try {
      const guardado = sessionStorage.getItem('direcciones_guardadas');
      return guardado ? JSON.parse(guardado) : [];
    } catch { return []; }
  }

  iconoMetodoPago(tipo: string): string {
    const iconos: Record<string, string> = { enzona_wallet: '👛', enzona_transfer: '🏦', enzona_qr: '📱' };
    return iconos[tipo] || '💳';
  }

  agregarMetodoPago(): void {
    this.nuevoMetodoTipo = 'enzona_wallet';
    this.nuevoMetodoAlias = '';
    this.mostrarFormMetodoPago.set(true);
  }

  guardarMetodoPago(): void {
    if (!this.nuevoMetodoAlias.trim()) return;
    const tipo = this.nuevoMetodoTipo as MetodoPagoGuardado['tipo'];
    const labels: Record<string, string> = { enzona_wallet: 'EnZona Wallet', enzona_transfer: 'Transferencia bancaria', enzona_qr: 'Pago por QR' };
    const nuevo: MetodoPagoGuardado = {
      id: `mp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      tipo,
      label: this.nuevoMetodoAlias.trim() || labels[tipo],
      predeterminado: this.metodosPago().length === 0,
    };
    const actualizados = [...this.metodosPago(), nuevo];
    this.metodosPago.set(actualizados);
    this.persistirMetodosPago(actualizados);
    this.mostrarFormMetodoPago.set(false);
  }

  eliminarMetodoPago(id: string): void {
    const actualizados = this.metodosPago().filter(m => m.id !== id);
    if (actualizados.length > 0 && !actualizados.some(m => m.predeterminado)) {
      actualizados[0] = { ...actualizados[0], predeterminado: true };
    }
    this.metodosPago.set(actualizados);
    this.persistirMetodosPago(actualizados);
  }

  hacerPredeterminado(id: string): void {
    const actualizados = this.metodosPago().map(m => ({ ...m, predeterminado: m.id === id }));
    this.metodosPago.set(actualizados);
    this.persistirMetodosPago(actualizados);
  }

  private cargarMetodosPago(): MetodoPagoGuardado[] {
    if (typeof sessionStorage === 'undefined') return [];
    try {
      const guardado = sessionStorage.getItem('metodos_pago_guardados');
      return guardado ? JSON.parse(guardado) : [];
    } catch { return []; }
  }

  private persistirMetodosPago(metodos: MetodoPagoGuardado[]): void {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('metodos_pago_guardados', JSON.stringify(metodos));
    }
  }
}
