import { Component, ChangeDetectionStrategy, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { SeoService } from '../../core/services/seo.service';
import { ToastrService } from '../../core/services/toastr.service';
import { PasswordToggleComponent } from '../../shared/components/password-toggle.component';
import { TransPipe, TranslationService } from '../../core/i18n';

@Component({
  selector: 'app-register',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, PasswordToggleComponent, TransPipe],
  template: `
    <div class="min-h-[60vh] flex items-center justify-center py-8">
      <div class="bg-white rounded-lg shadow-lg p-8 w-full max-w-lg">
        <div class="text-center mb-6">
          <h1 class="text-2xl font-bold text-gray-800">{{ 'auth.register.title' | trans }}</h1>
          <p class="text-gray-600 mt-2">{{ 'auth.register.subtitle' | trans }}</p>
        </div>

        <form (ngSubmit)="alEnviar()" #formularioRegistro="ngForm" class="space-y-4">
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label for="nombre" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.register.firstName' | trans }}</label>
              <input
                id="nombre"
                type="text"
                [(ngModel)]="nombre"
                name="nombre"
                required
                autocomplete="given-name"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                [placeholder]="'auth.register.placeholderFirstName' | trans"
              />
            </div>
            <div>
              <label for="apellido" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.register.lastName' | trans }}</label>
              <input
                id="apellido"
                type="text"
                [(ngModel)]="apellido"
                name="apellido"
                autocomplete="family-name"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                [placeholder]="'auth.register.placeholderLastName' | trans"
              />
            </div>
          </div>

          <div>
            <label for="email" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.register.email' | trans }}</label>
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
              <p class="text-xs text-red-500 mt-1">{{ 'auth.register.errorInvalidEmail' | trans }}</p>
            }
          </div>

          <div>
            <label for="telefono" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.register.phone' | trans }}</label>
            <input
              id="telefono"
              type="tel"
              [(ngModel)]="telefono"
              name="telefono"
              required
              autocomplete="tel"
              class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              [class.border-red-400]="telefonoTocado() && telefono && !telefonoValido()"
              [class.border-gray-300]="!telefonoTocado() || !telefono || telefonoValido()"
              placeholder="+53 5 123 4567"
              (blur)="telefonoTocado.set(true)"
            />
            @if (telefonoTocado() && telefono && !telefonoValido()) {
              <p class="text-xs text-red-500 mt-1">{{ 'auth.register.errorInvalidPhone' | trans }}</p>
            }
          </div>

          <div>
            <label for="password" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.register.password' | trans }}</label>
            <div class="relative">
              <input
                id="password"
                [type]="mostrarPassword() ? 'text' : 'password'"
                [(ngModel)]="password"
                name="password"
                required
                minlength="8"
                autocomplete="new-password"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent pr-12"
                placeholder="••••••••"
              />
              <button
                type="button"
                (click)="alternarMostrarPassword()"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer bg-transparent border-none"
                [attr.aria-label]="mostrarPassword() ? ('auth.register.hidePassword' | trans) : ('auth.register.showPassword' | trans)"
              >
                <app-password-toggle [visible]="mostrarPassword()" />
              </button>
            </div>

            @if (password) {
              <div class="mt-2">
                <div class="flex gap-1 mb-1">
                  @for (i of [1,2,3,4]; track i) {
                    <div
                      class="h-1.5 flex-1 rounded-full transition-colors"
                      [class]="i <= fortaleza().nivel ? fortaleza().color : 'bg-gray-200'"
                    ></div>
                  }
                </div>
                <p class="text-xs" [class]="fortaleza().textColor">{{ fortaleza().texto }}</p>
              </div>

              <div class="mt-2 space-y-1">
                <div class="flex items-center gap-1.5 text-xs" [class.text-green-600]="tieneLongitud()" [class.text-gray-400]="!tieneLongitud()">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    @if (tieneLongitud()) {
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                    } @else {
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    }
                  </svg>
                  <span>{{ 'auth.register.minChars' | trans }}</span>
                </div>
                <div class="flex items-center gap-1.5 text-xs" [class.text-green-600]="tieneMayuscula()" [class.text-gray-400]="!tieneMayuscula()">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    @if (tieneMayuscula()) {
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                    } @else {
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    }
                  </svg>
                  <span>{{ 'auth.register.oneUppercase' | trans }}</span>
                </div>
                <div class="flex items-center gap-1.5 text-xs" [class.text-green-600]="tieneNumero()" [class.text-gray-400]="!tieneNumero()">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    @if (tieneNumero()) {
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                    } @else {
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    }
                  </svg>
                  <span>{{ 'auth.register.oneNumber' | trans }}</span>
                </div>
                <div class="flex items-center gap-1.5 text-xs" [class.text-green-600]="tieneEspecial()" [class.text-gray-400]="!tieneEspecial()">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    @if (tieneEspecial()) {
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                    } @else {
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    }
                  </svg>
                  <span>{{ 'auth.register.oneSpecial' | trans }}</span>
                </div>
              </div>
            }
          </div>

          <div>
            <label for="confirmarPassword" class="block text-sm font-medium text-gray-700 mb-1">{{ 'auth.register.confirmPassword' | trans }}</label>
            <div class="relative">
              <input
                id="confirmarPassword"
                [type]="mostrarConfirmar() ? 'text' : 'password'"
                [(ngModel)]="confirmarPassword"
                name="confirmarPassword"
                required
                minlength="8"
                autocomplete="new-password"
                class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent pr-12"
                [class.border-red-400]="confirmarPassword && password !== confirmarPassword"
                [class.border-green-400]="confirmarPassword && password === confirmarPassword"
                [class.border-gray-300]="!confirmarPassword"
                placeholder="••••••••"
              />
              <button
                type="button"
                (click)="alternarMostrarConfirmar()"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer bg-transparent border-none"
                [attr.aria-label]="mostrarConfirmar() ? ('auth.register.hidePassword' | trans) : ('auth.register.showPassword' | trans)"
              >
                <app-password-toggle [visible]="mostrarConfirmar()" />
              </button>
            </div>
            @if (confirmarPassword && password !== confirmarPassword) {
              <p class="text-xs text-red-500 mt-1">{{ 'auth.register.passwordsMismatch' | trans }}</p>
            }
          </div>

          <div class="flex items-start gap-2">
            <input
              id="acepta-terminos"
              type="checkbox"
              [(ngModel)]="aceptaTerminos"
              name="aceptaTerminos"
              required
              class="w-4 h-4 mt-0.5 rounded border-gray-300 text-blue-600"
            />
            <label for="acepta-terminos" class="text-sm text-gray-600">
              {{ 'auth.register.acceptTerms' | trans }} <a href="#" class="text-blue-600 hover:text-blue-700 underline">{{ 'auth.register.termsAndConditions' | trans }}</a>
              y la <a href="#" class="text-blue-600 hover:text-blue-700 underline">{{ 'auth.register.privacyPolicy' | trans }}</a>
            </label>
          </div>

          @if (error()) {
            <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">
              {{ error() }}
            </div>
          }

          <button
            type="submit"
            [disabled]="!formularioRegistro.valid || cargando() || password !== confirmarPassword || !aceptaTerminos"
            class="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors cursor-pointer border-none"
          >
            @if (cargando()) {
              <span class="flex items-center justify-center">
                <svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                {{ 'auth.register.submitting' | trans }}
              </span>
            } @else {
              {{ 'auth.register.submit' | trans }}
            }
          </button>
        </form>

        <div class="mt-6 text-center text-sm text-gray-600">
          {{ 'auth.register.hasAccount' | trans }}
          <a routerLink="/auth" class="text-blue-600 hover:text-blue-700 font-medium">{{ 'auth.register.login' | trans }}</a>
        </div>
      </div>
    </div>
  `,
})
export class RegisterComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  constructor() {
    inject(SeoService).set({ title: 'Registro', description: 'Crea tu cuenta en la tienda.' });
  }

  nombre = '';
  apellido = '';
  email = '';
  telefono = '';
  password = '';
  confirmarPassword = '';
  aceptaTerminos = false;
  mostrarPassword = signal(false);
  mostrarConfirmar = signal(false);
  cargando = signal(false);
  error = signal<string | null>(null);
  emailTocado = signal(false);
  telefonoTocado = signal(false);

  readonly fortaleza = computed(() => {
    const p = this.password;
    if (!p) return { nivel: 0, texto: '', color: 'bg-gray-200', textColor: 'text-gray-400' };

    let puntos = 0;
    if (p.length >= 8) puntos++;
    if (/[A-Z]/.test(p)) puntos++;
    if (/[0-9]/.test(p)) puntos++;
    if (/[^A-Za-z0-9]/.test(p)) puntos++;

    if (puntos <= 1) return { nivel: 1, texto: this.t.translate('auth.register.strengthWeak'), color: 'bg-red-500', textColor: 'text-red-500' };
    if (puntos === 2) return { nivel: 2, texto: this.t.translate('auth.register.strengthFair'), color: 'bg-orange-500', textColor: 'text-orange-500' };
    if (puntos === 3) return { nivel: 3, texto: this.t.translate('auth.register.strengthGood'), color: 'bg-yellow-500', textColor: 'text-yellow-600' };
    return { nivel: 4, texto: this.t.translate('auth.register.strengthStrong'), color: 'bg-green-500', textColor: 'text-green-600' };
  });

  tieneLongitud(): boolean { return this.password.length >= 8; }
  tieneMayuscula(): boolean { return /[A-Z]/.test(this.password); }
  tieneNumero(): boolean { return /[0-9]/.test(this.password); }
  tieneEspecial(): boolean { return /[^A-Za-z0-9]/.test(this.password); }

  emailValido(): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email);
  }

  telefonoValido(): boolean {
    const limpio = this.telefono.replace(/[\s\-()]/g, '');
    return /^\+?\d{8,15}$/.test(limpio);
  }

  alternarMostrarPassword(): void {
    this.mostrarPassword.update(v => !v);
  }

  alternarMostrarConfirmar(): void {
    this.mostrarConfirmar.update(v => !v);
  }

  async alEnviar(): Promise<void> {
    if (!this.nombre || !this.email || !this.password || !this.telefono) {
      this.error.set(this.t.translate('auth.register.errorRequiredFields'));
      return;
    }

    if (!this.emailValido()) {
      this.error.set(this.t.translate('auth.register.errorInvalidEmail'));
      return;
    }

    if (!this.telefonoValido()) {
      this.error.set(this.t.translate('auth.register.errorInvalidPhone'));
      return;
    }

    if (this.password !== this.confirmarPassword) {
      this.error.set(this.t.translate('auth.register.errorPasswordMismatch'));
      return;
    }

    if (this.password.length < 8) {
      this.error.set(this.t.translate('auth.register.errorPasswordMinLength'));
      return;
    }

    if (!this.aceptaTerminos) {
      this.error.set(this.t.translate('auth.register.errorMustAcceptTerms'));
      return;
    }

    this.cargando.set(true);
    this.error.set(null);

    try {
      await this.authService.registro(this.nombre, this.email, this.password, this.apellido, this.telefono);
      this.toastr.exito(this.t.translate('auth.register.success'));
      await this.router.navigate(['/catalog']);
    } catch (err: any) {
      this.error.set(err?.message || this.t.translate('auth.register.errorRegister'));
    } finally {
      this.cargando.set(false);
    }
  }
}
