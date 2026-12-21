import { TestBed } from '@angular/core/testing';
import { LoginComponent } from './login.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { SeoService } from '../../core/services/seo.service';
import { PLATFORM_ID } from '@angular/core';
import { signal } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { IUsuario } from '../../core/interfaces';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let authServiceMock: {
    login: jest.Mock;
    autenticado: ReturnType<typeof signal<boolean>>;
    usuario: ReturnType<typeof signal<IUsuario | null>>;
  };
  let toastrMock: { exito: jest.Mock; error: jest.Mock };
  let seoMock: { set: jest.Mock };
  let routerMock: { navigate: jest.Mock };
  let routeMock: { snapshot: { queryParams: Record<string, string> } };

  const mockUsuario: IUsuario = { id: 1, email: 'a@b.com', nombre: 'Test', rol: 'customer' };

  beforeEach(() => {
    authServiceMock = {
      login: jest.fn().mockResolvedValue(undefined),
      autenticado: signal(false),
      usuario: signal(null),
    };
    toastrMock = { exito: jest.fn(), error: jest.fn() };
    seoMock = { set: jest.fn() };
    routerMock = { navigate: jest.fn() };
    routeMock = { snapshot: { queryParams: {} } };

    jest.spyOn(Storage.prototype, 'getItem').mockReturnValue(null);
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      // No-op: localStorage simulado en jsdom
    });
    jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      // No-op: localStorage simulado en jsdom
    });

    TestBed.configureTestingModule({
      providers: [
        LoginComponent,
        { provide: AuthService, useValue: authServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: SeoService, useValue: seoMock },
        { provide: Router, useValue: routerMock },
        { provide: ActivatedRoute, useValue: routeMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(LoginComponent);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  describe('emailValido', () => {
    it('debe validar email correcto', () => {
      component.email = 'test@correo.com';
      expect(component.emailValido()).toBe(true);
    });

    it('debe rechazar email sin @', () => {
      component.email = 'testcorreo.com';
      expect(component.emailValido()).toBe(false);
    });

    it('debe rechazar email vacío', () => {
      component.email = '';
      expect(component.emailValido()).toBe(false);
    });
  });

  describe('alternarMostrarPassword', () => {
    it('debe alternar la señal mostrarPassword', () => {
      expect(component.mostrarPassword()).toBe(false);
      component.alternarMostrarPassword();
      expect(component.mostrarPassword()).toBe(true);
      component.alternarMostrarPassword();
      expect(component.mostrarPassword()).toBe(false);
    });
  });

  describe('alEnviar', () => {
    it('debe mostrar error si faltan campos', async () => {
      component.email = '';
      component.password = '';

      await component.alEnviar();

      expect(component.error()).toBe('Por favor completa todos los campos');
      expect(authServiceMock.login).not.toHaveBeenCalled();
    });

    it('debe mostrar error si el email es inválido', async () => {
      component.email = 'noesunemail';
      component.password = 'password123';

      await component.alEnviar();

      expect(component.error()).toBe('Ingresa un correo electrónico válido');
    });

    it('debe llamar login y navegar en éxito', async () => {
      component.email = 'test@correo.com';
      component.password = 'password123';
      authServiceMock.login.mockResolvedValue(undefined);

      await component.alEnviar();

      expect(authServiceMock.login).toHaveBeenCalledWith('test@correo.com', 'password123');
      expect(toastrMock.exito).toHaveBeenCalled();
      expect(component.cargando()).toBe(false);
    });

    it('debe guardar email si recordarme está activo', async () => {
      component.email = 'test@correo.com';
      component.password = 'password123';
      component.recordarme = true;

      const setItemSpy = jest.spyOn(Storage.prototype, 'setItem');
      await component.alEnviar();

      expect(setItemSpy).toHaveBeenCalledWith('remembered_email', 'test@correo.com');
    });

    it('debe remover remembered_email si recordarme es false', async () => {
      component.email = 'test@correo.com';
      component.password = 'password123';
      component.recordarme = false;

      const removeItemSpy = jest.spyOn(Storage.prototype, 'removeItem');
      await component.alEnviar();

      expect(removeItemSpy).toHaveBeenCalledWith('remembered_email');
    });

    it('debe mostrar error si login falla', async () => {
      component.email = 'test@correo.com';
      component.password = 'wrong';
      authServiceMock.login.mockRejectedValue(new Error('Credenciales inválidas'));

      await component.alEnviar();

      expect(component.error()).toBe('Credenciales inválidas');
      expect(component.cargando()).toBe(false);
    });
  });
});
