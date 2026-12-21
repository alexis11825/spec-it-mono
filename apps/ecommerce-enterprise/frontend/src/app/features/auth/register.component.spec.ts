import { TestBed } from '@angular/core/testing';
import { RegisterComponent } from './register.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { SeoService } from '../../core/services/seo.service';
import { PLATFORM_ID } from '@angular/core';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { IUsuario } from '../../core/interfaces';
import { TranslationService } from '../../core/i18n';

describe('RegisterComponent', () => {
  let component: RegisterComponent;
  let authServiceMock: { registro: jest.Mock; autenticado: ReturnType<typeof signal<boolean>>; usuario: ReturnType<typeof signal<IUsuario | null>> };
  let toastrMock: { exito: jest.Mock; error: jest.Mock };
  let seoMock: { set: jest.Mock };
  let routerMock: { navigate: jest.Mock };
  let translationMock: { translate: jest.Mock };

  beforeEach(() => {
    authServiceMock = {
      registro: jest.fn().mockResolvedValue(undefined),
      autenticado: signal(false),
      usuario: signal(null),
    };
    toastrMock = { exito: jest.fn(), error: jest.fn() };
    seoMock = { set: jest.fn() };
    routerMock = { navigate: jest.fn() };
    translationMock = { translate: jest.fn((key: string) => key) };

    TestBed.configureTestingModule({
      providers: [
        RegisterComponent,
        { provide: AuthService, useValue: authServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: SeoService, useValue: seoMock },
        { provide: Router, useValue: routerMock },
        { provide: TranslationService, useValue: translationMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(RegisterComponent);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe llamar SeoService.set en el constructor', () => {
    expect(seoMock.set).toHaveBeenCalledWith({ title: 'Registro', description: 'Crea tu cuenta en la tienda.' });
  });

  describe('validaciones', () => {
    it('emailValido debe aceptar email correcto', () => {
      component.email = 'test@correo.com';
      expect(component.emailValido()).toBe(true);
    });

    it('emailValido debe rechazar email sin @', () => {
      component.email = 'testcorreo.com';
      expect(component.emailValido()).toBe(false);
    });

    it('emailValido debe rechazar email vacío', () => {
      component.email = '';
      expect(component.emailValido()).toBe(false);
    });

    it('telefonoValido debe aceptar teléfono cubano', () => {
      component.telefono = '+53 5 123 4567';
      expect(component.telefonoValido()).toBe(true);
    });

    it('telefonoValido debe rechazar teléfono corto', () => {
      component.telefono = '123';
      expect(component.telefonoValido()).toBe(false);
    });

    it('tieneLongitud debe validar 8+ caracteres', () => {
      component.password = '12345678';
      expect(component.tieneLongitud()).toBe(true);
      component.password = '1234567';
      expect(component.tieneLongitud()).toBe(false);
    });

    it('tieneMayuscula debe validar mayúscula', () => {
      component.password = 'Password1!';
      expect(component.tieneMayuscula()).toBe(true);
      component.password = 'password1!';
      expect(component.tieneMayuscula()).toBe(false);
    });

    it('tieneNumero debe validar número', () => {
      component.password = 'Password1!';
      expect(component.tieneNumero()).toBe(true);
      component.password = 'Password!';
      expect(component.tieneNumero()).toBe(false);
    });

    it('tieneEspecial debe validar carácter especial', () => {
      component.password = 'Password1!';
      expect(component.tieneEspecial()).toBe(true);
      component.password = 'Password1';
      expect(component.tieneEspecial()).toBe(false);
    });
  });

  describe('fortaleza', () => {
    it('debe retornar nivel 0 si no hay password', () => {
      component.password = '';
      expect(component.fortaleza().nivel).toBe(0);
    });

    it('debe retornar nivel 1 para password débil', () => {
      component.password = 'password';
      expect(component.fortaleza().nivel).toBe(1);
    });

    it('debe retornar nivel 4 para password fuerte', () => {
      component.password = 'Password1!';
      expect(component.fortaleza().nivel).toBe(4);
    });
  });

  describe('alternarMostrarPassword', () => {
    it('debe alternar mostrarPassword', () => {
      expect(component.mostrarPassword()).toBe(false);
      component.alternarMostrarPassword();
      expect(component.mostrarPassword()).toBe(true);
    });

    it('debe alternar mostrarConfirmar', () => {
      expect(component.mostrarConfirmar()).toBe(false);
      component.alternarMostrarConfirmar();
      expect(component.mostrarConfirmar()).toBe(true);
    });
  });

  describe('alEnviar', () => {
    it('debe mostrar error si faltan campos obligatorios', async () => {
      component.nombre = '';
      component.email = '';
      component.password = '';
      component.telefono = '';

      await component.alEnviar();

      expect(component.error()).toBeTruthy();
      expect(authServiceMock.registro).not.toHaveBeenCalled();
    });

    it('debe mostrar error si el email es inválido', async () => {
      component.nombre = 'Test';
      component.email = 'noesunemail';
      component.password = 'Password1!';
      component.telefono = '+53555123456';

      await component.alEnviar();

      expect(component.error()).toBeTruthy();
    });

    it('debe mostrar error si las contraseñas no coinciden', async () => {
      component.nombre = 'Test';
      component.email = 'test@correo.com';
      component.password = 'Password1!';
      component.confirmarPassword = 'Password2!';
      component.telefono = '+53555123456';

      await component.alEnviar();

      expect(component.error()).toBeTruthy();
    });

    it('debe mostrar error si no se aceptan los términos', async () => {
      component.nombre = 'Test';
      component.email = 'test@correo.com';
      component.password = 'Password1!';
      component.confirmarPassword = 'Password1!';
      component.telefono = '+53555123456';
      component.aceptaTerminos = false;

      await component.alEnviar();

      expect(component.error()).toBeTruthy();
    });

    it('debe llamar registro y navegar en éxito', async () => {
      component.nombre = 'Test';
      component.email = 'test@correo.com';
      component.password = 'Password1!';
      component.confirmarPassword = 'Password1!';
      component.telefono = '+53555123456';
      component.aceptaTerminos = true;

      await component.alEnviar();

      expect(authServiceMock.registro).toHaveBeenCalledWith('Test', 'test@correo.com', 'Password1!', '', '+53555123456');
      expect(toastrMock.exito).toHaveBeenCalled();
      expect(routerMock.navigate).toHaveBeenCalledWith(['/catalog']);
      expect(component.cargando()).toBe(false);
    });

    it('debe mostrar error si registro falla', async () => {
      component.nombre = 'Test';
      component.email = 'test@correo.com';
      component.password = 'Password1!';
      component.confirmarPassword = 'Password1!';
      component.telefono = '+53555123456';
      component.aceptaTerminos = true;
      authServiceMock.registro.mockRejectedValue(new Error('Email ya registrado'));

      await component.alEnviar();

      expect(component.error()).toBe('Email ya registrado');
      expect(component.cargando()).toBe(false);
    });
  });
});
