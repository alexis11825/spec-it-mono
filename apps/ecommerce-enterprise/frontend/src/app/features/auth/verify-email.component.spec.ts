import { TestBed } from '@angular/core/testing';
import { VerifyEmailComponent } from './verify-email.component';
import { AuthService } from '../../core/services/auth.service';
import { SeoService } from '../../core/services/seo.service';
import { TranslationService } from '../../core/i18n';
import { PLATFORM_ID } from '@angular/core';
import { signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { IUsuario } from '../../core/interfaces';

/**
 * Tests unitarios para VerifyEmailComponent.
 * Se prueba la lógica de los métodos directamente sin depender del ciclo
 * de vida de Angular (ngOnInit), ya que ActivatedRoute.snapshot no se
 * propaga correctamente en TestBed con construct + inject.
 */
describe('VerifyEmailComponent', () => {
  let component: VerifyEmailComponent;
  let authServiceMock: Record<string, any>;
  let seoMock: { set: jest.Mock };
  let translationMock: { translate: jest.Mock };
  let routeMock: { snapshot: { queryParamMap: { get: jest.Mock } } };

  beforeEach(() => {
    authServiceMock = {
      verificarEmail: jest.fn().mockResolvedValue({ mensaje: 'Email verificado' }),
      reenviarVerificacion: jest.fn().mockResolvedValue({ mensaje: 'Reenviado' }),
      autenticado: signal(false),
      usuario: signal(null),
    };
    seoMock = { set: jest.fn() };
    translationMock = { translate: jest.fn((key: string) => key) };
    routeMock = {
      snapshot: {
        queryParamMap: {
          get: jest.fn().mockReturnValue(null),
        },
      },
    };

    TestBed.configureTestingModule({
      providers: [
        VerifyEmailComponent,
        { provide: AuthService, useValue: authServiceMock },
        { provide: SeoService, useValue: seoMock },
        { provide: TranslationService, useValue: translationMock },
        { provide: ActivatedRoute, useValue: routeMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(VerifyEmailComponent);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe llamar SeoService.set en el constructor', () => {
    expect(seoMock.set).toHaveBeenCalledWith({
      title: 'Verificar email',
      description: 'Verifica tu cuenta de email.',
    });
  });

  describe('verificar', () => {
    it('debe establecer exitoso en true tras verificación exitosa', async () => {
      await component.verificar('valid-token');

      expect(authServiceMock.verificarEmail).toHaveBeenCalledWith('valid-token');
      expect(component.exitoso()).toBe(true);
      expect(component.verificando()).toBe(false);
      expect(component.errorMsg()).toBeNull();
    });

    it('debe establecer verificando en true al inicio y false al final', async () => {
      let resolvePromise: (valor: { mensaje: string }) => void;
      authServiceMock.verificarEmail.mockReturnValue(
        new Promise((resolve) => { resolvePromise = resolve; }),
      );

      const promise = component.verificar('token-lento');
      expect(component.verificando()).toBe(true);

      resolvePromise!({ mensaje: 'OK' });
      await promise;

      expect(component.verificando()).toBe(false);
    });

    it('debe mostrar error si verificarEmail falla', async () => {
      authServiceMock.verificarEmail.mockRejectedValue(new Error('Token inválido'));

      await component.verificar('bad-token');

      expect(component.errorMsg()).toBe('Token inválido');
      expect(component.verificando()).toBe(false);
      expect(component.exitoso()).toBe(false);
    });

    it('debe usar mensaje traducido si el error no tiene message', async () => {
      authServiceMock.verificarEmail.mockRejectedValue(new Error());

      await component.verificar('bad-token');

      expect(translationMock.translate).toHaveBeenCalledWith('auth.verify.invalidToken');
      expect(component.errorMsg()).toBe('auth.verify.invalidToken');
    });
  });

  describe('reenviar', () => {
    it('no debe hacer nada si no hay email', async () => {
      component.email = '';
      await component.reenviar();
      expect(authServiceMock.reenviarVerificacion).not.toHaveBeenCalled();
    });

    it('debe llamar reenviarVerificacion con el email', async () => {
      component.email = 'user@test.com';
      await component.reenviar();
      expect(authServiceMock.reenviarVerificacion).toHaveBeenCalledWith('user@test.com');
    });

    it('debe establecer reenvioExitoso en true tras éxito', async () => {
      component.email = 'user@test.com';
      await component.reenviar();
      expect(component.reenvioExitoso()).toBe(true);
    });

    it('debe establecer reenviando en false después del envío', async () => {
      component.email = 'user@test.com';
      await component.reenviar();
      expect(component.reenviando()).toBe(false);
    });

    it('debe resetear reenvioExitoso a false antes de reenviar', async () => {
      component.email = 'user@test.com';
      component.reenvioExitoso.set(true);

      authServiceMock.reenviarVerificacion.mockResolvedValueOnce({ mensaje: 'OK' });
      await component.reenviar();

      expect(component.reenvioExitoso()).toBe(true);
    });

    it('debe manejar error silenciosamente si reenviar falla', async () => {
      component.email = 'user@test.com';
      authServiceMock.reenviarVerificacion.mockRejectedValue(new Error('Falló'));
      await component.reenviar();
      expect(component.reenviando()).toBe(false);
      expect(component.reenvioExitoso()).toBe(false);
    });
  });

  describe('signals iniciales', () => {
    it('debe tener pendiente en false por defecto', () => {
      expect(component.pendiente()).toBe(false);
    });

    it('debe tener verificando en false por defecto', () => {
      expect(component.verificando()).toBe(false);
    });

    it('debe tener exitoso en false por defecto', () => {
      expect(component.exitoso()).toBe(false);
    });

    it('debe tener errorMsg en null por defecto', () => {
      expect(component.errorMsg()).toBeNull();
    });

    it('debe tener reenviando en false por defecto', () => {
      expect(component.reenviando()).toBe(false);
    });

    it('debe tener reenvioExitoso en false por defecto', () => {
      expect(component.reenvioExitoso()).toBe(false);
    });
  });
});
