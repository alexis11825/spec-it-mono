import { Component, ChangeDetectionStrategy, inject, signal, OnInit, PLATFORM_ID } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { PasswordToggleComponent } from '../../shared/components/password-toggle.component';
import { SeoService } from '../../core/services/seo.service';
import { TransPipe, TranslationService } from '../../core/i18n';

@Component({
  selector: 'app-login',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, PasswordToggleComponent, TransPipe],
  template: `
    <div class="min-h-[60vh] flex items-center justify-center">
      <div class="bg-white rounded-lg shadow-lg p-8 w-full max-w-md">
        <div class="text-center mb-6">
          <h1 class="text-2xl font-bold text-gray-800">{{ 'auth.login.title' | trans }}</h1>
          <p class="text-gray-600 mt-2">{{ 'auth.login.subtitle' | trans }}</p>
        </div>

        <form (ngSubmit)="alEnviar()" #formularioLogin="ngForm" class="space-y-4">
          <div>
            <label for="email" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.login.email' | trans }}</label>
            <input
              id="email"
              type="email"
              [(ngModel)]="email"
              name="email"
              required
              email
              autocomplete="email"
              class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              [class.border-red-400]="emailTocado() && email && !emailValido()"
              [class.border-gray-300]="!emailTocado() || !email || emailValido()"
              placeholder="tu@correo.com"
              (blur)="emailTocado.set(true)"
            />
            @if (emailTocado() && email && !emailValido()) {
              <p class="text-xs text-red-500 mt-1">{{ 'auth.login.invalidEmail' | trans }}</p>
            }
          </div>

          <div>
            <label for="password" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.login.password' | trans }}</label>
            <div class="relative">
              <input
                id="password"
                [type]="mostrarPassword() ? 'text' : 'password'"
                [(ngModel)]="password"
                name="password"
                required
                minlength="6"
                autocomplete="current-password"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent pr-12"
                placeholder="••••••••"
              />
              <button
                type="button"
                (click)="alternarMostrarPassword()"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer bg-transparent border-none"
                [attr.aria-label]="mostrarPassword() ? ('auth.login.hidePassword' | trans) : ('auth.login.showPassword' | trans)"
              >
                <app-password-toggle [visible]="mostrarPassword()" />
              </button>
            </div>
          </div>

          <div class="flex items-center justify-between">
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" [(ngModel)]="recordarme" name="recordarme" class="w-4 h-4 rounded border-gray-300 text-blue-600" />
              <span class="text-sm text-gray-600">{{ 'auth.login.rememberMe' | trans }}</span>
            </label>
            <a routerLink="/auth/forgot-password" class="text-sm text-blue-600 hover:text-blue-700 font-medium no-underline">
              {{ 'auth.login.forgotPassword' | trans }}
            </a>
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
                {{ 'auth.login.submitting' | trans }}
              </span>
            } @else {
              {{ 'auth.login.submit' | trans }}
            }
          </button>
        </form>

        <div class="mt-6 text-center text-sm text-gray-600">
          {{ 'auth.login.noAccount' | trans }}
          <a routerLink="/auth/register" class="text-blue-600 hover:text-blue-700 font-medium">{{ 'auth.login.register' | trans }}</a>
        </div>
      </div>
    </div>
  `,
})
export class LoginComponent implements OnInit {
  private readonly isBrowser = inject(PLATFORM_ID) && typeof window !== 'undefined' && window.document ? true : false;
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toastr = inject(ToastrService);
  private readonly seoService = inject(SeoService);
  private readonly t = inject(TranslationService);

  email = '';
  password = '';
  recordarme = false;
  mostrarPassword = signal(false);
  cargando = signal(false);
  error = signal<string | null>(null);
  emailTocado = signal(false);

  ngOnInit(): void {
    this.seoService.set({ title: 'Iniciar Sesión', description: 'Accede a tu cuenta en E-Commerce Enterprise.' });
    if (!this.isBrowser) return;
    const savedEmail = localStorage.getItem('remembered_email');
    if (savedEmail) {
      this.email = savedEmail;
      this.recordarme = true;
    }
  }

  emailValido(): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email);
  }

  alternarMostrarPassword(): void {
    this.mostrarPassword.update(v => !v);
  }

  async alEnviar(): Promise<void> {
    if (!this.email || !this.password) {
      this.error.set(this.t.translate('auth.login.errorEmptyFields'));
      return;
    }

    if (!this.emailValido()) {
      this.error.set(this.t.translate('auth.login.errorInvalidEmail'));
      return;
    }

    this.cargando.set(true);
    this.error.set(null);

    try {
      await this.authService.login(this.email, this.password);

      if (this.recordarme) {
        localStorage.setItem('remembered_email', this.email);
      } else {
        localStorage.removeItem('remembered_email');
      }

      this.toastr.exito(this.t.translate('auth.login.success'));
      const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/catalog';
      this.router.navigate([returnUrl]);
    } catch (err: any) {
      this.error.set(err?.message || this.t.translate('auth.login.errorLogin'));
    } finally {
      this.cargando.set(false);
    }
  }
}
