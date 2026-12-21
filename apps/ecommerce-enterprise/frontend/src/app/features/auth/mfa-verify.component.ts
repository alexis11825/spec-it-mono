import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { TransPipe, TranslationService } from '../../core/i18n';

@Component({
  selector: 'app-mfa-verify',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, TransPipe],
  template: `
    <div class="min-h-[60vh] flex items-center justify-center">
      <div class="bg-white rounded-lg shadow-lg p-8 w-full max-w-md">
        <div class="text-center mb-6">
          <div class="mx-auto w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mb-4">
            <svg class="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h1 class="text-2xl font-bold text-gray-800">{{ 'auth.mfa.title' | trans }}</h1>
          <p class="text-gray-600 mt-2">{{ 'auth.mfa.subtitle' | trans }}</p>
        </div>

        <form (ngSubmit)="verificar()" #formulario="ngForm" class="space-y-4">
          <div>
            <label for="code" class="block text-sm font-medium text-gray-700 mb-1">
              {{ 'auth.mfa.codeLabel' | trans }}
            </label>
            <input
              id="code"
              type="text"
              [(ngModel)]="codigo"
              name="code"
              required
              maxlength="6"
              pattern="[0-9]{6}"
              autocomplete="one-time-code"
              inputmode="numeric"
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center text-2xl tracking-[0.5em] font-mono"
              placeholder="000000"
              [class.border-red-400]="error()"
              [class.border-gray-300]="!error()"
            />
            <p class="text-xs text-gray-500 mt-1">{{ 'auth.mfa.codeHint' | trans }}</p>
          </div>

          @if (error()) {
            <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">
              {{ error() }}
            </div>
          }

          <button
            type="submit"
            [disabled]="cargando() || codigo.length !== 6"
            class="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors cursor-pointer border-none"
          >
            @if (cargando()) {
              <span class="flex items-center justify-center">
                <svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                {{ 'auth.mfa.verifying' | trans }}
              </span>
            } @else {
              {{ 'auth.mfa.verify' | trans }}
            }
          </button>
        </form>

        <div class="mt-4 text-center">
          <a routerLink="/auth" class="text-sm text-blue-600 hover:text-blue-700 font-medium no-underline">
            {{ 'auth.mfa.backToLogin' | trans }}
          </a>
        </div>
      </div>
    </div>
  `,
})
export class MfaVerifyComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  codigo = '';
  cargando = signal(false);
  error = signal<string | null>(null);

  async verificar(): Promise<void> {
    if (this.codigo.length !== 6) {
      this.error.set(this.t.translate('auth.mfa.errorInvalidCode'));
      return;
    }

    this.cargando.set(true);
    this.error.set(null);

    try {
      await this.authService.verificarMfa(this.codigo);
      this.toastr.exito(this.t.translate('auth.mfa.success'));
      const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/catalog';
      this.router.navigate([returnUrl]);
    } catch (err: any) {
      this.error.set(err?.message || this.t.translate('auth.mfa.errorInvalidCode'));
    } finally {
      this.cargando.set(false);
    }
  }
}
