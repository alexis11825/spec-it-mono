import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ToastrService } from '../../core/services/toastr.service';
import { UserProfileService } from '../../core/services/user-profile.service';
import { AuthService } from '../../core/services/auth.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { MfaSetupComponent } from '../auth/mfa-setup.component';

@Component({
  selector: 'app-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ReactiveFormsModule, TransPipe, MfaSetupComponent],
  template: `
    <div class="max-w-2xl mx-auto py-8">
      <h1 class="text-3xl font-bold mb-8">{{ 'settings.title' | trans }}</h1>

      <!-- Notificaciones -->
      <div class="bg-white rounded-lg shadow-md p-6 space-y-6" [formGroup]="settingsForm">
        <div>
          <h2 class="text-xl font-bold mb-4">{{ 'settings.notifications' | trans }}</h2>
          <div class="space-y-3">
            <label class="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" formControlName="notificacionesEmail" class="w-4 h-4" />
              <span>{{ 'settings.emailNotifications' | trans }}</span>
            </label>
            <label class="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" formControlName="notificacionesOrdenes" class="w-4 h-4" />
              <span>{{ 'settings.orderUpdates' | trans }}</span>
            </label>
          </div>
        </div>

        <!-- Preferencias -->
        <div class="border-t pt-6">
          <h2 class="text-xl font-bold mb-4">{{ 'settings.preferences' | trans }}</h2>
          <div class="space-y-4">
            <div>
              <label for="settings-moneda" class="block text-sm font-medium mb-2">{{ 'settings.preferredCurrency' | trans }}</label>
              <select id="settings-moneda" formControlName="monedaPreferida"
                class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent">
                <option value="CUP">CUP - Peso cubano</option>
                <option value="MLC">MLC - Moneda libremente convertible</option>
                <option value="USD">USD - Dólar estadounidense</option>
              </select>
            </div>
            <div>
              <label for="settings-idioma" class="block text-sm font-medium mb-2">{{ 'settings.language' | trans }}</label>
              <select id="settings-idioma" formControlName="idiomaPreferido"
                class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent">
                <option value="es">Español</option>
                <option value="en">English</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Seguridad -->
        <div class="border-t pt-6">
          <h2 class="text-xl font-bold mb-4">{{ 'settings.security' | trans }}</h2>

          <!-- MFA / Autenticación en dos pasos -->
          <div class="mb-6">
            <app-mfa-setup />
          </div>

          @if (!mostrarFormPassword()) {
            <button (click)="mostrarFormPassword.set(true)"
              class="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 cursor-pointer border-none font-medium">
              {{ 'settings.changePassword' | trans }}
            </button>
          } @else {
            <form [formGroup]="passwordForm" class="space-y-3 border rounded-lg p-4 bg-gray-50">
              <h3 class="font-semibold">{{ 'settings.changePassword' | trans }}</h3>
              <div>
                <label for="password-actual" class="block text-sm font-medium mb-1">{{ 'settings.currentPassword' | trans }}</label>
                <input id="password-actual" type="password" formControlName="passwordActual"
                  class="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm" />
                @if (passwordForm.get('passwordActual')?.invalid && passwordForm.get('passwordActual')?.touched) {
                  <p class="text-red-500 text-xs mt-1">{{ 'settings.enterCurrentPassword' | trans }}</p>
                }
              </div>
              <div>
                <label for="password-nueva" class="block text-sm font-medium mb-1">{{ 'settings.newPassword' | trans }}</label>
                <input id="password-nueva" type="password" formControlName="passwordNueva"
                  class="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm" />
                @if (passwordForm.get('passwordNueva')?.invalid && passwordForm.get('passwordNueva')?.touched) {
                  <p class="text-red-500 text-xs mt-1">{{ 'settings.minChars' | trans }}</p>
                }
              </div>
              <div>
                <label for="password-confirmar" class="block text-sm font-medium mb-1">{{ 'settings.confirmNewPassword' | trans }}</label>
                <input id="password-confirmar" type="password" formControlName="passwordConfirmar"
                  class="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm" />
                @if (passwordForm.errors?.['mismatch'] && passwordForm.get('passwordConfirmar')?.touched) {
                  <p class="text-red-500 text-xs mt-1">{{ 'settings.passwordsMismatch' | trans }}</p>
                }
              </div>
              @if (passwordError()) {
                <p class="text-red-600 text-sm">{{ passwordError() }}</p>
              }
              <div class="flex gap-2">
                <button type="button" (click)="cambiarPassword()" [disabled]="guardandoPassword()"
                  class="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 cursor-pointer border-none text-sm font-medium">
                  @if (guardandoPassword()) { {{ 'settings.changing' | trans }} } @else { {{ 'settings.confirm' | trans }} }
                </button>
                <button type="button" (click)="cancelarCambioPassword()"
                  class="bg-gray-200 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300 cursor-pointer border-none text-sm font-medium">
                  {{ 'settings.cancel' | trans }}
                </button>
              </div>
            </form>
          }
        </div>

        <!-- Zona de peligro -->
        <div class="border-t border-red-200 pt-6">
          <h2 class="text-xl font-bold mb-4 text-red-600">{{ 'settings.dangerZone' | trans }}</h2>
          <p class="text-sm text-gray-600 mb-3">{{ 'settings.deleteAccountInfo' | trans }}</p>
          @if (!mostrarConfirmarEliminar()) {
            <button (click)="mostrarConfirmarEliminar.set(true)"
              class="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700 cursor-pointer border-none font-medium">
              {{ 'settings.deleteAccount' | trans }}
            </button>
          } @else {
            <div class="border border-red-300 rounded-lg p-4 bg-red-50">
              <p class="text-red-700 font-medium mb-3">{{ 'settings.deleteConfirmMessage' | trans }}</p>
              <div class="flex gap-2">
                <button (click)="eliminarCuenta()" [disabled]="eliminando()"
                  class="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 disabled:bg-gray-400 cursor-pointer border-none text-sm font-medium">
                  @if (eliminando()) { {{ 'settings.deleting' | trans }} } @else { {{ 'settings.yesDeleteAccount' | trans }} }
                </button>
                <button (click)="mostrarConfirmarEliminar.set(false)"
                  class="bg-gray-200 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300 cursor-pointer border-none text-sm font-medium">
                  {{ 'settings.cancel' | trans }}
                </button>
              </div>
            </div>
          }
        </div>

        <!-- Guardar -->
        <div class="border-t pt-6">
          <button (click)="guardarConfiguracion()" [disabled]="guardando()"
            class="w-full bg-blue-600 text-white py-2.5 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 cursor-pointer border-none font-medium">
            @if (guardando()) { {{ 'settings.saving' | trans }} } @else { {{ 'settings.saveSettings' | trans }} }
          </button>
        </div>
      </div>
    </div>
  `,
})
export class SettingsComponent {
  private readonly toastr = inject(ToastrService);
  readonly authService = inject(AuthService);
  private readonly profileService = inject(UserProfileService);
  private readonly fb = inject(FormBuilder);
  private readonly t = inject(TranslationService);

  readonly settingsForm = this.fb.group({
    notificacionesEmail: [this.authService.usuario()?.notificacionesEmail ?? true],
    notificacionesOrdenes: [this.authService.usuario()?.notificacionesOrdenes ?? true],
    monedaPreferida: [this.authService.usuario()?.monedaPreferida || 'CUP'],
    idiomaPreferido: [this.authService.usuario()?.idiomaPreferido || 'es'],
  });

  readonly passwordForm = this.fb.group({
    passwordActual: ['', Validators.required],
    passwordNueva: ['', [Validators.required, Validators.minLength(6)]],
    passwordConfirmar: ['', Validators.required],
  }, { validators: (fg) => fg.value.passwordNueva === fg.value.passwordConfirmar ? null : { mismatch: true } });

  readonly guardando = signal(false);
  readonly mostrarFormPassword = signal(false);
  readonly guardandoPassword = signal(false);
  readonly passwordError = signal<string | null>(null);
  readonly mostrarConfirmarEliminar = signal(false);
  readonly eliminando = signal(false);

  async guardarConfiguracion(): Promise<void> {
    this.guardando.set(true);
    const userId = this.authService.usuario()?.id;
    try {
      await this.profileService.actualizarPerfil(userId!, this.settingsForm.value as any);
      this.toastr.exito(this.t.translate('settings.settingsSaved'));
    } catch {
      this.toastr.error(this.t.translate('settings.saveError'));
    } finally {
      this.guardando.set(false);
    }
  }

  cancelarCambioPassword(): void {
    this.mostrarFormPassword.set(false);
    this.passwordForm.reset();
    this.passwordError.set(null);
  }

  async cambiarPassword(): Promise<void> {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    this.guardandoPassword.set(true);
    this.passwordError.set(null);
    const userId = this.authService.usuario()?.id;
    try {
      await this.profileService.cambiarPassword(
        userId!,
        this.passwordForm.value.passwordActual!,
        this.passwordForm.value.passwordNueva!,
      );
      this.toastr.exito(this.t.translate('settings.passwordUpdated'));
      this.mostrarFormPassword.set(false);
    } catch (err: any) {
      const msg = err?.error?.message || this.t.translate('settings.passwordChangeError');
      this.passwordError.set(msg);
    } finally {
      this.guardandoPassword.set(false);
    }
  }

  async eliminarCuenta(): Promise<void> {
    this.eliminando.set(true);
    const userId = this.authService.usuario()?.id;
    try {
      await this.profileService.eliminarCuenta(userId!);
      this.toastr.exito(this.t.translate('settings.accountDeleted'));
      this.authService.cerrarSesion();
    } catch {
      this.toastr.error(this.t.translate('settings.deleteAccountError'));
    } finally {
      this.eliminando.set(false);
    }
  }
}
