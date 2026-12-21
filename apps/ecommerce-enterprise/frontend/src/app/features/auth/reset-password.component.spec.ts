import { TestBed } from '@angular/core/testing';
import { ResetPasswordComponent } from './reset-password.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { SeoService } from '../../core/services/seo.service';
import { PLATFORM_ID } from '@angular/core';
import { signal } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { IUsuario } from '../../core/interfaces';
import { TranslationService } from '../../core/i18n';

describe('ResetPasswordComponent', () => {
  let component: ResetPasswordComponent;
  let authServiceMock: { resetPassword: jest.Mock; autenticado: ReturnType<typeof signal<boolean>>; usuario: ReturnType<typeof signal<IUsuario | null>> };
  let toastrMock: { exito: jest.Mock; error: jest.Mock };
  let seoMock: { set: jest.Mock };
  let routerMock: { navigate: jest.Mock };
  let routeMock: { snapshot: { queryParamMap: { get: jest.Mock } } };
  let translationMock: { translate: jest.Mock };

  beforeEach(() => {
    authServiceMock = {
      resetPassword: jest.fn().mockResolvedValue(undefined),
      autenticado: signal(false),
      usuario: signal(null),
    };
    toastrMock = { exito: jest.fn(), error: jest.fn() };
    seoMock = { set: jest.fn() };
    routerMock = { navigate: jest.fn() };
    routeMock = { snapshot: { queryParamMap: { get: jest.fn().mockReturnValue('valid-token') } } };
    translationMock = { translate: jest.fn((key: string) => key) };

    TestBed.configureTestingModule({
      providers: [
        ResetPasswordComponent,
        { provide: AuthService, useValue: authServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: SeoService, useValue: seoMock },
        { provide: Router, useValue: routerMock },
        { provide: ActivatedRoute, useValue: routeMock },
        { provide: TranslationService, useValue: translationMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(ResetPasswordComponent);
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
    it('debe mostrar error si la contraseña es muy corta (< 8)', async () => {
      component.password = '1234567';
      component.confirmPassword = '1234567';

      await component.alEnviar();

      expect(component.error()).toBeTruthy();
      expect(authServiceMock.resetPassword).not.toHaveBeenCalled();
    });

    it('debe mostrar error si las contraseñas no coinciden', async () => {
      component.password = 'Password1!';
      component.confirmPassword = 'Password2!';

      await component.alEnviar();

      expect(component.error()).toBeTruthy();
    });

    it('debe mostrar error si no hay token en la URL', async () => {
      component.password = 'Password1!';
      component.confirmPassword = 'Password1!';
      routeMock.snapshot.queryParamMap.get.mockReturnValue(null);

      await component.alEnviar();

      expect(component.error()).toBeTruthy();
    });

    it('debe llamar resetPassword y marcar exitoso en éxito', async () => {
      component.password = 'Password1!';
      component.confirmPassword = 'Password1!';
      routeMock.snapshot.queryParamMap.get.mockReturnValue('valid-token');

      await component.alEnviar();

      expect(authServiceMock.resetPassword).toHaveBeenCalledWith('valid-token', 'Password1!');
      expect(component.exitoso()).toBe(true);
      expect(toastrMock.exito).toHaveBeenCalled();
    });

    it('debe mostrar error si resetPassword falla', async () => {
      component.password = 'Password1!';
      component.confirmPassword = 'Password1!';
      routeMock.snapshot.queryParamMap.get.mockReturnValue('valid-token');
      authServiceMock.resetPassword.mockRejectedValue({ error: { message: 'Token expirado' } });

      await component.alEnviar();

      expect(component.error()).toBe('Token expirado');
      expect(component.exitoso()).toBe(false);
    });

    it('debe usar mensaje genérico si el error no tiene message', async () => {
      component.password = 'Password1!';
      component.confirmPassword = 'Password1!';
      routeMock.snapshot.queryParamMap.get.mockReturnValue('valid-token');
      authServiceMock.resetPassword.mockRejectedValue(new Error('fail'));

      await component.alEnviar();

      expect(component.error()).toBeTruthy();
    });

    it('debe limpiar cargando en finally', async () => {
      component.password = 'Password1!';
      component.confirmPassword = 'Password1!';

      await component.alEnviar();

      expect(component.cargando()).toBe(false);
    });
  });
});
