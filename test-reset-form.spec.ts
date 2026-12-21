// Test unitario para validar el comportamiento del formulario de reset-password
import { FormBuilder, FormGroup, Validators } from '@angular/forms';

describe('Reset Password Form Validation', () => {
  let form: FormGroup;
  let fb: FormBuilder;

  beforeEach(() => {
    fb = new FormBuilder();
    
    // Crear el formulario con el validador personalizado
    form = fb.group({
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]]
    }, { validators: [passwordMatchValidator] });
  });

  it('should create form with correct controls', () => {
    expect(form.contains('newPassword')).toBeTruthy();
    expect(form.contains('confirmPassword')).toBeTruthy();
  });

  it('should validate required fields', () => {
    form.get('newPassword')?.setValue('');
    form.get('confirmPassword')?.setValue('');

    expect(form.get('newPassword')?.valid).toBeFalsy();
    expect(form.get('confirmPassword')?.valid).toBeFalsy();
  });

  it('should validate password length', () => {
    form.get('newPassword')?.setValue('1234567'); // 7 chars, less than min 8
    form.get('confirmPassword')?.setValue('1234567');

    expect(form.get('newPassword')?.errors?.['minlength']).toBeTruthy();
  });

  it('should validate matching passwords', () => {
    form.get('newPassword')?.setValue('password123');
    form.get('confirmPassword')?.setValue('different123');

    form.updateValueAndValidity(); // Forzar validación cruzada
    
    expect((form as any).errors?.['passwordMismatch']).toBeTruthy();
  });

  it('should accept matching passwords', () => {
    form.get('newPassword')?.setValue('password123');
    form.get('confirmPassword')?.setValue('password123');

    form.updateValueAndValidity(); // Forzar validación cruzada
    
    expect((form as any).errors?.['passwordMismatch']).toBeFalsy();
    expect(form.valid).toBeTruthy();
  });
});

// Validador personalizado para coincidencia de contraseñas
const passwordMatchValidator = (control: FormGroup) => {
  const newPassword = control.get('newPassword');
  const confirmPassword = control.get('confirmPassword');

  if (newPassword && confirmPassword && newPassword.value !== confirmPassword.value) {
    return { passwordMismatch: true };
  }
  return null;
};