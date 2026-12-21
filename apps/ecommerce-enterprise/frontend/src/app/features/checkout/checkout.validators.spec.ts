import { longitudMaxima, carnetIdentidadCubanoValidator, telefonoValidator } from './checkout.validators';
import { FormControl } from '@angular/forms';

describe('checkout.validators', () => {
  describe('longitudMaxima', () => {
    it('debe retornar null si el valor es menor al máximo', () => {
      const validator = longitudMaxima(10);
      const control = new FormControl('abc');
      expect(validator(control)).toBeNull();
    });

    it('debe retornar error si el valor excede el máximo', () => {
      const validator = longitudMaxima(5);
      const control = new FormControl('abcdef');
      expect(validator(control)).toEqual({
        maxlength: { requiredLength: 5, actualLength: 6 },
      });
    });

    it('debe retornar null si el valor es vacío', () => {
      const validator = longitudMaxima(5);
      const control = new FormControl('');
      expect(validator(control)).toBeNull();
    });
  });

  describe('carnetIdentidadCubanoValidator', () => {
    it('debe retornar null si el valor es vacío', () => {
      const control = new FormControl('');
      expect(carnetIdentidadCubanoValidator()(control)).toBeNull();
    });

    it('debe retornar error si no tiene 11 dígitos', () => {
      const control = new FormControl('12345');
      const result = carnetIdentidadCubanoValidator()(control);
      expect(result).toBeTruthy();
      expect(result!['carnetInvalido']).toBeTruthy();
    });

    it('debe retornar error si contiene letras', () => {
      const control = new FormControl('1234567890a');
      expect(carnetIdentidadCubanoValidator()(control)).toBeTruthy();
    });

    it('debe retornar error si el mes es inválido', () => {
      const control = new FormControl('00130000000');
      const result = carnetIdentidadCubanoValidator()(control);
      expect(result).toBeTruthy();
    });
  });

  describe('telefonoValidator', () => {
    it('debe retornar null para un teléfono válido con formato +53 5XXX XXXX', () => {
      const control = new FormControl('+53 5 123 4567');
      expect(telefonoValidator()(control)).toBeNull();
    });

    it('debe retornar null para un teléfono válido sin espacios +5351234567', () => {
      const control = new FormControl('+5351234567');
      expect(telefonoValidator()(control)).toBeNull();
    });

    it('debe retornar null para un teléfono válido solo 8 dígitos', () => {
      const control = new FormControl('51234567');
      expect(telefonoValidator()(control)).toBeNull();
    });

    it('debe retornar error para un teléfono inválido', () => {
      const control = new FormControl('12345');
      expect(telefonoValidator()(control)).toBeTruthy();
    });

    it('debe aceptar un número fijo (empieza por 7) como válido', () => {
      const control = new FormControl('71234567');
      expect(telefonoValidator()(control)).toBeNull();
    });

    it('debe retornar required para valor vacío', () => {
      const control = new FormControl('');
      expect(telefonoValidator()(control)).toEqual({ required: true });
    });
  });
});
