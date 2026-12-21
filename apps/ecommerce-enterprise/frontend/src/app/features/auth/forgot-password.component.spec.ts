import { TestBed } from '@angular/core/testing';
import { ForgotPasswordComponent } from './forgot-password.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { SeoService } from '../../core/services/seo.service';
import { PLATFORM_ID } from '@angular/core';
import { signal } from '@angular/core';
import { IUsuario } from '../../core/interfaces';
import { TranslationService } from '../../core/i18n';

describe('ForgotPasswordComponent', () => {
  let component: ForgotPasswordComponent;
  let authServiceMock: { forgotPassword: jest.Mock; autenticado: ReturnType<typeof signal<boolean>>; usuario: ReturnType<typeof signal<IUsuario | null>> };
  let toastrMock: { exito: jest.Mock; error: jest.Mock };
  let seoMock: { set: jest.Mock };
  let translationMock: { translate: jest.Mock };

  beforeEach(() => {
    authServiceMock = {
      forgotPassword: jest.fn().mockResolvedValue(undefined),
      autenticado: signal(false),
      usuario: signal(null),
    };
    toastrMock = { exito: jest.fn(), error: jest.fn() };
    seoMock = { set: jest.fn() };
    translationMock = { translate: jest.fn((key: string) => key) };

    TestBed.configureTestingModule({
      providers: [
        ForgotPasswordComponent,
        { provide: AuthService, useValue: authServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: SeoService, useValue: seoMock },
        { provide: TranslationService, useValue: translationMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(ForgotPasswordComponent);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe llamar SeoService.set en el constructor', () => {
    expect(seoMock.set).toHaveBeenCalled();
  });

  describe('alEnviar', () => {
    it('debe mostrar error si el email está vacío', async () => {
      component.email = '';

      await component.alEnviar();

      expect(component.error()).toBeTruthy();
      expect(authServiceMock.forgotPassword).not.toHaveBeenCalled();
    });

    it('debe llamar forgotPassword y marcar enviado en éxito', async () => {
      component.email = 'test@correo.com';

      await component.alEnviar();

      expect(authServiceMock.forgotPassword).toHaveBeenCalledWith('test@correo.com');
      expect(component.enviado()).toBe(true);
      expect(toastrMock.exito).toHaveBeenCalled();
    });

    it('debe marcar enviado=true incluso si falla (seguridad)', async () => {
      component.email = 'test@correo.com';
      authServiceMock.forgotPassword.mockRejectedValue(new Error('Error'));

      await component.alEnviar();

      expect(component.enviado()).toBe(true);
    });

    it('debe limpiar cargando en finally', async () => {
      component.email = 'test@correo.com';

      await component.alEnviar();

      expect(component.cargando()).toBe(false);
    });
  });
});
