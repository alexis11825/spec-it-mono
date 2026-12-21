import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { SeoService } from '../../core/services/seo.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { SafeHtmlPipe } from '../../shared/pipes/safe-html.pipe';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, TransPipe, SafeHtmlPipe],
  template: `
    <div class="min-h-[60vh] flex items-center justify-center">
      <div class="bg-white rounded-lg shadow-lg p-8 w-full max-w-md">
        <div class="text-center mb-6">
          <h1 class="text-2xl font-bold text-gray-800">{{ 'auth.forgotPassword.title' | trans }}</h1>
          <p class="text-gray-600 mt-2">{{ 'auth.forgotPassword.subtitle' | trans }}</p>
        </div>

        @if (!enviado()) {
          <form (ngSubmit)="alEnviar()" class="space-y-4">
            <div>
              <label for="email" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.forgotPassword.email' | trans }}</label>
              <input
                id="email"
                type="email"
                [(ngModel)]="email"
                name="email"
                required
                email
                autocomplete="email"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="tu@correo.com"
              />
            </div>

            @if (error()) {
              <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">
                {{ error() }}
              </div>
            }

            <button
              type="submit"
              [disabled]="cargando()"
              class="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors cursor-pointer border-none"
            >
              @if (cargando()) {
                <span class="flex items-center justify-center">
                  <svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  {{ 'auth.forgotPassword.submitting' | trans }}
                </span>
              } @else {
                {{ 'auth.forgotPassword.submit' | trans }}
              }
            </button>
          </form>
        } @else {
          <div class="text-center">
            <div class="text-green-600 text-5xl mb-4">📧</div>
            <p class="text-gray-700 mb-2" [innerHTML]="'auth.forgotPassword.successMessage' | trans:{email: email} | safeHtml"></p>
            <p class="text-sm text-gray-500">{{ 'auth.forgotPassword.checkSpam' | trans }}</p>
          </div>
        }

        <div class="mt-6 text-center text-sm text-gray-600">
          <a routerLink="/auth" class="text-blue-600 hover:text-blue-700 font-medium no-underline">{{ 'auth.forgotPassword.backToLogin' | trans }}</a>
        </div>
      </div>
    </div>
  `,
})
export class ForgotPasswordComponent {
  private readonly authService = inject(AuthService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  constructor() {
    inject(SeoService).set({ title: 'Recuperar Contraseña', description: 'Recupera el acceso a tu cuenta.' });
  }

  email = '';
  cargando = signal(false);
  enviado = signal(false);
  error = signal<string | null>(null);

  async alEnviar(): Promise<void> {
    if (!this.email) {
      this.error.set(this.t.translate('auth.forgotPassword.errorEmptyEmail'));
      return;
    }

    this.cargando.set(true);
    this.error.set(null);

    try {
      await this.authService.forgotPassword(this.email);
      this.enviado.set(true);
      this.toastr.exito(this.t.translate('auth.forgotPassword.instructionsSent'));
    } catch {
      this.enviado.set(true);
    } finally {
      this.cargando.set(false);
    }
  }
}
