import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { SeoService } from '../../core/services/seo.service';
import { TransPipe, TranslationService } from '../../core/i18n';

/**
 * Aceptación de la invitación al panel (M8).
 *
 * Se llega desde el enlace del email: /invitacion?token=...
 * Primero se valida el token para mostrar a quién pertenece la invitación;
 * si es válido, el invitado define su contraseña y la cuenta se activa.
 */
@Component({
  selector: 'app-invitacion',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, TransPipe],
  template: `
    <div class="min-h-[60vh] flex items-center justify-center py-8">
      <div class="bg-white rounded-lg shadow-lg p-8 w-full max-w-md">

        @if (validando()) {
          <div class="flex flex-col items-center gap-4">
            <svg class="animate-spin h-12 w-12 text-blue-600" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <p class="text-gray-600">{{ 'auth.invitacion.validating' | trans }}</p>
          </div>
        } @else if (errorToken()) {
          <div class="flex flex-col items-center gap-4 text-center">
            <div class="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
              <svg class="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <h1 class="text-2xl font-bold text-gray-800">{{ 'auth.invitacion.errorTitle' | trans }}</h1>
            <p class="text-gray-600">{{ errorToken() }}</p>
            <a routerLink="/auth" class="text-blue-600 hover:text-blue-700 text-sm mt-2">
              {{ 'auth.invitacion.backToLogin' | trans }}
            </a>
          </div>
        } @else if (exitoso()) {
          <div class="text-center">
            <div class="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg class="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h1 class="text-2xl font-bold text-gray-800 mb-2">{{ 'auth.invitacion.successTitle' | trans }}</h1>
            <p class="text-gray-600 mb-6">{{ 'auth.invitacion.successMessage' | trans }}</p>
            <a routerLink="/auth"
               class="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-6 rounded-lg no-underline inline-block">
              {{ 'auth.invitacion.goLogin' | trans }}
            </a>
          </div>
        } @else {
          <div class="text-center mb-6">
            <h1 class="text-2xl font-bold text-gray-800">{{ 'auth.invitacion.title' | trans }}</h1>
            <p class="text-gray-600 mt-2">{{ 'auth.invitacion.subtitle' | trans }}</p>
            @if (nombre() || email()) {
              <p class="text-sm text-gray-500 mt-2">
                {{ nombre() }}@if (nombre() && email()) { <span> · </span> }{{ email() }}
              </p>
            }
          </div>

          <form (ngSubmit)="alEnviar()" class="space-y-4">
            <div>
              <label for="password" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.invitacion.password' | trans }}</label>
              <input
                id="password"
                type="password"
                [(ngModel)]="password"
                name="password"
                required
                minlength="8"
                autocomplete="new-password"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                [placeholder]="'auth.invitacion.placeholderMinChars' | trans" />
            </div>

            <div>
              <label for="confirmPassword" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.invitacion.confirmPassword' | trans }}</label>
              <input
                id="confirmPassword"
                type="password"
                [(ngModel)]="confirmPassword"
                name="confirmPassword"
                required
                autocomplete="new-password"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                [placeholder]="'auth.invitacion.placeholderRepeat' | trans" />
            </div>

            <ul class="text-xs text-gray-500 space-y-1">
              <li>{{ 'auth.register.minChars' | trans }}</li>
              <li>{{ 'auth.register.oneUppercase' | trans }}</li>
              <li>{{ 'auth.register.oneNumber' | trans }}</li>
              <li>{{ 'auth.register.oneSpecial' | trans }}</li>
            </ul>

            @if (error()) {
              <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">
                {{ error() }}
              </div>
            }

            <button
              type="submit"
              [disabled]="cargando()"
              class="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors cursor-pointer border-none">
              @if (cargando()) {
                {{ 'auth.invitacion.submitting' | trans }}
              } @else {
                {{ 'auth.invitacion.submit' | trans }}
              }
            </button>
          </form>
        }

      </div>
    </div>
  `,
})
export class InvitacionComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly toastr = inject(ToastrService);
  private readonly route = inject(ActivatedRoute);
  private readonly t = inject(TranslationService);

  password = '';
  confirmPassword = '';
  token = '';
  nombre = signal('');
  email = signal('');
  validando = signal(true);
  cargando = signal(false);
  exitoso = signal(false);
  error = signal<string | null>(null);
  errorToken = signal<string | null>(null);

  constructor() {
    inject(SeoService).set({
      title: inject(TranslationService).translate('auth.invitacion.title'),
      description: 'Define la contraseña de tu cuenta del panel.',
    });
  }

  ngOnInit(): void {
    this.token = this.route.snapshot.queryParamMap.get('token') ?? '';
    if (!this.token) {
      this.validando.set(false);
      this.errorToken.set(this.t.translate('auth.invitacion.missingToken'));
      return;
    }
    void this.validar();
  }

  async validar(): Promise<void> {
    this.validando.set(true);
    try {
      const res = await this.authService.validarInvitacion(this.token);
      this.nombre.set(res.nombre);
      this.email.set(res.email);
    } catch (err: any) {
      this.errorToken.set(err?.error?.message || this.t.translate('auth.invitacion.invalidToken'));
    } finally {
      this.validando.set(false);
    }
  }

  async alEnviar(): Promise<void> {
    if (this.password.length < 8) {
      this.error.set(this.t.translate('auth.invitacion.errorMinLength'));
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.error.set(this.t.translate('auth.invitacion.errorMismatch'));
      return;
    }

    this.cargando.set(true);
    this.error.set(null);
    try {
      await this.authService.aceptarInvitacion(this.token, this.password);
      this.exitoso.set(true);
      this.toastr.exito(this.t.translate('auth.invitacion.successMessage'));
    } catch (err: any) {
      this.error.set(err?.error?.message || this.t.translate('auth.invitacion.errorGeneric'));
    } finally {
      this.cargando.set(false);
    }
  }
}