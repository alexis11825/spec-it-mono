import { TestBed } from '@angular/core/testing';
import { MfaVerifyComponent } from './mfa-verify.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastrService } from '../../core/services/toastr.service';
import { TranslationService } from '../../core/i18n';
import { Router, ActivatedRoute } from '@angular/router';
import { signal } from '@angular/core';
import { IUsuario } from '../../core/interfaces';

describe('MfaVerifyComponent', () => {
  let component: MfaVerifyComponent;
  let authServiceMock: { verificarMfa: jest.Mock; usuario: ReturnType<typeof signal<IUsuario | null>> };
  let toastrMock: { exito: jest.Mock; error: jest.Mock };
  let translationMock: { translate: jest.Mock };
  let routerMock: { navigate: jest.Mock };
  let routeMock: { snapshot: { queryParams: Record<string, string> } };

  beforeEach(() => {
    authServiceMock = {
      verificarMfa: jest.fn().mockResolvedValue(undefined),
      usuario: signal(null),
    };
    toastrMock = { exito: jest.fn(), error: jest.fn() };
    translationMock = { translate: jest.fn((k: string) => k) };
    routerMock = { navigate: jest.fn() };
    routeMock = { snapshot: { queryParams: {} } };

    TestBed.configureTestingModule({
      providers: [
        MfaVerifyComponent,
        { provide: AuthService, useValue: authServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: TranslationService, useValue: translationMock },
        { provide: Router, useValue: routerMock },
        { provide: ActivatedRoute, useValue: routeMock },
      ],
    });

    component = TestBed.inject(MfaVerifyComponent);
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  describe('verificar', () => {
    it('debe mostrar error si el código no tiene 6 dígitos', async () => {
      component.codigo = '123';

      await component.verificar();

      expect(component.error()).toBeTruthy();
      expect(authServiceMock.verificarMfa).not.toHaveBeenCalled();
    });

    it('debe llamar verificarMfa y navegar en éxito', async () => {
      component.codigo = '123456';

      await component.verificar();

      expect(authServiceMock.verificarMfa).toHaveBeenCalledWith('123456');
      expect(toastrMock.exito).toHaveBeenCalled();
      expect(routerMock.navigate).toHaveBeenCalledWith(['/catalog']);
    });

    it('debe navegar a returnUrl si está definido', async () => {
      routeMock.snapshot.queryParams = { returnUrl: '/orders' };
      component.codigo = '123456';

      await component.verificar();

      expect(routerMock.navigate).toHaveBeenCalledWith(['/orders']);
    });

    it('debe mostrar error si la verificación falla', async () => {
      authServiceMock.verificarMfa.mockRejectedValue(new Error('Código inválido'));
      component.codigo = '000000';

      await component.verificar();

      expect(component.error()).toBeTruthy();
      expect(component.cargando()).toBe(false);
    });
  });
});
