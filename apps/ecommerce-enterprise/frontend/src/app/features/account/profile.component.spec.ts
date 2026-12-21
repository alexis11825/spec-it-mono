import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { of, throwError } from 'rxjs';
import { ProfileComponent } from './profile.component';
import { AuthService } from '../../core/services/auth.service';
import { UserProfileService } from '../../core/services/user-profile.service';
import { ToastrService } from '../../core/services/toastr.service';
import { TranslationService } from '../../core/i18n';
import { IUsuario, IDireccionUsuario } from '../../core/interfaces';

describe('ProfileComponent', () => {
  let component: ProfileComponent;

  const mockUsuario: IUsuario = {
    id: 1,
    email: 'test@correo.com',
    nombre: 'Alexis',
    apellido: 'García',
    telefono: '+53555123456',
    rol: 'usuario',
    direcciones: [
      {
        alias: 'Casa',
        calle: 'Calle 1',
        provincia: 'La Habana',
        municipio: 'Habana Vieja',
      } as IDireccionUsuario,
    ],
  };

  const authServiceMock = {
    usuario: signal<IUsuario | null>(mockUsuario),
    cerrarSesion: jest.fn(),
  };

  const profileServiceMock = {
    getPerfil: jest.fn(),
    actualizarPerfil: jest.fn(),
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
        ProfileComponent,
        FormBuilder,
        { provide: AuthService, useValue: authServiceMock },
        { provide: UserProfileService, useValue: profileServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: TranslationService, useValue: translationMock },
      ],
    });

    component = TestBed.inject(ProfileComponent);
  });

  afterEach(() => {
    jest.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('profileForm debe inicializarse con datos del usuario', () => {
    expect(component.profileForm.get('nombre')?.value).toBe('Alexis');
    expect(component.profileForm.get('apellido')?.value).toBe('García');
    expect(component.profileForm.get('telefono')?.value).toBe('+53555123456');
  });

  it('direcciones debe inicializarse con las del usuario', () => {
    expect(component.direcciones().length).toBe(1);
    expect(component.direcciones()[0].alias).toBe('Casa');
  });

  it('inicialNombre debe devolver la primera letra del nombre', () => {
    expect(component.inicialNombre()).toBe('A');
  });

  describe('guardarPerfil', () => {
    it('debe mostrar error si el formulario es inválido', async () => {
      component.profileForm.get('nombre')?.setValue('');
      await component.guardarPerfil();
      expect(toastrMock.error).toHaveBeenCalled();
      expect(profileServiceMock.actualizarPerfil).not.toHaveBeenCalled();
    });

    it('debe llamar actualizarPerfil con datos válidos', async () => {
      profileServiceMock.actualizarPerfil.mockResolvedValue({ ...mockUsuario, nombre: 'Nuevo' });

      await component.guardarPerfil();

      expect(profileServiceMock.actualizarPerfil).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ nombre: 'Alexis', apellido: 'García' }),
      );
      expect(toastrMock.exito).toHaveBeenCalled();
    });

    it('debe mostrar error si actualizarPerfil falla', async () => {
      profileServiceMock.actualizarPerfil.mockRejectedValue(new Error('fail'));

      await component.guardarPerfil();

      expect(toastrMock.error).toHaveBeenCalled();
    });

    it('debe restablecer guardando a false después de guardar', async () => {
      profileServiceMock.actualizarPerfil.mockResolvedValue({});

      await component.guardarPerfil();

      expect(component.guardando()).toBe(false);
    });
  });

  describe('direcciones', () => {
    it('eliminarDireccion debe remover la dirección', () => {
      component.direcciones.set([
        { alias: 'Casa', calle: 'Calle 1', provincia: 'La Habana' } as IDireccionUsuario,
        { alias: 'Trabajo', calle: 'Calle 2', provincia: 'Matanzas' } as IDireccionUsuario,
      ]);
      component.eliminarDireccion('Casa');
      expect(component.direcciones().length).toBe(1);
      expect(component.direcciones()[0].alias).toBe('Trabajo');
    });

    it('resetDireccionForm debe limpiar los campos', () => {
      component.dirAlias = 'Test';
      component.dirCalle = 'Calle';
      component.resetDireccionForm();
      expect(component.dirAlias).toBe('');
      expect(component.dirCalle).toBe('');
      expect(component.editandoAlias()).toBeNull();
    });

    it('editarDireccion debe llenar los campos y mostrar formulario', () => {
      const dir: IDireccionUsuario = {
        alias: 'Casa',
        calle: 'Calle 1',
        numero: '10',
        provincia: 'La Habana',
        municipio: 'Centro Habana',
        nombreDestinatario: 'Alexis',
        telefono: '+53555123456',
      };
      component.editarDireccion(dir);
      expect(component.dirAlias).toBe('Casa');
      expect(component.dirCalle).toBe('Calle 1');
      expect(component.dirNumero).toBe('10');
      expect(component.editandoAlias()).toBe('Casa');
      expect(component.mostrarFormDireccion()).toBe(true);
    });

    it('guardarDireccion debe mostrar error si faltan campos obligatorios', async () => {
      component.dirAlias = '';
      component.dirCalle = 'Calle';
      component.dirProvincia = 'La Habana';

      // Alias vacío
      component.dirAlias = '';
      await component.guardarDireccion();
      expect(toastrMock.error).toHaveBeenCalled();
    });

    it('guardarDireccion debe agregar dirección nueva', async () => {
      profileServiceMock.actualizarPerfil.mockResolvedValue({});
      component.dirAlias = 'Oficina';
      component.dirCalle = 'Calle 3';
      component.dirProvincia = 'La Habana';
      component.dirMunicipio = 'Plaza';

      await component.guardarDireccion();

      expect(component.direcciones().some(d => d.alias === 'Oficina')).toBe(true);
      expect(component.mostrarFormDireccion()).toBe(false);
    });

    it('guardarDireccion debe reemplazar dirección al editar', async () => {
      profileServiceMock.actualizarPerfil.mockResolvedValue({});
      component.direcciones.set([
        { alias: 'Casa', calle: 'Vieja', provincia: 'La Habana' } as IDireccionUsuario,
      ]);
      component.editandoAlias.set('Casa');
      component.dirAlias = 'Casa';
      component.dirCalle = 'Nueva';
      component.dirProvincia = 'La Habana';

      await component.guardarDireccion();

      expect(component.direcciones().length).toBe(1);
      expect(component.direcciones()[0].calle).toBe('Nueva');
    });
  });

  describe('onAvatarChange', () => {
    it('no debe hacer nada si no hay archivos', () => {
      const event = { target: { files: [] } } as unknown as Event;
      component.onAvatarChange(event);
      expect(component.avatarPreview()).toBe(mockUsuario.avatar || '');
    });
  });
});
