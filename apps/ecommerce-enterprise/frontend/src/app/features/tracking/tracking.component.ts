import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { TrackingService } from '../../core/services/tracking.service';
import { SeoService } from '../../core/services/seo.service';
import { ISeguimientoPublico, EstadoPublicoEnvio } from '../../core/interfaces';
import { TransPipe, TranslationService } from '../../core/i18n';

/**
 * Página pública de seguimiento (/rastreo y /rastreo/:codigo).
 * No requiere sesión: el cliente abre el enlace que recibe por email.
 */
@Component({
  selector: 'app-tracking',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, DatePipe, TransPipe],
  template: `
    <div class="py-10 max-w-2xl mx-auto">
      <div class="text-center mb-8">
        <h1 class="text-3xl font-bold text-gray-800">{{ 'tracking.title' | trans }}</h1>
        <p class="text-gray-600 mt-2">{{ 'tracking.subtitle' | trans }}</p>
      </div>

      <form (ngSubmit)="consultar()" class="bg-white rounded-xl shadow-sm border border-gray-100 p-5 mb-6">
        <label for="codigo" class="block text-sm font-medium text-gray-700 mb-1">
          {{ 'tracking.label' | trans }}
        </label>
        <div class="flex flex-col sm:flex-row gap-2">
          <input
            id="codigo"
            name="codigo"
            [(ngModel)]="codigo"
            [placeholder]="'tracking.placeholder' | trans"
            autocomplete="off"
            class="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
          <button
            type="submit"
            [disabled]="cargando()"
            class="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-5 rounded-lg border-none cursor-pointer">
            {{ (cargando() ? 'tracking.searching' : 'tracking.search') | trans }}
          </button>
        </div>
      </form>

      @if (cargando()) {
        <div class="text-center py-10">
          <div class="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto"></div>
        </div>
      } @else if (error()) {
        <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {{ error() }}
        </div>
      } @else if (resultado(); as r) {
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div class="flex items-center justify-between gap-3 mb-5">
            <div>
              <p class="text-xs uppercase tracking-wide text-gray-500">{{ 'tracking.code' | trans }}</p>
              <p class="text-lg font-mono font-semibold text-gray-800">{{ r.codigo }}</p>
            </div>
            <span class="px-3 py-1 rounded-full text-sm font-semibold" [class]="claseEstado(r.estado)">
              {{ ('tracking.state.' + r.estado) | trans }}
            </span>
          </div>

          <dl class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            @if (r.transportista) {
              <div>
                <dt class="text-gray-500">{{ 'tracking.carrier' | trans }}</dt>
                <dd class="font-medium text-gray-800">{{ r.transportista }}</dd>
              </div>
            }
            <div>
              <dt class="text-gray-500">{{ 'tracking.shippedAt' | trans }}</dt>
              <dd class="font-medium text-gray-800">
                {{ r.fechaEnvio ? (r.fechaEnvio | date:'medium') : ('tracking.pendingShipment' | trans) }}
              </dd>
            </div>
            <div>
              <dt class="text-gray-500">{{ 'tracking.deliveredAt' | trans }}</dt>
              <dd class="font-medium text-gray-800">
                {{ r.fechaEntrega ? (r.fechaEntrega | date:'medium') : '—' }}
              </dd>
            </div>
            <div>
              <dt class="text-gray-500">{{ 'tracking.updatedAt' | trans }}</dt>
              <dd class="font-medium text-gray-800">{{ r.actualizadoEl | date:'medium' }}</dd>
            </div>
          </dl>

          <p class="mt-6 text-xs text-gray-500">{{ 'tracking.help' | trans }}</p>
        </div>
      }

      <div class="text-center mt-8">
        <a routerLink="/home" class="text-blue-600 hover:underline text-sm">{{ 'tracking.backHome' | trans }}</a>
      </div>
    </div>
  `,
})
export class TrackingComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly trackingService = inject(TrackingService);
  private readonly t = inject(TranslationService);

  codigo = signal('');
  cargando = signal(false);
  error = signal<string | null>(null);
  resultado = signal<ISeguimientoPublico | null>(null);

  constructor() {
    inject(SeoService).set({
      title: this.t.translate('tracking.title'),
      description: this.t.translate('tracking.subtitle'),
    });
  }

  ngOnInit(): void {
    const codigo = this.route.snapshot.paramMap.get('codigo')?.trim() ?? '';
    if (codigo) {
      this.codigo.set(codigo);
      void this.consultar();
    }
  }

  async consultar(): Promise<void> {
    const codigo = this.codigo().trim();
    if (!codigo) {
      this.error.set(this.t.translate('tracking.emptyCode'));
      return;
    }

    this.cargando.set(true);
    this.error.set(null);
    this.resultado.set(null);
    try {
      const resultado = await this.trackingService.consultar(codigo);
      if (!resultado) {
        this.error.set(this.t.translate('tracking.notFound'));
        return;
      }
      this.resultado.set(resultado);
      // URL compartible y recargable: /rastreo/SP-2026-000123
      if (this.route.snapshot.paramMap.get('codigo') !== codigo) {
        void this.router.navigate(['/rastreo', codigo], { replaceUrl: true });
      }
    } catch {
      this.error.set(this.t.translate('tracking.notFound'));
    } finally {
      this.cargando.set(false);
    }
  }

  claseEstado(estado: EstadoPublicoEnvio): string {
    switch (estado) {
      case 'entregado':
        return 'bg-green-100 text-green-800';
      case 'en_camino':
        return 'bg-blue-100 text-blue-800';
      case 'cancelado':
      case 'reembolsado':
        return 'bg-red-100 text-red-700';
      default:
        return 'bg-amber-100 text-amber-800';
    }
  }
}
