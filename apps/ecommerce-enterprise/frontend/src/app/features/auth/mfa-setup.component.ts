import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { TransPipe, TranslationService } from '../../core/i18n';
import { QrCodeComponent } from '../../shared/components/qr-code/qr-code.component';

@Component({
  selector: 'app-mfa-setup',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TransPipe, QrCodeComponent],
  template: `
    <div class="bg-white rounded-lg shadow p-6">
      <h2 class="text-lg font-semibold text-gray-800 mb-4">{{ 'auth.mfa.setupTitle' | trans }}</h2>

      @if (!mfaActivo() && !configurando() && !uriQr()) {
        <div class="text-center py-4">
          <div class="mx-auto w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-3">
            <svg class="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <p class="text-gray-600 mb-4">{{ 'auth.mfa.setupDescription' | trans }}</p>
          <button
            (click)="iniciarConfiguracion()"
            class="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-6 rounded-lg transition-colors cursor-pointer border-none"
          >
            {{ 'auth.mfa.setupButton' | trans }}
          </button>
        </div>
      }

      @if (uriQr() && !mfaActivo()) {
        <div class="space-y-4">
          <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <p class="text-sm text-blue-800 mb-3">{{ 'auth.mfa.qrInstructions' | trans }}</p>
            <div class="bg-white rounded-lg p-4 flex flex-col items-center">
              <app-qr-code [data]="uriQr()!" [size]="200" />
              <div class="mt-3 text-center w-full">
                <p class="text-xs text-gray-500 font-mono break-all select-all bg-gray-50 p-2 rounded border">{{ base32Secret() }}</p>
                <p class="text-xs text-gray-400 mt-1">{{ 'auth.mfa.manualEntry' | trans }}</p>
              </div>
            </div>
          </div>

          <form (ngSubmit)="activarMfa()" #formulario="ngForm" class="space-y-3">
            <div>
              <label for="setupCode" class="block text-sm font-medium text-gray-700 mb-1">
                {{ 'auth.mfa.enterCode' | trans }}
              </label>
              <input
                id="setupCode"
                type="text"
                [(ngModel)]="codigoVerificacion"
                name="setupCode"
                required
                maxlength="6"
                pattern="[0-9]{6}"
                inputmode="numeric"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center text-xl tracking-[0.3em] font-mono"
                placeholder="000000"
              />
            </div>

            @if (error()) {
              <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">
                {{ error() }}
              </div>
            }

            <div class="flex gap-3">
              <button
                type="submit"
                [disabled]="cargando() || codigoVerificacion.length !== 6"
                class="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors cursor-pointer border-none"
              >
                @if (cargando()) {
                  {{ 'auth.mfa.activating' | trans }}
                } @else {
                  {{ 'auth.mfa.activate' | trans }}
                }
              </button>
              <button
                type="button"
                (click)="cancelarConfiguracion()"
                class="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer bg-white"
              >
                {{ 'auth.mfa.cancel' | trans }}
              </button>
            </div>
          </form>
        </div>
      }

      @if (mfaActivo()) {
        <div class="text-center py-4">
          <div class="mx-auto w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mb-3">
            <svg class="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <p class="text-green-700 font-medium mb-1">{{ 'auth.mfa.enabled' | trans }}</p>
          <p class="text-sm text-gray-500 mb-4">{{ 'auth.mfa.enabledDescription' | trans }}</p>
          <button
            (click)="desactivarMfa()"
            [disabled]="cargando()"
            class="bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-medium py-2 px-6 rounded-lg transition-colors cursor-pointer border-none text-sm"
          >
            @if (cargando()) {
              {{ 'auth.mfa.disabling' | trans }}
            } @else {
              {{ 'auth.mfa.disable' | trans }}
            }
          </button>
        </div>
      }
    </div>
  `,
})
export class MfaSetupComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly toastr = inject(ToastrService);
  private readonly t = inject(TranslationService);

  mfaActivo = signal(false);
  configurando = signal(false);
  uriQr = signal<string | null>(null);
  base32Secret = signal('');
  codigoVerificacion = '';
  cargando = signal(false);
  error = signal<string | null>(null);

  ngOnInit(): void {
    this.mfaActivo.set(this.authService.usuario()?.mfaEnabled ?? false);
  }

  async iniciarConfiguracion(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const result = await this.authService.setupMfa();
      this.uriQr.set(result.uri);
      this.base32Secret.set(result.base32);
      this.configurando.set(true);
    } catch (err: any) {
      this.error.set(err?.message || this.t.translate('auth.mfa.errorSetup'));
    } finally {
      this.cargando.set(false);
    }
  }

  async activarMfa(): Promise<void> {
    if (this.codigoVerificacion.length !== 6) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      await this.authService.activarMfa(this.codigoVerificacion);
      this.mfaActivo.set(true);
      this.configurando.set(false);
      this.uriQr.set(null);
      this.toastr.exito(this.t.translate('auth.mfa.activateSuccess'));
    } catch (err: any) {
      this.error.set(err?.message || this.t.translate('auth.mfa.errorInvalidCode'));
    } finally {
      this.cargando.set(false);
    }
  }

  async desactivarMfa(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      await this.authService.desactivarMfa();
      this.mfaActivo.set(false);
      this.toastr.exito(this.t.translate('auth.mfa.disableSuccess'));
    } catch (err: any) {
      this.error.set(err?.message || this.t.translate('auth.mfa.errorDisable'));
    } finally {
      this.cargando.set(false);
    }
  }

  cancelarConfiguracion(): void {
    this.configurando.set(false);
    this.uriQr.set(null);
    this.base32Secret.set('');
    this.codigoVerificacion = '';
    this.error.set(null);
  }
}
