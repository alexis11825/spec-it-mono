import { HttpStatus } from '@nestjs/common';
import { AppError } from './app-error';

describe('AppError', () => {
  it('debe estar definido', () => {
    expect(AppError).toBeDefined();
  });

  describe('constructor', () => {
    it('debe instanciarse con mensaje y código de estado personalizado', () => {
      const message = 'Recurso no encontrado';
      const statusCode = HttpStatus.NOT_FOUND;

      const error = new AppError(message, statusCode);

      expect(error).toBeInstanceOf(AppError);
      expect(error.name).toBe('AppError');
      expect(error.getStatus()).toBe(statusCode);
      
      const response = error.getResponse() as Record<string, unknown>;
      expect(response.statusCode).toBe(statusCode);
      expect(response.message).toBe(message);
      // HttpStatus[404] devuelve el string 'NOT_FOUND'
      expect(response.error).toBe('NOT_FOUND'); 
    });

    it('debe usar INTERNAL_SERVER_ERROR (500) por defecto si no se pasa statusCode', () => {
      const message = 'Error inesperado';
      
      const error = new AppError(message);

      expect(error.getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      
      const response = error.getResponse() as Record<string, unknown>;
      expect(response.statusCode).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(response.message).toBe(message);
      expect(response.error).toBe('INTERNAL_SERVER_ERROR');
    });

    it('debe incluir la propiedad "meta" en la respuesta y en la instancia si se proporciona', () => {
      const message = 'Validación fallida';
      const statusCode = HttpStatus.BAD_REQUEST;
      const meta = { campo: 'email', razón: 'formato inválido' };

      const error = new AppError(message, statusCode, meta);

      // Comprueba que meta es accesible públicamente en la instancia
      expect(error.meta).toEqual(meta);

      // Comprueba que meta se incluye en el cuerpo de la respuesta HttpException
      const response = error.getResponse() as Record<string, unknown>;
      expect(response.meta).toEqual(meta);
    });

    it('no debe incluir la propiedad "meta" en la respuesta si no se proporciona', () => {
      const message = 'Acción prohibida';
      const statusCode = HttpStatus.FORBIDDEN;

      const error = new AppError(message, statusCode);

      expect(error.meta).toBeUndefined();

      const response = error.getResponse() as Record<string, unknown>;
      expect(response.meta).toBeUndefined();
    });

    it('debe devolver "Error" en la propiedad "error" si el código de estado no existe en el enum HttpStatus', () => {
      // Usamos un código de estado fuera del enum estándar de NestJS (ej. 418 I'm a teapot no está mapeado por defecto en algunos entornos)
      // Usaremos 999 que sabemos que no existe
      const message = 'Error raro';
      const statusCode = 999;

      const error = new AppError(message, statusCode);

      const response = error.getResponse() as Record<string, unknown>;
      expect(response.error).toBe('Error');
    });
  });
});