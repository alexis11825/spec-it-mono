import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { SeoService } from '../../core/services/seo.service';
import { TransPipe, TranslationService } from '../../core/i18n';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, TransPipe],
  template: `
    <div class="min-h-[60vh] flex items-center justify-center">
      <div class="bg-white rounded-lg shadow-lg p-8 w-full max-w-md">
        <div class="text-center mb-6">
          <h1 class="text-2xl font-bold text-gray-800">{{ 'auth.resetPassword.title' | trans }}</h1>
          <p class="text-gray-600 mt-2">{{ 'auth.resetPassword.subtitle' | trans }}</p>
        </div>

        @if (!exitoso()) {
          <form (ngSubmit)="alEnviar()" class="space-y-4">
            <div>
              <label for="password" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.resetPassword.newPassword' | trans }}</label>
              <input
                id="password"
                type="password"
                [(ngModel)]="password"
                name="password"
                required
                minlength="8"
                autocomplete="new-password"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                [placeholder]="'auth.resetPassword.placeholderMinChars' | trans"
              />
            </div>

            <div>
              <label for="confirmPassword" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.resetPassword.confirmPassword' | trans }}</label>
              <input
                id="confirmPassword"
                type="password"
                [(ngModel)]="confirmPassword"
                name="confirmPassword"
                required
                autocomplete="new-password"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                [placeholder]="'auth.resetPassword.placeholderRepeat' | trans"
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
                {{ 'auth.resetPassword.submitting' | trans }}
              } @else {
                {{ 'auth.resetPassword.submit' | trans }}
              }
            </button>
          </form>
        } @else {
          <div class="text-center">
            <div class="text-green-600 text-5xl mb-4">✅</div>
            <p class="text-gray-700 mb-4">{{ 'auth.resetPassword.successMessage' | trans }}</p>
            <a routerLink="/auth" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg no-underline inline-block">
              {{ 'auth.resetPassword.login' | trans }}
            </a>
          </div>
        }

        <div class="mt-6 text-center text-sm text-gray-600">
          <a routerLink="/auth" class="text-blue-600 hover:text-blue-700 font-medium no-underline">{{ 'auth.resetPassword.backToLogin' | trans }}</a>
        </div>
      </div>
    </div>
  `,
})
export class ResetPasswordComponent {
  private readonly authService = inject(AuthService);
  private readonly toastr = inject(ToastrService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly t = inject(TranslationService);

  password = '';
  confirmPassword = '';
  cargando = signal(false);
  exitoso = signal(false);
  error = signal<string | null>(null);

  constructor() {
    inject(SeoService).set({ title: inject(TranslationService).translate('auth.resetPassword.title'), description: 'Establece una nueva contraseña para tu cuenta.' });
  }

  async alEnviar(): Promise<void> {
    if (!this.password || this.password.length < 8) {
      this.error.set(this.t.translate('auth.resetPassword.errorMinLength'));
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.error.set(this.t.translate('auth.resetPassword.errorMismatch'));
      return;
    }

    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.error.set(this.t.translate('auth.resetPassword.errorInvalidToken'));
      return;
    }

    this.cargando.set(true);
    this.error.set(null);

    try {
      await this.authService.resetPassword(token, this.password);
      this.exitoso.set(true);
      this.toastr.exito(this.t.translate('auth.resetPassword.successMessage'));
    } catch (err: any) {
      this.error.set(err?.error?.message || this.t.translate('auth.resetPassword.errorGeneric'));
    } finally {
      this.cargando.set(false);
    }
  }
}
