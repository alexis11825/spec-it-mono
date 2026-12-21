import { TestBed } from '@angular/core/testing';
import { MfaSetupComponent } from './mfa-setup.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { TranslationService } from '../../core/i18n';
import { signal } from '@angular/core';
import { IUsuario } from '../../core/interfaces';

describe('MfaSetupComponent', () => {
  let component: MfaSetupComponent;
  let authServiceMock: {
    setupMfa: jest.Mock;
    activarMfa: jest.Mock;
    desactivarMfa: jest.Mock;
    usuario: ReturnType<typeof signal<IUsuario | null>>;
  };
  let toastrMock: { exito: jest.Mock; error: jest.Mock };
  let translationMock: { translate: jest.Mock };

  const mockUsuario: IUsuario = { id: 1, email: 'a@b.com', nombre: 'Test', rol: 'customer', mfaEnabled: false };

  beforeEach(() => {
    authServiceMock = {
      setupMfa: jest.fn().mockResolvedValue({ uri: 'otpauth://totp/Test:admin?secret=ABC123', base32: 'ABC123' }),
      activarMfa: jest.fn().mockResolvedValue(undefined),
      desactivarMfa: jest.fn().mockResolvedValue(undefined),
      usuario: signal<IUsuario | null>(mockUsuario),
    };
    toastrMock = { exito: jest.fn(), error: jest.fn() };
    translationMock = { translate: jest.fn((k: string) => k) };

    TestBed.configureTestingModule({
      providers: [
        MfaSetupComponent,
        { provide: AuthService, useValue: authServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: TranslationService, useValue: translationMock },
      ],
    });

    component = TestBed.inject(MfaSetupComponent);
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  describe('iniciarConfiguracion', () => {
    it('debe llamar setupMfa y establecer uri/base32', async () => {
      await component.iniciarConfiguracion();

      expect(authServiceMock.setupMfa).toHaveBeenCalled();
      expect(component.uriQr()).toBe('otpauth://totp/Test:admin?secret=ABC123');
      expect(component.base32Secret()).toBe('ABC123');
      expect(component.configurando()).toBe(true);
    });

    it('debe mostrar error si falla', async () => {
      authServiceMock.setupMfa.mockRejectedValue(new Error('Error MFA'));

      await component.iniciarConfiguracion();

      expect(component.error()).toBeTruthy();
    });
  });

  describe('activarMfa', () => {
    it('no debe proceder si el código no tiene 6 dígitos', async () => {
      component.codigoVerificacion = '12';

      await component.activarMfa();

      expect(authServiceMock.activarMfa).not.toHaveBeenCalled();
    });

    it('debe activar MFA y actualizar estado', async () => {
      component.codigoVerificacion = '123456';
      component.uriQr.set('otpauth://totp/Test');

      await component.activarMfa();

      expect(authServiceMock.activarMfa).toHaveBeenCalledWith('123456');
      expect(component.mfaActivo()).toBe(true);
      expect(component.configurando()).toBe(false);
      expect(toastrMock.exito).toHaveBeenCalled();
    });

    it('debe mostrar error si el código es inválido', async () => {
      authServiceMock.activarMfa.mockRejectedValue(new Error('Código inválido'));
      component.codigoVerificacion = '000000';

      await component.activarMfa();

      expect(component.error()).toBeTruthy();
    });
  });

  describe('desactivarMfa', () => {
    it('debe desactivar MFA y actualizar estado', async () => {
      component.mfaActivo.set(true);

      await component.desactivarMfa();

      expect(authServiceMock.desactivarMfa).toHaveBeenCalled();
      expect(component.mfaActivo()).toBe(false);
      expect(toastrMock.exito).toHaveBeenCalled();
    });

    it('debe mostrar error si falla', async () => {
      authServiceMock.desactivarMfa.mockRejectedValue(new Error('Error'));
      component.mfaActivo.set(true);

      await component.desactivarMfa();

      expect(component.error()).toBeTruthy();
    });
  });

  describe('cancelarConfiguracion', () => {
    it('debe resetear el estado de configuración', () => {
      component.configurando.set(true);
      component.uriQr.set('some-uri');
      component.base32Secret.set('SECRET');
      component.codigoVerificacion = '123456';
      component.error.set('error previo');

      component.cancelarConfiguracion();

      expect(component.configurando()).toBe(false);
      expect(component.uriQr()).toBeNull();
      expect(component.base32Secret()).toBe('');
      expect(component.codigoVerificacion).toBe('');
      expect(component.error()).toBeNull();
    });
  });
});
