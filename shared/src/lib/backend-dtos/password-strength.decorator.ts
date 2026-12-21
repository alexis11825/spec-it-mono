import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';

export interface PasswordValidationOptions {
  minLength?: number;
  maxLength?: number;
  requireUppercase?: boolean;
  requireLowercase?: boolean;
  requireNumbers?: boolean;
  requireSpecialChars?: boolean;
  forbiddenPatterns?: RegExp[];
}

@ValidatorConstraint({ async: false })
export class IsPasswordStrongConstraint implements ValidatorConstraintInterface {
  validate(password: string, args: ValidationArguments) {
    const options = args.constraints[0] || {};

    // Opciones predeterminadas
    const defaultOptions: PasswordValidationOptions = {
      minLength: 8,
      maxLength: 128,
      requireUppercase: true,
      requireLowercase: true,
      requireNumbers: true,
      requireSpecialChars: true,
      forbiddenPatterns: [],
    };

    const opts = { ...defaultOptions, ...options };

    // Verificar longitud mínima
    if (opts.minLength !== undefined && password.length < opts.minLength) {
      return false;
    }

    // Verificar longitud máxima
    if (opts.maxLength !== undefined && password.length > opts.maxLength) {
      return false;
    }

    // Verificar mayúsculas
    if (opts.requireUppercase !== undefined && opts.requireUppercase && !/[A-Z]/.test(password)) {
      return false;
    }

    // Verificar minúsculas
    if (opts.requireLowercase !== undefined && opts.requireLowercase && !/[a-z]/.test(password)) {
      return false;
    }

    // Verificar números
    if (opts.requireNumbers !== undefined && opts.requireNumbers && !/\d/.test(password)) {
      return false;
    }

    // Verificar caracteres especiales
    if (opts.requireSpecialChars !== undefined && opts.requireSpecialChars && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      return false;
    }

    // Verificar patrones prohibidos
    if (opts.forbiddenPatterns) {
      for (const pattern of opts.forbiddenPatterns) {
        if (pattern.test(password)) {
          return false;
        }
      }
    }

    return true;
  }

  defaultMessage(args: ValidationArguments) {
    const options = args.constraints[0] || {};

    // Opciones predeterminadas
    const defaultOptions: PasswordValidationOptions = {
      minLength: 8,
      maxLength: 128,
      requireUppercase: true,
      requireLowercase: true,
      requireNumbers: true,
      requireSpecialChars: true,
      forbiddenPatterns: [],
    };

    const opts = { ...defaultOptions, ...options };
    const password = args.value;

    // Verificar cuál validación falló y devolver el mensaje apropiado
    if (opts.minLength !== undefined && password.length < opts.minLength) {
      return `La contraseña debe tener al menos ${opts.minLength} caracteres`;
    }

    if (opts.maxLength !== undefined && password.length > opts.maxLength) {
      return `La contraseña no debe exceder los ${opts.maxLength} caracteres`;
    }

    if (opts.requireUppercase !== undefined && opts.requireUppercase && !/[A-Z]/.test(password)) {
      return 'La contraseña debe contener al menos una letra mayúscula';
    }

    if (opts.requireLowercase !== undefined && opts.requireLowercase && !/[a-z]/.test(password)) {
      return 'La contraseña debe contener al menos una letra minúscula';
    }

    if (opts.requireNumbers !== undefined && opts.requireNumbers && !/\d/.test(password)) {
      return 'La contraseña debe contener al menos un número';
    }

    if (opts.requireSpecialChars !== undefined && opts.requireSpecialChars && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      return 'La contraseña debe contener al menos un carácter especial';
    }

    return 'La contraseña no cumple con los requisitos de seguridad';
  }
}

export function IsPasswordStrong(
  options?: PasswordValidationOptions,
  validationOptions?: ValidationOptions,
) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [options],
      validator: IsPasswordStrongConstraint,
    });
  };
}