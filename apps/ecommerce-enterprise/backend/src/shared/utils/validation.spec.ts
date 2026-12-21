import { validarId, validarIdProducto, validarIdOrden, validarStringNoVacio } from './validation';
import { AppError } from '../errors/app-error';

describe('Funciones de validación', () => {
  
  describe('validarId', () => {
    it('debe retornar el número si es un entero positivo válido', () => {
      expect(validarId(1)).toBe(1);
      expect(validarId('50')).toBe(50); // Acepta strings numéricos
      expect(validarId(999)).toBe(999);
    });

    it('debe usar el nombre del recurso por defecto en el error', () => {
      try {
        validarId(-5);
        fail('Debería haber lanzado un AppError');
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect(error.message).toBe('ID de recurso inválido: -5');
        expect(error.getStatus()).toBe(400);
      }
    });

    it('debe usar el nombre del recurso personalizado si se proporciona', () => {
      try {
        validarId(0, 'categoría');
        fail('Debería haber lanzado un AppError');
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect(error.message).toBe('ID de categoría inválido: 0');
      }
    });

    it('debe lanzar AppError si el ID es un número decimal', () => {
      expect(() => validarId(1.5)).toThrow(AppError);
    });

    it('debe lanzar AppError si el ID no es un número', () => {
      expect(() => validarId('abc')).toThrow(AppError);
      expect(() => validarId(null)).toThrow(AppError);
      expect(() => validarId(undefined)).toThrow(AppError);
      expect(() => validarId({})).toThrow(AppError);
    });
  });

  describe('validarIdProducto', () => {
    it('debe retornar el número válido', () => {
      expect(validarIdProducto('10')).toBe(10);
    });

    it('debe lanzar AppError con el mensaje de "producto"', () => {
      try {
        validarIdProducto(-2);
        fail('Debería haber lanzado un AppError');
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect(error.message).toBe('ID de producto inválido: -2');
      }
    });
  });

  describe('validarIdOrden', () => {
    it('debe retornar el número válido', () => {
      expect(validarIdOrden(8)).toBe(8);
    });

    it('debe lanzar AppError con el mensaje de "orden"', () => {
      try {
        validarIdOrden('no-es-numero');
        fail('Debería haber lanzado un AppError');
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect(error.message).toBe('ID de orden inválido: no-es-numero');
      }
    });
  });

  describe('validarStringNoVacio', () => {
    it('debe retornar el string sin espacios en blanco al inicio y final', () => {
      expect(validarStringNoVacio('  hola mundo  ', 'descripcion')).toBe('hola mundo');
    });

    it('debe lanzar AppError si el valor no es un string', () => {
      try {
        validarStringNoVacio(123, 'nombre');
        fail('Debería haber lanzado un AppError');
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect(error.message).toBe('El campo "nombre" no puede estar vacío');
        expect(error.getStatus()).toBe(400);
      }
    });

    it('debe lanzar AppError si el string contiene solo espacios en blanco', () => {
      expect(() => validarStringNoVacio('    ', 'apellido')).toThrow(AppError);
    });

    it('debe lanzar AppError si el string está vacío', () => {
      expect(() => validarStringNoVacio('', 'titulo')).toThrow(AppError);
    });

    it('debe lanzar AppError si el valor es null o undefined', () => {
      expect(() => validarStringNoVacio(null, 'campo')).toThrow(AppError);
      expect(() => validarStringNoVacio(undefined, 'campo')).toThrow(AppError);
    });
  });
});