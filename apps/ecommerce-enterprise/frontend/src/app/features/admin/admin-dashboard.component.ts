import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { SeoService } from '../../core/services/seo.service';
import { TransPipe, TranslationService } from '../../core/i18n';

interface NavItem {
  labelKey: string;
  path: string;
  exact?: boolean;
}

interface NavGroup {
  labelKey: string;
  icon: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: 'admin.nav.groupSales',
    icon: '🧾',
    items: [
      { labelKey: 'admin.nav.dashboard', path: '/admin', exact: true },
      { labelKey: 'admin.nav.analisis', path: '/admin/analisis' },
      { labelKey: 'admin.nav.orders', path: '/admin/orders' },
      { labelKey: 'admin.nav.pickupLocations', path: '/admin/pickup-locations' },
      { labelKey: 'admin.nav.shippingZones', path: '/admin/shipping-zones' },
      { labelKey: 'admin.nav.conciliacion', path: '/admin/conciliacion' },
      { labelKey: 'admin.nav.qrEstatico', path: '/admin/qr-estatico' },
    ],
  },
  {
    labelKey: 'admin.nav.groupCatalog',
    icon: '📦',
    items: [
      { labelKey: 'admin.nav.products', path: '/admin/products' },
      { labelKey: 'admin.nav.inventory', path: '/admin/inventory' },
      { labelKey: 'admin.nav.coupons', path: '/admin/coupons' },
    ],
  },
  {
    labelKey: 'admin.nav.groupCustomers',
    icon: '👥',
    items: [
      { labelKey: 'admin.nav.users', path: '/admin/users' },
      { labelKey: 'admin.nav.reviews', path: '/admin/reviews' },
    ],
  },
  {
    labelKey: 'admin.nav.groupSettings',
    icon: '⚙️',
    items: [
      { labelKey: 'admin.nav.exchangeRates', path: '/admin/exchange-rates' },
      { labelKey: 'admin.nav.config', path: '/admin/config' },
      { labelKey: 'admin.nav.audit', path: '/admin/audit' },
      { labelKey: 'admin.nav.stats', path: '/admin/stats' },
    ],
  },
];

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TransPipe],
  template: `
    <div class="min-h-screen bg-gray-50 flex flex-col lg:flex-row">
      <!-- Barra superior en móvil -->
      <header class="lg:hidden bg-gray-900 text-white px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <span class="font-bold text-base">{{ 'admin.nav.brand' | trans }}</span>
        <button
          (click)="menuAbierto.set(!menuAbierto())"
          class="p-2 rounded hover:bg-gray-700 transition"
          [attr.aria-label]="'admin.nav.toggleMenu' | trans"
          [attr.aria-expanded]="menuAbierto()">
          <span class="block w-5 h-0.5 bg-white mb-1"></span>
          <span class="block w-5 h-0.5 bg-white mb-1"></span>
          <span class="block w-5 h-0.5 bg-white"></span>
        </button>
      </header>

      <!-- Sidebar agrupado -->
      <aside
        class="bg-gray-900 text-gray-300 w-full lg:w-64 lg:min-h-screen lg:sticky lg:top-0 shrink-0 overflow-y-auto z-20"
        [class.hidden]="!menuAbierto()"
        [class.lg:block]="true">
        <div class="hidden lg:flex items-center px-5 py-4 border-b border-gray-800">
          <span class="font-bold text-lg text-white">{{ 'admin.nav.brand' | trans }}</span>
        </div>

        <nav class="py-3">
          @for (grupo of grupos; track grupo.labelKey) {
            <div class="mb-4">
              <p class="px-5 py-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                {{ grupo.icon }} {{ grupo.labelKey | trans }}
              </p>
              @for (item of grupo.items; track item.path) {
                <a
                  [routerLink]="item.path"
                  routerLinkActive="bg-gray-800 text-white border-blue-500"
                  [routerLinkActiveOptions]="{ exact: !!item.exact }"
                  (click)="menuAbierto.set(false)"
                  class="flex items-center px-5 py-2 text-sm no-underline border-l-2 border-transparent hover:bg-gray-800 hover:text-white transition">
                  {{ item.labelKey | trans }}
                </a>
              }
            </div>
          }
        </nav>

        <div class="px-5 py-4 border-t border-gray-800 lg:mt-auto">
          <a routerLink="/catalog" (click)="menuAbierto.set(false)"
             class="text-sm text-gray-400 no-underline hover:text-white transition">
            {{ 'admin.nav.backToStore' | trans }}
          </a>
        </div>
      </aside>

      <!-- Contenido -->
      <main class="flex-1 min-w-0 p-4 sm:p-6">
        <router-outlet />
      </main>
    </div>
  `,
})
export class AdminDashboardComponent {
  private readonly seoService = inject(SeoService);
  private readonly t = inject(TranslationService);

  readonly grupos = NAV_GROUPS;
  readonly menuAbierto = signal(false);

  constructor() {
    this.seoService.set({
      title: this.t.translate('admin.dashboard.title'),
      description: 'Gestión del comercio electrónico.',
    });
  }
}