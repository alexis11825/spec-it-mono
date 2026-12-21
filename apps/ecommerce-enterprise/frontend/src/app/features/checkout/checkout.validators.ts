import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Validador de longitud máxima (sin depender de ReactiveFormsModule maxlength).
 */
export function longitudMaxima(max: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = control.value;
    if (val && val.length > max) {
      return { maxlength: { requiredLength: max, actualLength: val.length } };
    }
    return null;
  };
}

/**
 * Validador del Carnet de Identidad cubano.
 * Estructura: YYMMDDSSSCCK (11 dígitos)
 *   YYMMDD = fecha de nacimiento
 *   SSS    = número secuencial del registro
 *   CC     = siglo y sexo (00-49 hombre 1900s, 50-59 mujer 1900s,
 *            20-49 hombre 2000s, 60-99 mujer 2000s)
 *   K      = dígito verificador (módulo 10, pesos de derecha a izquierda)
 */
export function carnetIdentidadCubanoValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = control.value;
    if (!val) return null;

    if (!/^\d{11}$/.test(val)) {
      return { carnetInvalido: { msg: 'Debe tener exactamente 11 dígitos numéricos' } };
    }

    const yy = parseInt(val.substring(0, 2), 10);
    const mm = parseInt(val.substring(2, 4), 10);
    const dd = parseInt(val.substring(4, 6), 10);

    if (mm < 1 || mm > 12) {
      return { carnetInvalido: { msg: 'Mes de nacimiento inválido' } };
    }

    const diasPorMes = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (dd < 1 || dd > diasPorMes[mm - 1]) {
      return { carnetInvalido: { msg: 'Día de nacimiento inválido' } };
    }

    const cc = parseInt(val.substring(6, 8), 10);

    let yearFull: number;
    if (cc >= 0 && cc <= 59) {
      yearFull = 1900 + yy;
    } else {
      yearFull = 2000 + yy;
    }

    const fecha = new Date(yearFull, mm - 1, dd);
    if (fecha.getFullYear() !== yearFull || fecha.getMonth() !== mm - 1 || fecha.getDate() !== dd) {
      return { carnetInvalido: { msg: 'Fecha de nacimiento inválida' } };
    }

    if (fecha > new Date()) {
      return { carnetInvalido: { msg: 'La fecha de nacimiento no puede ser futura' } };
    }

    const hace120 = new Date();
    hace120.setFullYear(hace120.getFullYear() - 120);
    if (fecha < hace120) {
      return { carnetInvalido: { msg: 'Fecha de nacimiento fuera de rango' } };
    }

    const pesos = [2, 3, 4, 5, 6, 7, 2, 3, 4, 5];
    let suma = 0;
    for (let i = 0; i < 10; i++) {
      suma += parseInt(val[i], 10) * pesos[i];
    }
    const digitoEsperado = suma % 10 === 0 ? 0 : 10 - (suma % 10);
    const digitoReal = parseInt(val[10], 10);

    if (digitoReal !== digitoEsperado) {
      return { carnetInvalido: { msg: 'Dígito verificador incorrecto' } };
    }

    return null;
  };
}

/**
 * Validador de teléfono genérico.
 * Acepta formatos internacionales: +código país y 7-15 dígitos, o número local de 7-15 dígitos.
 */
export function telefonoValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const tel = (control.value || '').toString().trim();
    if (!tel) return { required: true };
    const limpio = tel.replace(/[\s\-()]/g, '');
    const valid = /^\+?\d{7,15}$/.test(limpio);
    return valid ? null : { telefono: true };
  };
}
