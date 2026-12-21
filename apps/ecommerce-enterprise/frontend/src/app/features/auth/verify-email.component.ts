import { Component, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { SeoService } from '../../core/services/seo.service';
import { TransPipe, TranslationService } from '../../core/i18n';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [RouterLink, TransPipe],
  template: `
    <div class="min-h-[60vh] flex items-center justify-center py-8">
      <div class="bg-white rounded-lg shadow-lg p-8 w-full max-w-md text-center">

        @if (pendiente()) {
          <div class="flex flex-col items-center gap-4">
            <div class="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center">
              <svg class="w-8 h-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h1 class="text-2xl font-bold text-gray-800">{{ 'auth.verifyPending.title' | trans }}</h1>
            <p class="text-gray-600">{{ 'auth.verifyPending.message' | trans }}</p>
            @if (email) {
              <p class="text-sm text-gray-500 font-medium">{{ email }}</p>
            }
            <button (click)="reenviar()"
                    [disabled]="reenviando()"
                    class="mt-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-6 rounded-lg transition-colors cursor-pointer border-none">
              @if (reenviando()) {
                {{ 'auth.verifyPending.resending' | trans }}
              } @else {
                {{ 'auth.verifyPending.resend' | trans }}
              }
            </button>
            @if (reenvioExitoso()) {
              <p class="text-green-600 text-sm">{{ 'auth.verifyPending.resentSuccess' | trans }}</p>
            }
            <a routerLink="/auth" class="text-blue-600 hover:text-blue-700 text-sm mt-2">
              {{ 'auth.verifyPending.backToLogin' | trans }}
            </a>
          </div>
        }

        @if (verificando()) {
          <div class="flex flex-col items-center gap-4">
            <svg class="animate-spin h-12 w-12 text-blue-600" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <p class="text-gray-600">{{ 'auth.verify.verifying' | trans }}</p>
          </div>
        }

        @if (exitoso()) {
          <div class="flex flex-col items-center gap-4">
            <div class="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
              <svg class="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h1 class="text-2xl font-bold text-gray-800">{{ 'auth.verify.successTitle' | trans }}</h1>
            <p class="text-gray-600">{{ 'auth.verify.successMessage' | trans }}</p>
            <a routerLink="/auth"
               class="mt-4 inline-block bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-6 rounded-lg transition-colors">
              {{ 'auth.verify.goLogin' | trans }}
            </a>
          </div>
        }

        @if (errorMsg()) {
          <div class="flex flex-col items-center gap-4">
            <div class="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
              <svg class="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <h1 class="text-2xl font-bold text-gray-800">{{ 'auth.verify.errorTitle' | trans }}</h1>
            <p class="text-gray-600">{{ errorMsg() }}</p>
            <a routerLink="/auth" class="text-blue-600 hover:text-blue-700 text-sm mt-2">
              {{ 'auth.verify.backToLogin' | trans }}
            </a>
          </div>
        }

      </div>
    </div>
  `,
})
export class VerifyEmailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly t = inject(TranslationService);

  pendiente = signal(false);
  verificando = signal(false);
  exitoso = signal(false);
  errorMsg = signal<string | null>(null);
  reenviando = signal(false);
  reenvioExitoso = signal(false);
  email = '';

  constructor() {
    inject(SeoService).set({ title: 'Verificar email', description: 'Verifica tu cuenta de email.' });
  }

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token');
    this.email = this.route.snapshot.queryParamMap.get('email') || '';

    if (token) {
      this.verificar(token);
    } else {
      this.pendiente.set(true);
    }
  }

  async verificar(token: string): Promise<void> {
    this.verificando.set(true);
    try {
      await this.authService.verificarEmail(token);
      this.verificando.set(false);
      this.exitoso.set(true);
    } catch (err: any) {
      this.verificando.set(false);
      this.errorMsg.set(err?.message || this.t.translate('auth.verify.invalidToken'));
    }
  }

  async reenviar(): Promise<void> {
    if (!this.email) return;
    this.reenviando.set(true);
    this.reenvioExitoso.set(false);
    try {
      await this.authService.reenviarVerificacion(this.email);
      this.reenvioExitoso.set(true);
    } catch {
      // silencioso
    } finally {
      this.reenviando.set(false);
    }
  }
}
