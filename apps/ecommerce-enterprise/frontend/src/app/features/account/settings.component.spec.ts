import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { SettingsComponent } from './settings.component';
import { AuthService } from '../../core/services/auth.service';
import { UserProfileService } from '../../core/services/user-profile.service';
import { ToastrService } from '../../core/services/toastr.service';
import { TranslationService } from '../../core/i18n';
import { IUsuario } from '../../core/interfaces';

describe('SettingsComponent', () => {
  let component: SettingsComponent;

  const mockUsuario: IUsuario = {
    id: 1,
    email: 'test@correo.com',
    nombre: 'Alexis',
    rol: 'customer',
    mfaEnabled: false,
    monedaPreferida: 'CUP',
    idiomaPreferido: 'es',
    notificacionesEmail: true,
    notificacionesOrdenes: true,
  };

  const authServiceMock = {
    usuario: signal<IUsuario | null>(mockUsuario),
    cerrarSesion: jest.fn(),
    setupMfa: jest.fn(),
    activarMfa: jest.fn(),
    desactivarMfa: jest.fn(),
  };

  const profileServiceMock = {
    actualizarPerfil: jest.fn(),
    cambiarPassword: jest.fn(),
    eliminarCuenta: jest.fn(),
  };

  const toastrMock = {
    exito: jest.fn(),
    error: jest.fn(),
    advertencia: jest.fn(),
    info: jest.fn(),
  };

  const translationMock = {
    translate: jest.fn((key: string) => key),
    locale: signal('es-CU'),
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        SettingsComponent,
        FormBuilder,
        { provide: AuthService, useValue: authServiceMock },
        { provide: UserProfileService, useValue: profileServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: TranslationService, useValue: translationMock },
      ],
    });

    component = TestBed.inject(SettingsComponent);
  });

  afterEach(() => {
    jest.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('settingsForm debe inicializarse con valores del usuario', () => {
    expect(component.settingsForm.get('notificacionesEmail')?.value).toBe(true);
    expect(component.settingsForm.get('notificacionesOrdenes')?.value).toBe(true);
    expect(component.settingsForm.get('monedaPreferida')?.value).toBe('CUP');
    expect(component.settingsForm.get('idiomaPreferido')?.value).toBe('es');
  });

  it('passwordForm debe estar vacío inicialmente', () => {
    expect(component.passwordForm.get('passwordActual')?.value).toBe('');
    expect(component.passwordForm.get('passwordNueva')?.value).toBe('');
    expect(component.passwordForm.get('passwordConfirmar')?.value).toBe('');
  });

  describe('guardarConfiguracion', () => {
    it('debe llamar actualizarPerfil y mostrar éxito', async () => {
      profileServiceMock.actualizarPerfil.mockResolvedValue({});

      await component.guardarConfiguracion();

      expect(profileServiceMock.actualizarPerfil).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          notificacionesEmail: true,
          monedaPreferida: 'CUP',
        }),
      );
      expect(toastrMock.exito).toHaveBeenCalled();
    });

    it('debe mostrar error si falla', async () => {
      profileServiceMock.actualizarPerfil.mockRejectedValue(new Error('fail'));

      await component.guardarConfiguracion();

      expect(toastrMock.error).toHaveBeenCalled();
    });

    it('debe restablecer guardando a false después', async () => {
      profileServiceMock.actualizarPerfil.mockResolvedValue({});

      await component.guardarConfiguracion();

      expect(component.guardando()).toBe(false);
    });
  });

  describe('cancelarCambioPassword', () => {
    it('debe ocultar formulario, resetear form y limpiar error', () => {
      component.mostrarFormPassword.set(true);
      component.passwordError.set('error previo');
      component.cancelarCambioPassword();

      expect(component.mostrarFormPassword()).toBe(false);
      expect(component.passwordError()).toBeNull();
    });
  });

  describe('cambiarPassword', () => {
    it('no debe proceder si el formulario es inválido', async () => {
      component.passwordForm.get('passwordActual')?.setValue('');
      component.passwordForm.get('passwordNueva')?.setValue('');
      component.passwordForm.get('passwordConfirmar')?.setValue('');

      await component.cambiarPassword();

      expect(profileServiceMock.actualizarPerfil).not.toHaveBeenCalled();
    });

    it('debe llamar cambiarPassword con las contraseñas', async () => {
      profileServiceMock.cambiarPassword.mockResolvedValue({});
      component.passwordForm.get('passwordActual')?.setValue('vieja123');
      component.passwordForm.get('passwordNueva')?.setValue('nueva456');
      component.passwordForm.get('passwordConfirmar')?.setValue('nueva456');

      await component.cambiarPassword();

      expect(profileServiceMock.cambiarPassword).toHaveBeenCalledWith(
        1,
        'vieja123',
        'nueva456',
      );
      expect(toastrMock.exito).toHaveBeenCalled();
      expect(component.mostrarFormPassword()).toBe(false);
    });

    it('debe establecer passwordError si falla', async () => {
      profileServiceMock.cambiarPassword.mockRejectedValue({
        error: { message: 'Contraseña incorrecta' },
      });

      component.passwordForm.get('passwordActual')?.setValue('mala');
      component.passwordForm.get('passwordNueva')?.setValue('nueva456');
      component.passwordForm.get('passwordConfirmar')?.setValue('nueva456');

      await component.cambiarPassword();

      expect(component.passwordError()).toBeTruthy();
    });

    it('debe restablecer guardandoPassword a false', async () => {
      profileServiceMock.cambiarPassword.mockResolvedValue({});
      component.passwordForm.get('passwordActual')?.setValue('a');
      component.passwordForm.get('passwordNueva')?.setValue('nueva456');
      component.passwordForm.get('passwordConfirmar')?.setValue('nueva456');

      await component.cambiarPassword();

      expect(component.guardandoPassword()).toBe(false);
    });
  });

  describe('eliminarCuenta', () => {
    it('debe llamar eliminarCuenta y cerrar sesión', async () => {
      profileServiceMock.eliminarCuenta.mockResolvedValue({});

      await component.eliminarCuenta();

      expect(profileServiceMock.eliminarCuenta).toHaveBeenCalledWith(1);
      expect(toastrMock.exito).toHaveBeenCalled();
      expect(authServiceMock.cerrarSesion).toHaveBeenCalled();
    });

    it('debe mostrar error si falla', async () => {
      profileServiceMock.eliminarCuenta.mockRejectedValue(new Error('fail'));

      await component.eliminarCuenta();

      expect(toastrMock.error).toHaveBeenCalled();
    });

    it('debe restablecer eliminando a false', async () => {
      profileServiceMock.actualizarPerfil.mockResolvedValue({});

      await component.eliminarCuenta();

      expect(component.eliminando()).toBe(false);
    });
  });

  describe('passwordForm validación mismatch', () => {
    it('debe tener error mismatch si las contraseñas no coinciden', () => {
      component.passwordForm.get('passwordActual')?.setValue('vieja');
      component.passwordForm.get('passwordNueva')?.setValue('abc123');
      component.passwordForm.get('passwordConfirmar')?.setValue('xyz789');

      expect(component.passwordForm.errors?.['mismatch']).toBeTruthy();
    });

    it('no debe tener error mismatch si las contraseñas coinciden', () => {
      component.passwordForm.get('passwordActual')?.setValue('vieja');
      component.passwordForm.get('passwordNueva')?.setValue('abc123');
      component.passwordForm.get('passwordConfirmar')?.setValue('abc123');

      expect(component.passwordForm.errors?.['mismatch']).toBeFalsy();
    });
  });
});
