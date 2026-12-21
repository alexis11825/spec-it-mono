import { Injectable, signal, computed, effect, inject, PLATFORM_ID } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { environment } from '@environments/environment';
import { IUsuario, IRespuestaAuth } from '../interfaces';

type Usuario = IUsuario;
type AuthRespuesta = IRespuestaAuth;

/**
 * Servicio de autenticación basado en Signals.
 * Gestiona JWT vía cookies httpOnly (backend) y estado del usuario.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly _usuario = signal<Usuario | null>(null);
  private readonly _cargando = signal(false);
  private perfilIntentado = false;
  private readonly _loginInProgress = signal(false);

  // Las cookies de sesión son httpOnly (no legibles desde JS); este hint indica
  // si en este navegador hubo un login previo, para decidir si sondear /auth/profile.
  private readonly sessionHintKey = 'ecommerce.auth.sessionHint';

  readonly usuario = this._usuario.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  readonly autenticado = computed(() => this._usuario() !== null);

  public readonly apiUrl = environment.apiUrl;
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  constructor() {
    effect(() => {
      // Skip profile restoration while login is in progress to avoid 401 before cookies are set
      if (this._loginInProgress()) {
        return;
      }
      if (this.isBrowser && !this._usuario() && !this.perfilIntentado) {
        // Si hay sesión persistida (hint localStorage) y no hay usuario en memoria,
        // refrescar primero el token para evitar 401 al consultar /auth/profile
        // con la cookie antigua o expirada. Si el refresh falla, cerrar sesión
        // y borrar el hint para evitar reintentos.
        if (this.tieneSesionPersistida()) {
          this.perfilIntentado = true;
          this.refrescarToken().then(() => {
            // Si después del refresh ya hay usuario, no hace falta obtener perfil
            // Si no, cerrarSesion ya se encargó de limpiar todo
          }).catch(() => {
            // refresh fallido: ya llama a cerrarSesion() internamente, que limpia el hint
            this._usuario.set(null);
          });
        }
      }
    });
  }

  /** true si en este navegador hubo un login previo (hint local) */
  tieneSesionPersistida(): boolean {
    if (!this.isBrowser) return false;
    try {
      return window.localStorage.getItem(this.sessionHintKey) === '1';
    } catch {
      return false;
    }
  }

  private marcarSesionPersistida(): void {
    if (!this.isBrowser) return;
    try {
      window.localStorage.setItem(this.sessionHintKey, '1');
    } catch {
      // localStorage no disponible: sin restauración automática de sesión
    }
  }

  private limpiarSesionPersistida(): void {
    if (!this.isBrowser) return;
    try {
      window.localStorage.removeItem(this.sessionHintKey);
    } catch {
      // ignorar
    }
  }

  /** Iniciar sesión con email y contraseña */
  async login(email: string, password: string): Promise<void> {
    this._cargando.set(true);
    this._loginInProgress.set(true);
    try {
      const resp = await firstValueFrom(this.http.post<{ usuario: Usuario; mfaRequerido?: boolean }>(`${this.apiUrl}/auth/login`, { email, password }, { withCredentials: true }));
      if (resp?.mfaRequerido) {
        this.router.navigate(['/auth/mfa-verify'], { queryParams: { returnUrl: '/catalog' } });
        return;
      }
      if (resp?.usuario) {
        this._usuario.set(resp.usuario);
        this.marcarSesionPersistida();
        this.router.navigate(['/catalog']);
      }
    } catch (error) {
      console.error('Error al iniciar sesión', error);
      throw error;
    } finally {
      this._cargando.set(false);
      this._loginInProgress.set(false);
    }
  }

  /** Verificar código MFA y completar login */
  async verificarMfa(code: string): Promise<void> {
    this._loginInProgress.set(true);
    try {
      const resp = await firstValueFrom(this.http.post<{ usuario:Usuario }>(`${this.apiUrl}/auth/mfa/verify`, { code }, { withCredentials: true }));
      if (resp?.usuario) {
        this._usuario.set(resp.usuario);
        this.marcarSesionPersistida();
      }
    } finally {
      this._loginInProgress.set(false);
    }
  }

  /** Configurar MFA — genera secreto TOTP */
  async setupMfa(): Promise<{ uri: string; base32: string }> {
    return firstValueFrom(this.http.post<{ uri: string; base32: string }>(`${this.apiUrl}/auth/mfa/setup`, {}, { withCredentials: true }));
  }

  /** Activar MFA tras verificar código */
  async activarMfa(code: string): Promise<void> {
    await firstValueFrom(this.http.post(`${this.apiUrl}/auth/mfa/enable`, { code }, { withCredentials: true }));
    const user = this._usuario();
    if (user) {
      this._usuario.set({ ...user, mfaEnabled: true } as any);
    }
  }

  /** Desactivar MFA */
  async desactivarMfa(): Promise<void> {
    await firstValueFrom(this.http.post(`${this.apiUrl}/auth/mfa/disable`, {}, { withCredentials: true }));
    const user = this._usuario();
    if (user) {
      this._usuario.set({ ...user, mfaEnabled: false } as any);
    }
  }

  /** Registrar un nuevo usuario */
  async registro(nombre: string, email: string, password: string, apellido?: string, telefono?: string): Promise<void> {
    this._cargando.set(true);
    try {
      const body: Record<string, string> = { nombre, email, password };
      if (apellido) body['apellido'] = apellido;
      if (telefono) body['telefono'] = telefono;
      await firstValueFrom(this.http.post<{ mensaje: string; email: string }>(`${this.apiUrl}/auth/register`, body, { withCredentials: true }));
      this.router.navigate(['/auth/verify'], { queryParams: { email } });
    } catch (error) {
      console.error('Error al registrarse', error);
      throw error;
    } finally {
      this._cargando.set(false);
    }
  }

  /** Verificar email con token de activación */
  async verificarEmail(token: string): Promise<{ mensaje: string }> {
    return firstValueFrom(this.http.get<{ mensaje: string }>(`${this.apiUrl}/auth/verify`, { params: { token }, withCredentials: true }));
  }

  /** Reenviar email de verificación */
  async reenviarVerificacion(email: string): Promise<{ mensaje: string }> {
    return firstValueFrom(this.http.post<{ mensaje: string }>(`${this.apiUrl}/auth/resend-verification`, { email }, { withCredentials: true }));
  }

  /** Validar el token de una invitación al panel antes de mostrar el formulario */
  async validarInvitacion(token: string): Promise<{ valido: boolean; nombre: string; email: string }> {
    return firstValueFrom(
      this.http.get<{ valido: boolean; nombre: string; email: string }>(`${this.apiUrl}/auth/invitacion`, {
        params: { token },
        withCredentials: true,
      }),
    );
  }

  /** Aceptar la invitación definiendo la contraseña de la cuenta */
  async aceptarInvitacion(token: string, password: string): Promise<{ mensaje: string }> {
    return firstValueFrom(
      this.http.post<{ mensaje: string }>(`${this.apiUrl}/auth/invitacion`, { token, password }, { withCredentials: true }),
    );
  }

  /** Cerrar sesión — revoca tokens en el backend y limpia estado local */
  cerrarSesion(): void {
    this._usuario.set(null);
    this.perfilIntentado = false;
    this.limpiarSesionPersistida();
    firstValueFrom(this.http.post(`${this.apiUrl}/auth/logout`, {}, { withCredentials: true })).catch(() => {
      // El estado local ya está limpio: si el backend falla, no bloqueamos la salida
    });
    this.router.navigate(['/auth']);
  }

  /** Refrescar token usando la cookie httpOnly */
  async refrescarToken(): Promise<void> {
    try {
      const resp = await firstValueFrom(this.http.post<{ usuario: Usuario }>(`${this.apiUrl}/auth/refresh`, {}, { withCredentials: true }));
      if (resp?.usuario) {
        this._usuario.set(resp.usuario);
      }
    } catch {
      this.cerrarSesion();
    }
  }

  /** Solicitar recuperación de contraseña */
  async forgotPassword(email: string): Promise<void> {
    await firstValueFrom(this.http.post(`${this.apiUrl}/auth/forgot-password`, { email }, { withCredentials: true }));
  }

  /** Restablecer contraseña con token */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    await firstValueFrom(this.http.post(`${this.apiUrl}/auth/reset-password`, { token, newPassword }, { withCredentials: true }));
  }

  /** Obtener perfil del usuario autenticado */
  async obtenerPerfil(): Promise<void> {
    try {
      const usuario = await firstValueFrom(this.http.get<Usuario>(`${this.apiUrl}/auth/profile`, { withCredentials: true }));
      if (usuario) {
        this._usuario.set(usuario);
      }
    } catch {
      this._usuario.set(null);
    }
  }
}
